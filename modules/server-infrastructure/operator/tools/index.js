// Operator 工具注册表。
//
// 目标是把 ChatGPT 变成接近 SSH 的开发 Agent：exec 覆盖绝大多数能力，
// 文件与 Git 工具是便于模型操作的结构化便捷入口。这里只做输出/超时预算，不做权限 allowlist。
import { z } from "zod";
import { readFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { DEFAULT_PROJECT, HOST_CONTROL_COMMAND, HOST_CONTROL_ENV, EXEC_HOST_GUIDANCE, PROJECT_INPUT_ALIASES, CONTEXT_ZONES, NATIVE_WORKTREES, INTEGRATION_REPO, LIMITS, PROJECTS, PROJECT_REGISTRY, PROJECT_REGISTRY_FILE, RESOURCE_URL, RUNTIME_MANIFEST_FILE, SERVER_INFO, STATE_DIR, WORKSPACE, WORKTREE_PROJECTS } from "../server/config.js";
import { recordCall, readAuditEvents, auditStats, reserveMcpCall, releaseMcpCall } from "../audit/store.js";
import { execShell } from "../adapters/exec.js";
import {
  readFileRange,
  writeFileRange,
  createFile,
  deleteFile,
  moveFile,
  copyFileTo,
  listDirectory,
  searchFiles,
  applyPatch,
} from "../adapters/fs.js";
import { gitStatus, gitDiff, gitLog, gitCommit } from "../adapters/git.js";
import { serverOverview, processes, services } from "../adapters/system.js";
import { detectProject } from "../adapters/detect.js";
import { serverContext, attachSharedContext } from "../adapters/context.js";
import { bindWorkspaceArgs, claimWorkspace, normalizeWorkspaceOwnership, releaseWorkspace, resolveWorkspaceLease, workspacePool } from "../server/workspaces.js";

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const MUTATING = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
const DESTRUCTIVE = { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false };
const LEASE = z.string().optional().describe("Workspace lease returned by workspace_claim. Carry it on project file/Git/shell calls for this task.");

function envelope({ data, source, pagination = null, truncated = false, warnings = [], note = null }) {
  return {
    data,
    source,
    timestamp: new Date().toISOString(),
    pagination,
    truncated,
    warnings,
    ...(note ? { note } : {}),
  };
}

function truncateToBudget(value, maxBytes) {
  const serialized = JSON.stringify(value);
  if (Buffer.byteLength(serialized, "utf8") <= maxBytes) return { value, truncated: false };
  if (Array.isArray(value)) {
    const kept = [];
    for (const item of value) {
      kept.push(item);
      if (Buffer.byteLength(JSON.stringify(kept), "utf8") > maxBytes) {
        kept.pop();
        break;
      }
    }
    return { value: kept, truncated: true };
  }
  return {
    value: { truncatedPayload: true, note: "结果超过单次返回上限，已截断；请缩小范围或分页。", preview: serialized.slice(0, Math.max(200, maxBytes - 200)) },
    truncated: true,
  };
}

function wrap(source, handler, { maxBytes = LIMITS.defaultOutputBytes } = {}) {
  return async (args, extra) => {
    const started = Date.now();
    const context = extra?.authInfo ?? extra ?? {};
    const user = context?.subject || null;
    const clientId = context?.clientId || context?.subject || "unknown";
    const sessionId = extra?.sessionId || null;

    const denied = (reason, message, retryAfterSeconds = 1) => {
      const result = envelope({
        data: { ok: false, reason, retryAfterSeconds },
        source,
        warnings: [message],
      });
      const serialized = JSON.stringify(result, null, 1);
      recordCall({
        tool: source, user, clientId, sessionId, params: args,
        durationMs: Date.now() - started,
        resultBytes: Buffer.byteLength(serialized),
        success: false,
        error: message,
      });
      return {
        isError: true,
        content: [{ type: "text", text: serialized }],
        structuredContent: result,
      };
    };

    let reservation;
    try {
      reservation = reserveMcpCall({
        clientId,
        maxCallsPerMinute: LIMITS.maxCallsPerMinute,
        maxConcurrentCalls: LIMITS.maxConcurrentCalls,
      });
    } catch {
      return denied("rate_limiter_unavailable", "MCP shared rate limiter unavailable; tool call denied", 5);
    }
    if (!reservation.allowed) {
      const rateLimited = reservation.reason === "rate_limit";
      return denied(
        reservation.reason,
        rateLimited ? "MCP rate limit exceeded" : "MCP concurrency limit exceeded",
        reservation.retryAfterSeconds ?? 1,
      );
    }

    let payload;
    let error = null;
    try {
      const effectiveArgs = ["workspace_claim", "workspace_release", "version_start"].includes(source)
        ? args
        : bindWorkspaceArgs(source, args);
      payload = await handler(effectiveArgs);
      normalizeWorkspaceOwnership(source, effectiveArgs);
    } catch (caught) {
      error = caught;
    } finally {
      releaseMcpCall(reservation.leaseId);
    }

    const durationMs = Date.now() - started;
    if (error) {
      recordCall({ tool: source, user, clientId, sessionId, params: args, durationMs, resultBytes: 0, success: false, error: error.message });
      return {
        isError: true,
        content: [{ type: "text", text: "工具执行失败：" + error.message }],
        structuredContent: envelope({ data: null, source, warnings: [error.message] }),
      };
    }

    const dataValue = payload && typeof payload === "object" && payload.__wrapped ? payload.data : payload;
    const operationFailed = payload?.ok === false;
    const operationError = operationFailed
      ? payload.timedOut
        ? "Command timed out"
        : payload.exitCode !== null && payload.exitCode !== undefined
          ? "Command exited with code " + payload.exitCode
          : payload.error ?? payload.detail ?? (source === "exec" ? "Command failed to start" : String(source) + " returned ok=false")
      : null;
    const { value, truncated } = truncateToBudget(dataValue, maxBytes);
    const result = envelope({
      data: value,
      source,
      pagination: payload?.pagination ?? null,
      truncated: truncated || Boolean(payload?.truncated),
      warnings: payload?.warnings ?? [],
      note: payload?.note ?? null,
    });
    const bytes = Buffer.byteLength(JSON.stringify(result), "utf8");
    recordCall({
      tool: source,
      user,
      clientId,
      sessionId,
      params: args,
      durationMs,
      resultBytes: bytes,
      success: !operationFailed,
      error: operationError,
    });
    return {
      ...(operationFailed ? { isError: true } : {}),
      content: [{ type: "text", text: JSON.stringify(result, null, 1).slice(0, maxBytes) }],
      structuredContent: result,
    };
  };
}

const tools = [];
const add = (name, config, handler, options) => {
  if (name.startsWith("version_") && !HOST_CONTROL_COMMAND) return;
  if (["workspace_claim", "workspace_release"].includes(name) && (!NATIVE_WORKTREES || !Object.keys(WORKTREE_PROJECTS).length)) return;
  tools.push({ name, config: { ...config, annotations: { ...(config.annotations || {}) } }, handler, options });
};

add(
  "server_overview",
  {
    title: "服务器整体概览",
    description: "Host, OS, CPU, load, memory, swap and uptime for the server. Lightweight starting point before more specific work.",
    inputSchema: {},
    annotations: READ_ONLY,
  },
  async () => ({
    ...(await serverOverview()),
    operator: {
      mode: "single",
      workspacePool: workspacePool(),
      projects: PROJECTS,
      worktreeProjects: Object.keys(WORKTREE_PROJECTS),
      defaultProject: DEFAULT_PROJECT,
      integrationRepo: INTEGRATION_REPO,
    },
  }),
);

add(
  "server_context",
  {
    title: "服务器动态上下文",
    description:
      "Starting point for configured host work. Returns project inventory and, when a native controller is configured, the current handoff and shared startup rules. Use detail=resolved when exact paths are needed.",
    inputSchema: {
      detail: z.enum(["summary", "resolved"]).optional(),
      project: z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/).optional(),
    },
    annotations: READ_ONLY,
  },
  async ({ detail = "summary", project } = {}) => {
    const [overview, registryText] = await Promise.all([
      HOST_CONTROL_COMMAND ? serverOpsJson(["context", ...(project ? [project] : []), ...(detail === "resolved" ? ["--resolved"] : [])]) : null,
      readFile(PROJECT_REGISTRY_FILE, "utf8"),
    ]);
    const registry = JSON.parse(registryText);
    if (project) registry.projects = registry.projects.filter(({ id }) => id === project);
    const inventory = serverContext({
      runtimeManifestPath: RUNTIME_MANIFEST_FILE,
      projectRegistry: registry,
      detail,
      zones: CONTEXT_ZONES,
    });
    if (overview) return attachSharedContext(inventory, overview);
    inventory.observations.shared_context = "not_configured";
    return inventory;
  },
);

