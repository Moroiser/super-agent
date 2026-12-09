// Three host-level Agent slots shared across all managed repositories.
// A lease occupies one slot and selects one project worktree inside it.
import { randomUUID } from "node:crypto";
import { chownSync, readFileSync, writeFileSync, renameSync, unlinkSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { hasUnintegratedPatches } from "./workspace-git.js";
import { auditStore } from "../audit/store.js";
import {
  DEFAULT_PROJECT,
  NATIVE_WORKTREES,
  PROJECT_ALIASES,
  PROJECTS,
  WORKTREE_PROJECTS,
  STATE_DIR,
  WORKSPACE_USER,
  WORKSPACES_ROOT,
} from "./config.js";

const FILE = `${STATE_DIR}/workspace-leases.json`;
const TTL_MS = 2 * 60 * 60 * 1000;
const SLOTS = [1, 2, 3];
const WORKSPACE_UID = Number(execFileSync("id", ["-u", WORKSPACE_USER], { encoding: "utf8" }).trim());
const WORKSPACE_GID = Number(execFileSync("id", ["-g", WORKSPACE_USER], { encoding: "utf8" }).trim());
function load() {
  let value;
  try {
    value = JSON.parse(readFileSync(FILE, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw new Error("Workspace lease state unreadable; refusing to allocate", { cause: error });
  }
  if (!Array.isArray(value) ||
      value.some(item => !item || typeof item.token !== "string" ||
        !SLOTS.includes(item.slot) || !WORKTREE_PROJECTS[item.project] ||
        !Number.isFinite(item.expiresAt)) ||
      new Set(value.map(item => item.slot)).size !== value.length ||
      new Set(value.map(item => item.token)).size !== value.length) {
    throw new Error("Workspace lease state invalid; refusing to allocate");
  }
  return value;
}
function persist(leases) {
  const pending = FILE + "." + randomUUID() + ".tmp";
  try {
    writeFileSync(pending, JSON.stringify(leases, null, 2) + "\n", { mode: 0o600, flag: "wx" });
    renameSync(pending, FILE);
  } finally {
    try { unlinkSync(pending); } catch (error) { if (error.code !== "ENOENT") throw error; }
  }
}
function now() { return Date.now(); }

// Every transport uses the existing audit database's native writer lock.
// JSON remains the sole lease record; never use a stale process-local cache.
function withLeases(operation) {
  return auditStore().transaction(() => {
    const stored = load();
    const before = JSON.stringify(stored);
    const active = stored.filter(item => item.expiresAt > now());
    const result = operation(active);
    if (JSON.stringify(active) !== before) persist(active);
    return result;
  }).immediate();
}
// Historical connector input is accepted only at the boundary. Internally all
// projects and workspaces use a single canonical identifier.
export function normalizeWorktreeProjectId(value = DEFAULT_PROJECT) {
  const id = String(value || DEFAULT_PROJECT).trim();
  return Object.hasOwn(PROJECT_ALIASES, id) ? PROJECT_ALIASES[id] : id;
}
export function worktreeDirectoryId(project = DEFAULT_PROJECT) {
  return normalizeWorktreeProjectId(project);
}
function projectInfo(project = DEFAULT_PROJECT) {
  const id = normalizeWorktreeProjectId(project);
  const config = WORKTREE_PROJECTS[id];
  if (!config) {
    const known = PROJECTS[id];
    if (known) throw new Error(`项目 ${id} 由 ${known.git?.workspace_mode || "独立"} 模式管理，不使用共享 Agent worktree`);
    throw new Error(`未知项目：${id}；可用 worktree 项目：${Object.keys(WORKTREE_PROJECTS).join(", ")}`);
  }
  return config;
}
function gitAsWorkspaceUser(args, cwd) {
  return execFileSync("systemd-run", [
    "--quiet", "--wait", "--pipe", "--collect",
    `--uid=${WORKSPACE_USER}`, `--gid=${WORKSPACE_USER}`,
    `--working-directory=${cwd}`,
    "/usr/bin/git", ...args,
  ], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}
function slotName(slot) { return `agent-${String(slot).padStart(2, "0")}`; }
function branchName(slot) { return `agent/${String(slot).padStart(2, "0")}`; }
export function slotInfo(slot, project = DEFAULT_PROJECT) {
  const config = projectInfo(project);
  const agent = slotName(slot);
  return {
    slot,
    agent,
    project: config.id,
    workspace: `${WORKSPACES_ROOT}/${agent}/${worktreeDirectoryId(config.id)}`,
    repo: config.repo,
    branch: branchName(slot),
    gitIdentity: { name: `Server Agent ${String(slot).padStart(2, "0")}`, email: `${agent}@server.local` },
  };
}
function prepareSlot(slot, project) {
  const info = slotInfo(slot, project);
  const dirty = gitAsWorkspaceUser(["status", "--porcelain"], info.workspace);
  if (dirty) return { available: false, reason: "工作树存在未提交修改", ...info };
  try {
    gitAsWorkspaceUser(["merge-base", "--is-ancestor", info.branch, "main"], info.repo);
    gitAsWorkspaceUser(["merge", "--ff-only", "main"], info.workspace);
  } catch {
    const cherry = gitAsWorkspaceUser(["cherry", "main", info.branch], info.repo);
    if (hasUnintegratedPatches(cherry))
      return { available: false, reason: "分支存在尚未集成到 main 的提交", ...info };
    // A cherry-pick/rebase can integrate the same patch under a different commit hash. With a clean
    // worktree and no unique patch left, realign the slot to main instead of blocking it forever.
    gitAsWorkspaceUser(["reset", "--hard", "main"], info.workspace);
  }
  return { available: true, ...info };
}

export function workspacePool() {
  if (!NATIVE_WORKTREES) return [];
  return withLeases(leases => {
    const active = new Map(leases.map((lease) => [lease.slot, lease]));
    return SLOTS.map((slot) => {
      const lease = active.get(slot);
      return {
        slot,
        agent: slotName(slot),
        leased: Boolean(lease),
        project: lease?.project || null,
        workspace: lease ? slotInfo(slot, lease.project).workspace : null,
        purpose: lease?.purpose || null,
        expiresAt: lease ? new Date(lease.expiresAt).toISOString() : null,
        projects: Object.keys(WORKTREE_PROJECTS),
      };
    });
  });
}

export function claimWorkspace({ purpose = "coding task", project = DEFAULT_PROJECT, reservedPaths = [] } = {}) {
  return withLeases(leases => {
    const config = projectInfo(project);
    const used = new Set(leases.map((lease) => lease.slot));
    const blocked = [];
    for (const slot of SLOTS) {
      if (used.has(slot)) continue;
      if (reservedPaths.includes(slotInfo(slot, config.id).workspace)) {
        blocked.push({ slot, reason: "工作树仍有关联的未完成交接" });
        continue;
      }
      let prepared;
      try {
        prepared = prepareSlot(slot, config.id);
      } catch (error) {
        blocked.push({ slot, reason: String(error?.message || error).slice(0, 300) });
        continue;
      }
      if (!prepared.available) {
        blocked.push({ slot, reason: prepared.reason });
        continue;
      }
      const createdAt = now();
      const lease = {
        token: `ws${slot}_${randomUUID()}`,
        slot,
        project: config.id,
        purpose: String(purpose || "coding task").slice(0, 160),
        createdAt,
        lastSeenAt: createdAt,
        expiresAt: createdAt + TTL_MS,
      };
      leases.push(lease);
      return {
        lease: lease.token,
        ...slotInfo(slot, config.id),
        expiresAt: new Date(lease.expiresAt).toISOString(),
        note: "后续针对该任务的 shell / 文件 / Git 调用携带此 lease；完成后调用 workspace_release。",
      };
    }
    throw new Error(`没有可领取的干净 Agent 槽位${blocked.length ? `：${blocked.map((x) => `${slotName(x.slot)} ${x.reason}`).join("；")}` : ""}`);
  });
}

function resolveLease(leases, token, touch) {
  const value = String(token || "").trim();
  if (!value) return null;
  const lease = leases.find((item) => item.token === value);
  if (!lease) throw new Error("workspace lease 无效或已过期，请重新调用 workspace_claim");
  if (touch) {
    lease.lastSeenAt = now();
    lease.expiresAt = lease.lastSeenAt + TTL_MS;
  }
  return { ...lease, ...slotInfo(lease.slot, lease.project || DEFAULT_PROJECT) };
}

export function resolveWorkspaceLease(token, { touch = true } = {}) {
  return withLeases(leases => resolveLease(leases, token, touch));
}

export function releaseWorkspace(token) {
  return withLeases(leases => {
    const lease = resolveLease(leases, token, false);
    if (!lease) throw new Error("workspace lease required");
    leases.splice(leases.findIndex(item => item.token === lease.token), 1);
    return { released: true, slot: lease.slot, agent: lease.agent, project: lease.project, workspace: lease.workspace, branch: lease.branch };
  });
}

export function bindWorkspaceArgs(tool, rawArgs = {}) {
  const args = { ...(rawArgs || {}) };
  const lease = args.lease ? resolveWorkspaceLease(args.lease) : null;
  delete args.lease;
  if (!lease) return args;
  args.__workspace = lease.workspace;
  const makePath = (value) => {
    if (value == null || value === "") return lease.workspace;
    const text = String(value);
    return text.startsWith("/") ? text : resolve(lease.workspace, text);
  };
  if (tool === "exec") {
    if (!args.cwd) args.cwd = lease.workspace;
    args.runAsUser = WORKSPACE_USER;
  }
  if (["git_status", "git_diff", "git_log", "git_commit"].includes(tool) && !args.repo) args.repo = lease.workspace;
  if (tool === "detect_project" && !args.path) args.path = lease.workspace;
  if (["list_directory", "search_files"].includes(tool) && !args.path) args.path = lease.workspace;
  if (["read_file", "write_file", "apply_patch", "create_file", "delete_file"].includes(tool)) args.path = makePath(args.path);
  if (["list_directory", "search_files"].includes(tool) && args.path) args.path = makePath(args.path);
  if (["move_file", "copy_file"].includes(tool)) {
    args.from = makePath(args.from);
    args.to = makePath(args.to);
  }
  return args;
}

export function normalizeWorkspaceOwnership(tool, args = {}) {
  const workspace = args.__workspace;
  if (!workspace) return;
  let target = null;
  if (["write_file", "apply_patch", "create_file"].includes(tool)) target = args.path;
  if (["move_file", "copy_file"].includes(tool)) target = args.to;
  if (!target) return;
  const absolute = resolve(String(target));
  const root = resolve(workspace);
  if (!(absolute === root || absolute.startsWith(root + "/"))) return;
  try { chownSync(absolute, WORKSPACE_UID, WORKSPACE_GID); } catch {}
  let parent = dirname(absolute);
  while (parent === root || parent.startsWith(root + "/")) {
    try { chownSync(parent, WORKSPACE_UID, WORKSPACE_GID); } catch {}
    if (parent === root) break;
    parent = dirname(parent);
  }
}
