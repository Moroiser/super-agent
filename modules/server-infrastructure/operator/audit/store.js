// Operator 审计。
//
// 记录各 MCP 客户端通过 Operator 做了什么：tool、时间、用户、参数摘要、耗时、结果字节、成功与否。
// exec 的实际 command 会完整记录（截断到 2000 字符）；非零退出码也计为失败。目的不是审批，是事后排查。
import Database from "better-sqlite3";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";
import { STATE_DIR, STATE_FILES, LIMITS } from "../server/config.js";

let db = null;
const MAX_ACTIVE_CALL_AGE_MS = LIMITS.maxTimeoutMs + 120_000;

export function auditStore() {
  if (db) return db;
  mkdirSync(dirname(STATE_FILES.auditDb), { recursive: true, mode: 0o700 });
  db = new Database(STATE_FILES.auditDb);
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  db.exec(`
    CREATE TABLE IF NOT EXISTS mcp_calls (
      id INTEGER PRIMARY KEY,
      timestamp TEXT NOT NULL,
      tool TEXT NOT NULL,
      authenticated_user TEXT,
      client_id TEXT,
      session_id TEXT,
      parameters_summary TEXT NOT NULL DEFAULT '{}',
      duration_ms INTEGER NOT NULL DEFAULT 0,
      result_bytes INTEGER NOT NULL DEFAULT 0,
      success INTEGER NOT NULL DEFAULT 1,
      error TEXT
    );
    CREATE INDEX IF NOT EXISTS mcp_calls_time ON mcp_calls(timestamp DESC);
    CREATE INDEX IF NOT EXISTS mcp_calls_tool ON mcp_calls(tool);
    CREATE TABLE IF NOT EXISTS mcp_rate_events (
      id INTEGER PRIMARY KEY,
      client_id TEXT NOT NULL,
      timestamp_ms INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS mcp_rate_events_client_time ON mcp_rate_events(client_id, timestamp_ms);
    CREATE TABLE IF NOT EXISTS mcp_active_calls (
      lease_id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL,
      pid INTEGER NOT NULL,
      process_start_token TEXT NOT NULL,
      started_at_ms INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS mcp_active_calls_started ON mcp_active_calls(started_at_ms);
  `);
  return db;
}

function processStartToken(pid) {
  try {
    const stat = readFileSync("/proc/" + pid + "/stat", "utf8");
    const fields = stat.slice(stat.lastIndexOf(")") + 2).trim().split(/\s+/);
    return fields[19] ?? null;
  } catch {
    return null;
  }
}

function processIsAlive(pid, startToken) {
  const currentToken = processStartToken(pid);
  if (currentToken !== null && startToken && startToken !== "unknown") {
    return currentToken === startToken;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === "EPERM";
  }
}

function pruneDeadActiveCalls(store, now = Date.now()) {
  const rows = store.prepare("SELECT lease_id,pid,process_start_token,started_at_ms FROM mcp_active_calls").all();
  const remove = store.prepare("DELETE FROM mcp_active_calls WHERE lease_id = ?");
  for (const row of rows) {
    if (!processIsAlive(row.pid, row.process_start_token) || now - row.started_at_ms > MAX_ACTIVE_CALL_AGE_MS) remove.run(row.lease_id);
  }
}

// Shared by every MCP transport process through the existing audit SQLite database.
// Rate is per authenticated client; concurrency is host-wide across GPT and Gemini.
export function reserveMcpCall({
  clientId,
  maxCallsPerMinute = LIMITS.maxCallsPerMinute,
  maxConcurrentCalls = LIMITS.maxConcurrentCalls,
  now = Date.now(),
} = {}) {
  const normalizedClientId = String(clientId || "unknown").slice(0, 200);
  const callLimit = Math.max(1, Math.trunc(Number(maxCallsPerMinute) || LIMITS.maxCallsPerMinute));
  const concurrencyLimit = Math.max(1, Math.trunc(Number(maxConcurrentCalls) || LIMITS.maxConcurrentCalls));
  const timestamp = Math.trunc(Number(now) || Date.now());
  const leaseId = randomUUID();
  const startToken = processStartToken(process.pid) ?? "unknown";
  const store = auditStore();

  const reserve = store.transaction(() => {
    store.prepare("DELETE FROM mcp_rate_events WHERE timestamp_ms < ?").run(timestamp - 120_000);
    pruneDeadActiveCalls(store, timestamp);

    const usage = store.prepare(
      "SELECT COUNT(*) AS count, MIN(timestamp_ms) AS oldest FROM mcp_rate_events WHERE client_id = ? AND timestamp_ms > ?",
    ).get(normalizedClientId, timestamp - 60_000);
    if (usage.count >= callLimit) {
      return {
        allowed: false,
        reason: "rate_limit",
        retryAfterSeconds: Math.max(1, Math.ceil((usage.oldest + 60_000 - timestamp) / 1000)),
      };
    }

    // Count admitted attempts, including requests rejected by the global concurrency guard.
    store.prepare("INSERT INTO mcp_rate_events(client_id,timestamp_ms) VALUES(?,?)").run(normalizedClientId, timestamp);
    const active = store.prepare("SELECT COUNT(*) AS count FROM mcp_active_calls").get();
    if (active.count >= concurrencyLimit) {
      return { allowed: false, reason: "concurrency_limit", retryAfterSeconds: 1 };
    }

    store.prepare(
      "INSERT INTO mcp_active_calls(lease_id,client_id,pid,process_start_token,started_at_ms) VALUES(?,?,?,?,?)",
    ).run(leaseId, normalizedClientId, process.pid, startToken, timestamp);
    return { allowed: true, leaseId };
  });

  return reserve.immediate();
}