add(
  "project_catalog",
  {
    title: "项目与控制面目录",
    description: "Return the server project registry: shared-worktree projects, autonomous projects, host control planes and future project families. Use this before deciding whether a task belongs in Git, host control plane, Docker or a project-native workflow.",
    inputSchema: {},
    annotations: READ_ONLY,
  },
  async () => PROJECT_REGISTRY,
);

add(
  "workspace_claim",
  {
    title: "领取代码工作区",
    description: `Claim one of the configured host-level Agent workspaces for a shared-worktree project (${[...Object.keys(WORKTREE_PROJECTS), ...PROJECT_INPUT_ALIASES].join(", ")}). Autonomous projects such as OpenClaw are intentionally not claimable.`,
    inputSchema: {
      purpose: z.string().max(160).optional(),
      project: z.enum([...Object.keys(WORKTREE_PROJECTS), ...PROJECT_INPUT_ALIASES]).optional(),
    },
    annotations: MUTATING,
  },
  async (args) => {
    const { open } = await serverOpsJson(["handoff", "status"]);
    const reservedPaths = open.map(row => row.worktree?.path).filter(Boolean);
    return claimWorkspace({ ...args, reservedPaths });
  },
);

add(
  "workspace_release",
  {
    title: "释放代码工作区",
    description: "Release a previously claimed Agent project worktree after its task is committed/integrated or intentionally stopped.",
    inputSchema: { lease: z.string() },
    annotations: MUTATING,
  },
  async (args) => releaseWorkspace(args.lease),
);

