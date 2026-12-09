#!/usr/bin/env node
/**
 * Read-only standalone preview server for the portable Super Agent Server Console.
 * Uses zero external dependencies (Node.js 22+ built-ins only), binds strictly to
 * loopback (127.0.0.1), and renders the real portable panel modules with live local
 * host metrics plus fictional example service/entrypoint/usage snapshots.
 */
import { createServer } from "node:http";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import os from "node:os";
import { parseMemInfo } from "./host-metrics.js";
import { projectEntrypoints } from "./entrypoints.js";

const CONSOLE_ROOT = resolve(import.meta.dirname, "..");
const STATIC_ROOT = join(CONSOLE_ROOT, "static");

const MIME = Object.freeze({
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
});

function readHostMetrics() {
  const total = os.totalmem();
  const free = os.freemem();
  let mem = {
    total_bytes: total,
    available_bytes: free,
    free_bytes: free,
    used_bytes: Math.max(0, total - free),
    used_percent: total ? Number((((total - free) / total) * 100).toFixed(1)) : 0,
    available_source: "os.freemem",
    swap_total_bytes: 0,
    swap_free_bytes: 0,
    swap_used_bytes: 0,
    swap_used_percent: 0,
  };
  try {
    if (existsSync("/proc/meminfo")) {
      const parsed = parseMemInfo(readFileSync("/proc/meminfo", "utf8"), {
        fallbackTotal: total,
        fallbackFree: free,
      });
      mem = {
        total_bytes: parsed.memory_total_bytes,
        available_bytes: parsed.memory_available_bytes,
        free_bytes: parsed.memory_free_bytes,
        used_bytes: parsed.memory_used_bytes,
        used_percent: parsed.memory_used_percent,
        available_source: parsed.memory_available_source,
        swap_total_bytes: parsed.swap_total_bytes,
        swap_free_bytes: parsed.swap_free_bytes,
        swap_used_bytes: parsed.swap_used_bytes,
        swap_used_percent: parsed.swap_used_percent,
      };
    }
  } catch {}
  const [load1, load5, load15] = os.loadavg();
  const cpus = os.cpus();
  const gib = 1024 ** 3;
  return {
    hostname: process.env.CONSOLE_DEMO_HOSTNAME || "example-node",
    platform: `${os.type()} ${os.release()}`,
    cpu_count: cpus.length || 1,
    cpu_usage_percent: Number(Math.min(100, (load1 / Math.max(1, cpus.length)) * 100).toFixed(1)),
    cpu_sample_seconds: 1.0,
    load_1m: Number(load1.toFixed(2)),
    load_5m: Number(load5.toFixed(2)),
    load_15m: Number(load15.toFixed(2)),
    memory_total_bytes: mem.total_bytes,
    memory_available_bytes: mem.available_bytes,
    memory_free_bytes: mem.free_bytes,
    memory_used_bytes: mem.used_bytes,
    memory_used_percent: mem.used_percent,
    memory_available_source: mem.available_source,
    swap_total_bytes: mem.swap_total_bytes,
    swap_free_bytes: mem.swap_free_bytes,
    swap_used_bytes: mem.swap_used_bytes,
    swap_used_percent: mem.swap_used_percent,
    disk: { total_bytes: 100 * gib, free_bytes: 64 * gib, used_bytes: 36 * gib, used_percent: 36.0 },
    uptime_seconds: Math.floor(os.uptime()),
  };
}

