// Operator 系统能力：整机概览、进程、服务。
import os from "node:os";
import { readdir, readFile } from "node:fs/promises";
import { run } from "./exec.js";

const clampInt = (value, min, max, fallback) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(n)));
};

async function readProc(name) {
  try {
    return await readFile(`/proc/${name}`, "utf8");
  } catch {
    return null;
  }
}

export async function serverOverview() {
  const [loadavgRaw, uptimeRaw, meminfo, cpuinfo] = await Promise.all([
    readProc("loadavg"),
    readProc("uptime"),
    readProc("meminfo"),
    readProc("cpuinfo"),
  ]);
  const mem = {};
  for (const line of (meminfo || "").split("\n")) {
    const m = line.match(/^(\w+):\s+(\d+)/);
    if (m) mem[m[1]] = Number(m[2]) * 1024;
  }
  const cpuCount = (cpuinfo || "").split("\n").filter((line) => line.startsWith("processor")).length || os.cpus().length;
  const [load1, load5, load15] = (loadavgRaw || "").split(" ").map(Number);
  const total = mem.MemTotal ?? os.totalmem();
  const available = mem.MemAvailable ?? os.freemem();
  return {
    hostname: os.hostname(),
    platform: `${os.type()} ${os.release()}`,
    arch: os.arch(),
    cpuCount,
    load: { "1m": load1 ?? null, "5m": load5 ?? null, "15m": load15 ?? null },
    uptimeSeconds: Number(String(uptimeRaw || "0").split(" ")[0]) || null,
    memory: { totalBytes: total, availableBytes: available, usedBytes: total - available },
    swap: { totalBytes: mem.SwapTotal ?? 0, freeBytes: mem.SwapFree ?? 0 },
  };
}

async function readProcStatus(pid) {
  const buf = await readProc(`${pid}/status`);
  return buf;
}

async function readCmdline(pid) {
  try {
    const buf = await readFile(`/proc/${pid}/cmdline`);
    const parts = [];
    let cur = [];
    for (const b of buf) {
      if (b === 0) {
        if (cur.length) parts.push(Buffer.from(cur).toString("utf8"));
        cur = [];
      } else cur.push(b);
    }
    if (cur.length) parts.push(Buffer.from(cur).toString("utf8"));
    return parts.join(" ").trim() || null;
  } catch {
    return null;
  }
}

export async function processes({ limit = 100 } = {}) {
  const cap = clampInt(limit, 1, 500, 100);
  let names;
  try {
    names = await readdir("/proc");
  } catch {
    return { processes: [], error: "无法读取 /proc" };
  }
  const pids = names.filter((n) => /^\d+$/.test(n)).map(Number);
  const out = [];
  for (const pid of pids) {
    const status = await readProcStatus(pid);
    if (!status) continue;
    const field = (key) => (status.match(new RegExp(`^${key}:\\s*(.*)$`, "m")) || [])[1]?.trim();
    const rss = field("VmRSS");
    out.push({
      pid,
      name: field("Name"),
      state: field("State"),
      ppid: Number(field("PPid")) || null,
      uid: field("Uid") ? field("Uid").split(/\s+/)[0] : null,
      rssKB: rss ? Number(rss.replace(/[^0-9]/g, "")) || null : null,
      cmdline: await readCmdline(pid),
    });
  }
  out.sort((a, b) => (b.rssKB || 0) - (a.rssKB || 0));
  return { total: out.length, processes: out.slice(0, cap), truncated: out.length > cap };
}

export async function services({ state = null, limit = 200 } = {}) {
  const cap = clampInt(limit, 1, 1000, 200);
  const r = await run(["systemctl", "list-units", "--type=service", "--all", "--no-pager", "--no-legend", "--plain"], {
    env: { SYSTEMD_COLORS: "0" },
  });
  if (!r.ok) return { services: [], error: r.stderr.slice(0, 400) };
  const services = [];
  for (const line of r.stdout.split(/\r?\n/)) {
    const clean = line.trim().replace(/^[^\w.]+\s*/, "");
    if (!clean) continue;
    const parts = clean.split(/\s+/);
    if (parts.length < 4) continue;
    const [unit, load, active, sub] = parts;
    if (state && active !== String(state)) continue;
    services.push({ unit, load, active, sub, description: parts.slice(4).join(" ") });
  }
  return { count: services.length, services: services.slice(0, cap), truncated: services.length > cap };
}