const execFileAsync = promisify(execFile);
async function serverOpsJson(args) {
  const { stdout } = await execFileAsync(HOST_CONTROL_COMMAND, args, {
    timeout: 60_000,
    maxBuffer: 128 * 1024,
    env: { ...process.env, ...HOST_CONTROL_ENV },
  });
  return JSON.parse(stdout);
}

function versionWorkflow(args) {
  return serverOpsJson(["version", ...args]);
}

add(
  "version_status",
  {
    title: "查看项目版本",
    description: "Read the server's shared local Git and deployed version inventory. The remote Git entry is the last fetched ref. Does not fetch or update anything.",
    inputSchema: { project: z.enum(Object.keys(PROJECTS)).optional() },
    annotations: READ_ONLY,
  },
  async ({ project }) => versionWorkflow(project ? ["status", project] : ["status"]),
);

add(
  "version_job",
  {
    title: "查询版本任务",
    description: "Look up a version job ID after disconnect, completion or timeout. Use before retrying a job.",
    inputSchema: { id: z.string().regex(/^server-version-[0-9a-f]{12}$/) },
    annotations: READ_ONLY,
  },
  async ({ id }) => versionWorkflow(["job", id]),
);

add(
  "version_start",
  {
    title: "提交版本操作",
    description: "When requested, start the canonical version workflow with an exact reviewed Git SHA or native release version. Integration requires a lease for the project. Integration, GitHub push and production deploy are separate actions. Poll version_job after submission.",
    inputSchema: {
      action: z.enum(["integrate", "push", "pull", "deploy", "plugins", "upgrade", "reconcile"]),
      project: z.enum(Object.keys(PROJECTS)),
      revision: z.string().min(1).max(60),
      lease: LEASE,
    },
    annotations: MUTATING,
  },
  async ({ action, project, revision, lease }) => {
    const args = ["start", action, project, revision];
    if (action === "integrate") {
      const claimed = resolveWorkspaceLease(lease);
      if (!claimed || claimed.project !== project) throw new Error("Use a live workspace lease for this project");
      args.push("--slot", String(claimed.slot));
    }
    return versionWorkflow(args);
  },
);

add(
  "exec",
  {
    title: "执行 shell 命令",
    description:
      "Run a real shell command via /bin/bash -lc using the launcher's native OS permissions. For a configured host worktree lease, commands run as the native workspace user. Paths are not a sandbox. Treat ok=false, non-zero exitCode or timedOut=true as failure. Inspect stderr, stdoutTruncated and stderrTruncated. On timeout inspect native background services before retrying. Native host control operations require the configured controller and existing authorization." + (EXEC_HOST_GUIDANCE ? " " + EXEC_HOST_GUIDANCE : ""),
    inputSchema: {
      lease: LEASE,
      command: z.string().describe("The shell command to execute."),
      cwd: z.string().optional().describe(`Working directory. Defaults to this slot workspace: ${WORKSPACE}`),
      timeoutMs: z.number().int().min(1000).max(LIMITS.maxTimeoutMs).optional(),
      env: z.record(z.string(), z.string()).optional().describe("Extra environment variables."),
      maxOutputBytes: z.number().int().min(4096).max(LIMITS.maxOutputBytes).optional(),
    },
    annotations: DESTRUCTIVE,
  },
  async (args) => execShell(args),
  { maxBytes: LIMITS.maxOutputBytes + 32768 },
);