function demoOverviewSnapshot() {
  const now = new Date().toISOString();
  const mib = 1024 ** 2;
  const gib = 1024 ** 3;
  const host = process.env.CONSOLE_DEMO_FIXTURE === "1"
    ? {
        hostname: "example-node",
        platform: "Linux 6.12 LTS",
        cpu_count: 4,
        cpu_usage_percent: 24.6,
        cpu_sample_seconds: 1.0,
        load_1m: 0.42,
        load_5m: 0.38,
        load_15m: 0.31,
        memory_total_bytes: 8 * gib,
        memory_available_bytes: 5.2 * gib,
        memory_free_bytes: 2.1 * gib,
        memory_used_bytes: 2.8 * gib,
        memory_used_percent: 35.0,
        memory_available_source: "MemAvailable",
        swap_total_bytes: 4 * gib,
        swap_free_bytes: 3.6 * gib,
        swap_used_bytes: 0.4 * gib,
        swap_used_percent: 10.0,
        disk: { total_bytes: 100 * gib, free_bytes: 68 * gib, used_bytes: 32 * gib, used_percent: 32.0 },
        uptime_seconds: 14 * 86400 + 6 * 3600,
      }
    : readHostMetrics();
  return {
    generated_at: now,
    host,
    system: {
      generated_at: now,
      services: [
        { id: "super-agent-api", label: "Super Agent Core API", owner: "super-agent", driver: "systemd", memory_bytes: 112 * mib, active_state: "active", sub_state: "running" },
        { id: "super-agent-web", label: "Super Agent Web Gateway", owner: "super-agent", driver: "systemd", memory_bytes: 28 * mib, active_state: "active", sub_state: "running" },
        { id: "server-operator", label: "Portable MCP Operator", owner: "server-infra", driver: "systemd", memory_bytes: 64 * mib, active_state: "active", sub_state: "running" },
        { id: "example-hot", label: "Example Field HOT (Optional)", owner: "example-field", driver: "docker", memory_bytes: 184 * mib, active_state: "active", sub_state: "healthy" },
      ],
    },
  };
}

function demoEntrypointsSnapshot() {
  const config = {
    entries: [
      {
        id: "super-agent",
        group: "Core Framework",
        url: "http://127.0.0.1:8080/",
        summary: "Community feed, unified studio shell, and application directory.",
        auth: "Public / Member",
      },
      {
        id: "server-console",
        group: "Core Framework",
        url: "/",
        summary: "Read-only host overview, entrypoints, and AI usage ledger.",
        auth: "Loopback Preview",
      },
      {
        id: "example-field",
        group: "Field Packs",
        url: "http://127.0.0.1:8080/example-plaza",
        summary: "Fictional Field Pack demonstrating isolated domain wiring.",
        auth: "Public",
      },
    ],
  };
  const registry = {
    projects: [
      { id: "super-agent", label: "Super Agent Portal" },
      { id: "server-console", label: "Thin Cockpit Console" },
      { id: "example-field", label: "Example Field Directory" },
    ],
  };
  return projectEntrypoints(config, registry, new Date().toISOString());
}

function demoAiUsageSnapshot() {
  const now = Date.now();
  const hour = 3600 * 1000;
  const rows = [];
  for (let i = 6; i >= 0; i--) {
    const ts = new Date(now - i * 4 * hour).toISOString();
    rows.push({
      timestamp: ts,
      project: i % 2 === 0 ? "super-agent" : "example-field",
      provider: i % 3 === 0 ? "openai-compatible" : "local-llm",
      model: i % 3 === 0 ? "gpt-4o-mini" : "qwen-local",
      requests: 14 + i * 3,
      input_tokens: 18500 + i * 2400,
      output_tokens: 4200 + i * 600,
      cost_usd: Number((0.008 + i * 0.002).toFixed(4)),
    });
  }
  return {
    generated_at: new Date(now).toISOString(),
    currency: "USD",
    entries: rows,
  };
}