export function releaseMcpCall(leaseId) {
  if (!leaseId) return;
  try {
    auditStore().prepare("DELETE FROM mcp_active_calls WHERE lease_id = ?").run(String(leaseId));
  } catch {
    // A stale process reservation is pruned on the next admission attempt.
  }
}

function summarizeParameters(params) {
  const out = {};
  if (!params || typeof params !== "object") return out;
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined) out[key] = null;
    else if (typeof value === "number" || typeof value === "boolean") out[key] = value;
    else if (typeof value === "string") {
      // exec 的 command 完整记录（截断到 2000），其它字符串只保留前 120 字符。
      const cap = key === "command" ? 2000 : 120;
      out[key] = value.length > cap ? `${value.slice(0, cap)}…(truncated ${value.length})` : value;
    } else if (Array.isArray(value)) out[key] = `array(${value.length})`;
    else out[key] = "object";
  }
  return out;
}

export function recordCall({ tool, user, clientId, sessionId, params, durationMs, resultBytes, success, error }) {
  try {
    const store = auditStore();
    store
      .prepare(
        `INSERT INTO mcp_calls(timestamp,tool,authenticated_user,client_id,session_id,parameters_summary,duration_ms,result_bytes,success,error)
         VALUES(?,?,?,?,?,?,?,?,?,?)`,
      )
      .run(
        new Date().toISOString(),
        String(tool).slice(0, 80),
        user ? String(user).slice(0, 120) : null,
        clientId ? String(clientId).slice(0, 200) : null,
        sessionId ? String(sessionId).slice(0, 80) : null,
        JSON.stringify(summarizeParameters(params)),
        Math.max(0, Math.trunc(durationMs) || 0),
        Math.max(0, Math.trunc(resultBytes) || 0),
        success ? 1 : 0,
        error ? String(error).slice(0, 240) : null,
      );
  } catch {
    // 审计写入失败不影响工具调用。
  }
}

export function readAuditEvents({ limit = 100, tool = null } = {}) {
  try {
    const store = auditStore();
    const where = [];
    const params = {};
    if (tool) {
      where.push("tool = @tool");
      params.tool = String(tool);
    }
    const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const cap = Math.max(1, Math.min(1000, Number(limit) || 100));
    return store
      .prepare(
        `SELECT id,timestamp,tool,authenticated_user,client_id,parameters_summary,duration_ms,result_bytes,success,error
         FROM mcp_calls ${clause} ORDER BY id DESC LIMIT ${cap}`,
      )
      .all(params)
      .map((row) => ({
        id: row.id,
        timestamp: row.timestamp,
        tool: row.tool,
        authenticatedUser: row.authenticated_user,
        clientId: row.client_id,
        parametersSummary: (() => {
          try {
            return JSON.parse(row.parameters_summary);
          } catch {
            return {};
          }
        })(),
        durationMs: row.duration_ms,
        resultBytes: row.result_bytes,
        success: Boolean(row.success),
        error: row.error,
      }));
  } catch {
    return [];
  }
}

export function auditStats({ hours = 24 } = {}) {
  try {
    const store = auditStore();
    const window = Math.max(1, Math.min(24 * 30, Number(hours) || 24));
    const windowModifier = "-" + window + " hours";
    const totals = store
      .prepare(
        "SELECT COUNT(*) AS calls, SUM(CASE WHEN success=0 THEN 1 ELSE 0 END) AS failures, AVG(duration_ms) AS avgDurationMs, SUM(result_bytes) AS totalBytes FROM mcp_calls WHERE datetime(timestamp) >= datetime('now', ?)"
      )
      .get(windowModifier);
    const byTool = store
      .prepare(
        "SELECT tool, COUNT(*) AS calls, AVG(duration_ms) AS avgDurationMs, SUM(CASE WHEN success=0 THEN 1 ELSE 0 END) AS failures FROM mcp_calls WHERE datetime(timestamp) >= datetime('now', ?) GROUP BY tool ORDER BY calls DESC LIMIT 100"
      )
      .all(windowModifier);
    const byClient = store
      .prepare(
        "SELECT COALESCE(client_id, 'unknown') AS clientId, COUNT(*) AS calls, SUM(CASE WHEN success=0 THEN 1 ELSE 0 END) AS failures, AVG(duration_ms) AS avgDurationMs FROM mcp_calls WHERE datetime(timestamp) >= datetime('now', ?) GROUP BY client_id ORDER BY calls DESC LIMIT 20"
      )
      .all(windowModifier);
    const guardStats = store
      .prepare(
        "SELECT COALESCE(SUM(CASE WHEN error = 'MCP rate limit exceeded' THEN 1 ELSE 0 END), 0) AS rateLimitRejections, COALESCE(SUM(CASE WHEN error = 'MCP concurrency limit exceeded' THEN 1 ELSE 0 END), 0) AS concurrencyRejections FROM mcp_calls WHERE datetime(timestamp) >= datetime('now', ?)"
      )
      .get(windowModifier);
    return { windowHours: window, stateDir: STATE_DIR, totals: { ...totals, ...guardStats }, byTool, byClient };
  } catch (error) {
    return { windowHours: hours, error: String(error.message) };
  }
}
