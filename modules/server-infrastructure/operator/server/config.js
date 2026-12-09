// Portable local Operator configuration. The launcher supplies non-secret instance facts.
// This is an owner-trusted OS process, not a file sandbox or a network authentication layer.
import { readFileSync, statSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { userInfo } from "node:os";

const env = process.env;
function requiredPath(name, directory = false) {
  const value = env[name];
  if (!value || !isAbsolute(value)) throw new Error(name + " must be an explicit absolute path");
  if (directory && !statSync(value).isDirectory()) throw new Error(name + " must be an existing directory");
  return value;
}
const int = (value, fallback) => {
  const n = Number(value);
  return value && Number.isSafeInteger(n) && n > 0 ? n : fallback;
};
export const WORKSPACE = requiredPath("OP_MCP_WORKSPACE", true);
export const STATE_DIR = requiredPath("OP_MCP_STATE_DIR", true);
if (statSync(STATE_DIR).mode & 0o077) throw new Error("OP_MCP_STATE_DIR must be private (0700)");
export const PROJECT_REGISTRY_FILE = requiredPath("OP_MCP_PROJECT_REGISTRY_FILE");
const registry = JSON.parse(readFileSync(PROJECT_REGISTRY_FILE, "utf8"));
if (!Array.isArray(registry.projects) || !registry.projects.length ||
    registry.projects.some(p => !p || !/^[a-z0-9][a-z0-9-]{0,39}$/.test(p.id) || !isAbsolute(p.repo || "")) ||
    new Set(registry.projects.map(p=>p.id)).size !== registry.projects.length) {
  throw new Error("Invalid explicit project registry");
}
export const HOST_CONTROL_COMMAND = env.OP_MCP_HOST_CONTROL_COMMAND || null;
if (HOST_CONTROL_COMMAND && !isAbsolute(HOST_CONTROL_COMMAND)) throw new Error("Host control command must be absolute");
export const NATIVE_WORKTREES = Boolean(HOST_CONTROL_COMMAND);
export const PROJECTS = Object.freeze(Object.fromEntries(registry.projects.map(p=>[p.id,Object.freeze(p)])));
export const WORKTREE_PROJECTS = Object.freeze(Object.fromEntries(Object.entries(PROJECTS).filter(([,p])=>NATIVE_WORKTREES && p.git?.workspace_mode === "shared-worktree")));
export const PROJECT_ALIASES = Object.freeze({});
export const PROJECT_INPUT_ALIASES = Object.freeze([]);
export const PROJECT_REGISTRY = Object.freeze(registry);
export const DEFAULT_PROJECT = env.OP_MCP_DEFAULT_PROJECT || registry.projects[0].id;
if (!Object.hasOwn(PROJECTS,DEFAULT_PROJECT)) throw new Error("Unknown default project");
export const INTEGRATION_REPO = PROJECTS[DEFAULT_PROJECT].repo;
export const WORKSPACE_USER = env.OP_MCP_WORKSPACE_USER || userInfo().username;
export const WORKSPACES_ROOT = env.OP_MCP_WORKSPACES_ROOT || join(WORKSPACE,"worktrees");
export const RUNTIME_MANIFEST_FILE = env.OP_MCP_RUNTIME_MANIFEST_FILE || join(STATE_DIR,"runtime.json");
export const CONTEXT_ZONES = Array.isArray(registry.zones) ? registry.zones : [];
export const RESOURCE_URL = env.OP_MCP_RESOURCE_URL || "local-stdio";
export const STDIO_CLIENT_ID = env.OP_MCP_STDIO_CLIENT_ID || "local-stdio";
export const HOST_CONTROL_ENV = Object.freeze({});
export const EXEC_HOST_GUIDANCE = "";
export const LIMITS = Object.freeze({
  defaultTimeoutMs: int(env.OP_MCP_DEFAULT_TIMEOUT_MS,30000),
  maxTimeoutMs: int(env.OP_MCP_MAX_TIMEOUT_MS,300000),
  defaultOutputBytes: int(env.OP_MCP_DEFAULT_OUTPUT_BYTES,256*1024),
  maxOutputBytes: int(env.OP_MCP_MAX_OUTPUT_BYTES,1024*1024),
  maxConcurrentCalls: int(env.OP_MCP_MAX_CONCURRENT_CALLS,16),
  maxCallsPerMinute: int(env.OP_MCP_MAX_CALLS_PER_MINUTE,1800),
  maxFileBytes: int(env.OP_MCP_MAX_FILE_BYTES,2*1024*1024),
  maxReadLines: int(env.OP_MCP_MAX_READ_LINES,1000),
  defaultDirDepth: int(env.OP_MCP_DEFAULT_DIR_DEPTH,2),
  maxDirDepth: int(env.OP_MCP_MAX_DIR_DEPTH,5),
  maxDirEntries: int(env.OP_MCP_MAX_DIR_ENTRIES,500),
  maxSearchHits: int(env.OP_MCP_MAX_SEARCH_HITS,200),
});
export const STATE_FILES = Object.freeze({auditDb:join(STATE_DIR,"audit.sqlite")});
export const SERVER_INFO = Object.freeze({name:env.OP_MCP_SERVER_NAME || "server-operator",version:"0.1.0-preview"});
