// Child-process execution for the host-level operator.
// Workspace calls run as the unprivileged workspace owner via PID 1/systemd,
// so the operator can keep NoNewPrivileges=true without setuid/runuser.
import { spawn } from "node:child_process";
import { LIMITS, WORKSPACE } from "../server/config.js";

const clamp = (value, min, max, fallback) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(n)));
};

function commandForUser(cmd, args, { cwd, env, timeoutMs, runAsUser }) {
  if (!runAsUser) return { cmd, args, cwd, env: { ...process.env, ...(env || {}) } };
  const timeoutSeconds = Math.max(2, Math.ceil(timeoutMs / 1000) + 2);
  const wrapped = [
    "--quiet",
    "--wait",
    "--pipe",
    "--collect",
    `--uid=${runAsUser}`,
    `--gid=${runAsUser}`,
    `--property=RuntimeMaxSec=${timeoutSeconds}s`,
  ];
  if (cwd) wrapped.push(`--working-directory=${String(cwd)}`);
  wrapped.push(
    "/usr/bin/env",
    `HOME=/home/${runAsUser}`,
    "PATH=/usr/local/bin:/usr/bin:/bin",
  );
  for (const [key, value] of Object.entries(env || {})) wrapped.push(`${key}=${String(value)}`);
  wrapped.push(cmd, ...args);
  return { cmd: "/usr/bin/systemd-run", args: wrapped, cwd: undefined, env: process.env };
}

function spawnProcess(cmd, args, { cwd, env, timeoutMs, maxOutputBytes, runAsUser = null } = {}) {
  const timeout = clamp(timeoutMs, 1000, LIMITS.maxTimeoutMs, LIMITS.defaultTimeoutMs);
  const maxBytes = clamp(maxOutputBytes, 4096, LIMITS.maxOutputBytes, LIMITS.defaultOutputBytes);
  const resolved = commandForUser(cmd, args, { cwd, env, timeoutMs: timeout, runAsUser });
  const ownProcessGroup = !runAsUser && process.platform !== "win32";
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(resolved.cmd, resolved.args, {
      cwd: resolved.cwd,
      env: resolved.env,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      detached: ownProcessGroup,
    });
    let stdout = "";
    let stderr = "";
    let stdoutTruncated = false;
    let stderrTruncated = false;
    let outputBytes = 0;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      if (ownProcessGroup && child.pid) {
        try {
          process.kill(-child.pid, "SIGKILL");
          return;
        } catch {
          // Fall through if the process group is already gone or unavailable.
        }
      }
      child.kill("SIGKILL");
    }, timeout + 3000);
    const makeCollector = (field) => (chunk) => {
      const value = chunk.toString("utf8");
      const remaining = maxBytes - outputBytes;
      if (remaining <= 0) {
        if (field === "stdout") stdoutTruncated = true;
        else stderrTruncated = true;
        return;
      }
      const add = Buffer.byteLength(value, "utf8") <= remaining
        ? value
        : Buffer.from(value, "utf8").subarray(0, remaining).toString("utf8");
      outputBytes += Buffer.byteLength(add, "utf8");
      if (field === "stdout") {
        stdout += add;
        if (add.length < value.length) stdoutTruncated = true;
      } else {
        stderr += add;
        if (add.length < value.length) stderrTruncated = true;
      }
    };
    child.stdout.on("data", makeCollector("stdout"));
    child.stderr.on("data", makeCollector("stderr"));
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ ok: false, exitCode: null, signal: null, stdout, stderr: error.message, stdoutTruncated: false, stderrTruncated: false, timedOut: false, durationMs: Date.now() - started });
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      resolve({ ok: !timedOut && code === 0, exitCode: code, signal: signal || null, stdout, stderr, stdoutTruncated, stderrTruncated, timedOut, durationMs: Date.now() - started });
    });
  });
}

export async function run(argv, options = {}) {
  const args = (Array.isArray(argv) ? argv : [argv]).map((item) => String(item));
  if (!args.length) throw new Error("缺少要执行的命令");
  return spawnProcess(args[0], args.slice(1), options);
}

export async function execShell({ command, cwd, env, timeoutMs, maxOutputBytes, runAsUser = null } = {}) {
  const cmd = String(command || "").trim();
  if (!cmd) throw new Error("command 不能为空");
  return spawnProcess("/bin/bash", ["-lc", cmd], { cwd: cwd || WORKSPACE, env, timeoutMs, maxOutputBytes, runAsUser });
}