add(
  "list_directory",
  {
    title: "列出目录",
    description: "List files and directories under any server path, with optional depth and limit. Use to discover paths before read_file or apply_patch.",
    inputSchema: {
      lease: LEASE,
      path: z.string().optional().describe("Absolute path, or relative to a claimed workspace."),
      depth: z.number().int().min(0).max(LIMITS.maxDirDepth).optional(),
      limit: z.number().int().min(1).max(LIMITS.maxDirEntries).optional(),
    },
    annotations: READ_ONLY,
  },
  async (args) => listDirectory(args),
);

add(
  "read_file",
  {
    title: "读取文件",
    description: "Read a text file (optionally a line range) from any server path. Returns path, totalLines, range and content.",
    inputSchema: {
      lease: LEASE,
      path: z.string().describe("Absolute file path, or relative to a claimed workspace."),
      startLine: z.number().int().min(1).optional(),
      endLine: z.number().int().min(1).optional(),
      maxLines: z.number().int().min(1).max(LIMITS.maxReadLines).optional(),
    },
    annotations: READ_ONLY,
  },
  async (args) => readFileRange(args),
);

add(
  "write_file",
  {
    title: "写入文件",
    description: "Write (create or overwrite) a file at any absolute path with the given content. Creates parent directories as needed. Prefer apply_patch for edits to existing files.",
    inputSchema: {
      lease: LEASE,
      path: z.string().describe("Absolute file path, or relative to a claimed workspace."),
      content: z.string().describe("Full file content to write."),
    },
    annotations: { ...DESTRUCTIVE, idempotentHint: true },
  },
  async (args) => writeFileRange(args),
);

add(
  "apply_patch",
  {
    title: "应用补丁",
    description:
      "Apply a unified-diff-style patch to a file (context lines prefixed with space, removals with -, additions with +, optional @@ hunk headers and ---/+++ file headers). This is the preferred way to edit existing code. Returns the number of applied hunks and byte sizes.",
    inputSchema: {
      lease: LEASE,
      path: z.string().describe("Absolute file path to patch, or relative to a claimed workspace."),
      patch: z.string().describe("Unified diff text (with @@ hunks and +/-/context lines)."),
    },
    annotations: MUTATING,
  },
  async (args) => applyPatch(args),
);

add(
  "create_file",
  {
    title: "创建新文件",
    description: "Create a new file at any absolute path. Fails if the file already exists (use write_file to overwrite).",
    inputSchema: { lease: LEASE, path: z.string(), content: z.string().optional() },
    annotations: MUTATING,
  },
  async (args) => createFile(args),
);

add(
  "delete_file",
  {
    title: "删除文件或空目录",
    description: "Delete a file or an empty directory at any absolute path. Non-empty directories are refused to avoid accidental recursive deletion; use exec('rm -rf ...') explicitly for that.",
    inputSchema: { lease: LEASE, path: z.string() },
    annotations: DESTRUCTIVE,
  },
  async (args) => deleteFile(args),
);

add(
  "move_file",
  {
    title: "移动/重命名文件",
    description: "Move or rename a file or directory from one absolute path to another. Creates the target parent directory as needed.",
    inputSchema: { lease: LEASE, from: z.string(), to: z.string() },
    annotations: MUTATING,
  },
  async (args) => moveFile(args),
);

add(
  "copy_file",
  {
    title: "复制文件",
    description: "Copy a file from one absolute path to another. Creates the target parent directory as needed.",
    inputSchema: { lease: LEASE, from: z.string(), to: z.string() },
    annotations: MUTATING,
  },
  async (args) => copyFileTo(args),
);

add(
  "search_files",
  {
    title: "搜索文件内容",
    description: "Recursive content search over any server directory. Returns path, line and snippet. Literal keyword by default; set regex=true for patterns.",
    inputSchema: {
      lease: LEASE,
      query: z.string(),
      path: z.string().optional().describe("Absolute directory. Defaults to /home."),
      fileTypes: z.array(z.string()).optional(),
      limit: z.number().int().min(1).max(LIMITS.maxSearchHits).optional(),
      regex: z.boolean().optional(),
    },
    annotations: READ_ONLY,
  },
  async (args) => searchFiles(args),
);

