// Git 能力：status / diff / log / commit，支持任意 repo 路径。
// 结构化工具只是 convenience；完整 Git 也可以直接用 exec。
import { resolve } from "node:path";
import { run } from "./exec.js";
import { INTEGRATION_REPO, WORKSPACE_USER, NATIVE_WORKTREES } from "../server/config.js";

const clampInt = (value, min, max, fallback) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(n)));
};

const safeRef = (value) => {
  const ref = String(value || "").trim();
  if (!ref) return null;
  if (/[^\w./~^@-]/.test(ref) || ref.includes("..") || ref.startsWith("-")) return null;
  return ref;
};

async function gitRun(repo, args, runAsUser = null) {
  const dir = resolve(String(repo || INTEGRATION_REPO));
  // 以 root 运行时，git 会因「dubious ownership」拒绝非 root 属主的仓库。
  // 用 -c safe.directory=<repo> 注入单仓库信任，避免依赖全局 gitconfig 或 sudo 环境。
  const r = await run(["git", "-c", `safe.directory=${dir}`, ...(args[0] === "commit" || args[0] === "add" ? [] : ["-c", "core.fsmonitor=false"]), ...args], {
    cwd: dir,
    env: { GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0", GIT_PAGER: "cat" },
    runAsUser,
  });
  return { repo: dir, ok: r.ok, exitCode: r.exitCode, stdout: r.stdout, stderr: r.stderr, timedOut: r.timedOut, stdoutTruncated: r.stdoutTruncated };
}

export async function gitStatus({ repo, __workspace } = {}) {
  const r = await gitRun(repo, ["status", "--short", "--branch", "--untracked-files=normal"], __workspace ? WORKSPACE_USER : null);
  if (!r.ok) return { repo: r.repo, ok: false, error: r.stderr.slice(0, 500) };
  const lines = r.stdout.split(/\r?\n/).filter(Boolean);
  return { repo: r.repo, ok: true, branch: lines[0] || null, entries: lines.slice(1), clean: lines.length <= 1 };
}

export async function gitDiff({ repo, from = null, to = "HEAD", path = null, statOnly = false, __workspace } = {}) {
  const args = ["diff", "--no-color", "--no-ext-diff", "--no-textconv"];
  if (statOnly) args.push("--stat");
  if (from) {
    const f = safeRef(from);
    if (!f) return { ok: false, error: "from ref 非法" };
    args.push(f);
  }
  const t = safeRef(to);
  if (!t) return { ok: false, error: "to ref 非法" };
  args.push(t);
  args.push("--");
  if (path) args.push(String(path));
  const r = await gitRun(repo, args, __workspace ? WORKSPACE_USER : null);
  if (!r.ok) return { repo: r.repo, ok: false, error: r.stderr.slice(0, 500) };
  return {
    repo: r.repo,
    ok: true,
    from: from || "working-tree",
    to: t,
    path: path || null,
    content: r.stdout,
    bytes: r.stdout.length,
    truncated: r.stdoutTruncated,
  };
}

export async function gitLog({ repo, limit = 20, path = null, since = null, until = null, __workspace } = {}) {
  const count = clampInt(limit, 1, 200, 20);
  const args = ["log", `-n${count}`, "--date=iso-strict", "--pretty=format:%H%x1f%ad%x1f%an%x1f%s%x1e"];
  if (since) args.push(`--since=${String(since).slice(0, 40)}`);
  if (until) args.push(`--until=${String(until).slice(0, 40)}`);
  if (path) args.push("--", String(path));
  const r = await gitRun(repo, args, __workspace ? WORKSPACE_USER : null);
  if (!r.ok) return { repo: r.repo, ok: false, error: r.stderr.slice(0, 500) };
  const commits = r.stdout
    .split("\u001e")
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      const [sha, date, author, subject] = chunk.split("\u001f");
      return { sha, date, author, subject };
    });
  return { repo: r.repo, ok: true, commits, count: commits.length };
}

export async function gitCommit({ repo, message, addAll = true, author = null } = {}) {
  const msg = String(message || "").trim();
  if (!msg) return { ok: false, error: "commit message 不能为空" };
  const dir = resolve(String(repo || INTEGRATION_REPO));
  if (addAll) {
    const add = await gitRun(dir, ["add", "-A"], NATIVE_WORKTREES ? WORKSPACE_USER : null);
    if (!add.ok) return { repo: dir, ok: false, error: `git add 失败：${add.stderr.slice(0, 400)}` };
  }
  const args = ["commit", "-m", msg];
  if (author) args.push("--author", String(author));
  const commit = await gitRun(dir, args, NATIVE_WORKTREES ? WORKSPACE_USER : null);
  if (!commit.ok) {
    return { repo: dir, ok: false, error: commit.stderr.slice(0, 600) };
  }
  const head = await gitRun(dir, ["rev-parse", "HEAD"], NATIVE_WORKTREES ? WORKSPACE_USER : null);
  return {
    repo: dir,
    ok: true,
    commit: head.ok ? head.stdout.trim() : null,
    message: msg,
    output: commit.stdout.trim(),
  };
}