function demoContinuitySnapshot() {
  const stateDir = process.env.ANECA_STATE_DIR;
  if (stateDir && existsSync(join(stateDir, "handoffs"))) {
    try {
      const files = readdirSync(join(stateDir, "handoffs")).filter((f) => f.endsWith(".json"));
      const records = files
        .map((f) => {
          const parsed = JSON.parse(readFileSync(join(stateDir, "handoffs", f), "utf8"));
          return Array.isArray(parsed) ? parsed.at(-1) : parsed;
        })
        .filter(Boolean);
      const open = records.filter((r) => r.state === "active" || r.state === "paused");
      const done = records
        .filter((r) => r.state === "done")
        .sort((a, b) => String(b.updated_at || "").localeCompare(String(a.updated_at || "")))
        .slice(0, 6);
      return { source: "live-aneca-state", open, recent_done: done, worktree_alerts: [] };
    } catch {}
  }
  const now = Date.now();
  const iso = (minsAgo) => new Date(now - minsAgo * 60_000).toISOString();
  return {
    source: "demo-snapshot",
    open: [
      {
        id: "work-7f3a1c92b401",
        project: "super-agent",
        scope: "oidc-token-refresh",
        state: "active",
        revision: 3,
        via: "mcp",
        actor: "claude-agent",
        worktree: { branch: "agent/01" },
        note: "Validating OIDC RS256 token refresh and fail-closed family scope checks in isolated Node 22 container.",
        updated_at: iso(8),
      },
    ],
    recent_done: [
      {
        id: "work-2a91e4c0d812",
        project: "super-agent",
        scope: "studio-design-sync",
        state: "done",
        revision: 2,
        via: "ssh",
        actor: "operator",
        commit: "32a6745983e40ed5bd057b49102398a600ad871a",
        note: "Synchronized single minimalist studio light tokens across portal and portable Console with zero browser errors.",
        updated_at: iso(46),
      },
      {
        id: "work-9d44f08e1b73",
        project: "super-agent",
        scope: "backup-restore-drill",
        state: "done",
        revision: 2,
        via: "codex",
        actor: "codex-agent",
        commit: "cc62a1a7db0e948fbbafcf67dc6008cfa270662b",
        note: "Verified SQLite online backup integrity, full data wipe, restore, and post/login persistence through Nginx.",
        updated_at: iso(135),
      },
    ],
    worktree_alerts: [],
  };
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(body);
}

export function createStandaloneConsoleServer({
  overviewProvider = demoOverviewSnapshot,
  entrypointsProvider = demoEntrypointsSnapshot,
  aiUsageProvider = demoAiUsageSnapshot,
  continuityProvider = demoContinuitySnapshot,
} = {}) {
  return createServer((req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    if (req.method !== "GET" && req.method !== "HEAD") {
      return sendJson(res, 405, { error: "Read-only standalone preview allows GET/HEAD only" });
    }
    if (url.pathname === "/api/health") {
      return sendJson(res, 200, { ok: true, mode: "standalone-preview" });
    }
    if (url.pathname === "/api/overview") {
      return sendJson(res, 200, overviewProvider());
    }
    if (url.pathname === "/api/continuity") {
      return sendJson(res, 200, continuityProvider());
    }
    if (url.pathname === "/api/entrypoints") {
      return sendJson(res, 200, entrypointsProvider());
    }
    if (url.pathname === "/api/ai-usage") {
      return sendJson(res, 200, aiUsageProvider());
    }
    if (url.pathname === "/" || url.pathname === "/index.html") {
      const html = readFileSync(join(STATIC_ROOT, "index.html"), "utf8");
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      return res.end(html);
    }
    if (url.pathname.startsWith("/static/")) {
      let rel;
      try {
        rel = decodeURIComponent(url.pathname.slice("/static/".length));
      } catch {
        return sendJson(res, 404, { error: "Not found" });
      }
      if (!rel || rel.includes("..") || rel.includes("\\") || rel.includes("\0") || rel.startsWith("/")) {
        return sendJson(res, 404, { error: "Not found" });
      }
      const target = resolve(STATIC_ROOT, rel);
      if (!target.startsWith(STATIC_ROOT + "/") && target !== STATIC_ROOT) {
        return sendJson(res, 404, { error: "Not found" });
      }
      if (!existsSync(target)) {
        return sendJson(res, 404, { error: "Not found" });
      }
      const mime = MIME[extname(target)] || "application/octet-stream";
      res.writeHead(200, { "Content-Type": mime, "X-Content-Type-Options": "nosniff" });
      return res.end(readFileSync(target));
    }
    return sendJson(res, 404, { error: "Not found" });
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const host = process.env.HOST || "127.0.0.1";
  const port = Number(process.env.PORT || 4179);
  const server = createStandaloneConsoleServer();
  server.listen(port, host, () => {
    console.log(`Super Agent Portable Console (standalone preview) listening on http://${host}:${port}`);
  });
}