add(
  "git_status",
  {
    title: "Git 工作区状态",
    description: "Run `git status --short --branch`. Defaults to this Operator slot’s assigned worktree; pass repo only for another repository.",
    inputSchema: { lease: LEASE, repo: z.string().optional().describe(`Repository path. Defaults to ${INTEGRATION_REPO} without a lease`) },
    annotations: READ_ONLY,
  },
  async (args) => gitStatus(args),
);

add(
  "git_diff",
  {
    title: "Git 差异",
    description: "Run `git diff` for any repository. Optionally pass from/to refs, a path, or statOnly=true for a file list.",
    inputSchema: {
      lease: LEASE,
      repo: z.string().optional().describe(`Repository path. Defaults to ${INTEGRATION_REPO} without a lease`),
      from: z.string().optional(),
      to: z.string().optional(),
      path: z.string().optional(),
      statOnly: z.boolean().optional(),
    },
    annotations: READ_ONLY,
  },
  async (args) => gitDiff(args),
);

add(
  "git_log",
  {
    title: "Git 提交历史",
    description: "Run `git log` for any repository with optional path, since/until filters and limit.",
    inputSchema: {
      lease: LEASE,
      repo: z.string().optional().describe(`Repository path. Defaults to ${INTEGRATION_REPO} without a lease`),
      limit: z.number().int().min(1).max(200).optional(),
      path: z.string().optional(),
      since: z.string().optional(),
      until: z.string().optional(),
    },
    annotations: READ_ONLY,
  },
  async (args) => gitLog(args),
);

add(
  "git_commit",
  {
    title: "Git 提交",
    description: "Stage all changes (git add -A) and commit with a message in any repository. Use git_status and git_diff first to review the change.",
    inputSchema: {
      lease: LEASE,
      repo: z.string().optional().describe(`Repository path. Defaults to ${INTEGRATION_REPO} without a lease`),
      message: z.string().describe("Commit message."),
      addAll: z.boolean().optional().describe("Stage all changes first. Defaults to true."),
      author: z.string().optional(),
    },
    annotations: MUTATING,
  },
  async (args) => gitCommit(args),
);

add(
  "processes",
  {
    title: "列出进程",
    description: "List server processes with pid, name, state, ppid, uid, RSS and command line, sorted by memory.",
    inputSchema: { limit: z.number().int().min(1).max(500).optional() },
    annotations: READ_ONLY,
  },
  async (args) => processes(args),
);

add(
  "services",
  {
    title: "列出服务",
    description: "List systemd service units with load/active/sub state and description, optionally filtered by active state.",
    inputSchema: {
      state: z.string().optional().describe("Filter by active state, e.g. active, failed or inactive."),
      limit: z.number().int().min(1).max(1000).optional(),
    },
    annotations: READ_ONLY,
  },
  async (args) => services(args),
);

add(
  "detect_project",
  {
    title: "识别项目",
    description: "Heuristically detect language, framework, git root, test/build commands and deployment hints. Defaults to this Operator slot’s assigned worktree.",
    inputSchema: { lease: LEASE, path: z.string().optional().describe(`Project path. Defaults to ${INTEGRATION_REPO} without a lease`) },
    annotations: READ_ONLY,
  },
  async (args) => detectProject(args),
);

add(
  "operator_audit_logs",
  {
    title: "Operator 调用审计",
    description: "Review what has been done through this Operator: timestamp, tool, user, parameter summary (including the actual exec command), duration, result size and success.",
    inputSchema: { limit: z.number().int().min(1).max(1000).optional(), tool: z.string().optional() },
    annotations: READ_ONLY,
  },
  async ({ limit, tool }) => ({ logs: readAuditEvents({ limit: limit ?? 100, tool }), stats: auditStats({ hours: 24 }) }),
);

add(
  "operator_server_info",
  {
    title: "Operator 服务信息",
    description: "Server identity, transport resource, state directory and limits for this Operator.",
    inputSchema: {},
    annotations: READ_ONLY,
  },
  async () => ({
    server: SERVER_INFO,
    resource: RESOURCE_URL,
    stateDir: STATE_DIR,
    mode: "single",
    defaultWorkspace: WORKSPACE,
    integrationRepo: INTEGRATION_REPO,
    workspacePool: workspacePool(),
    limits: LIMITS,
    writeTools: ["exec", "write_file", "apply_patch", "create_file", "delete_file", "move_file", "copy_file", "git_commit"],
  }),
);

export function registerTools(server, register) {
  for (const item of tools) register(item);
  return tools.length;
}

export { tools, wrap };
