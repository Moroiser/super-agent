# Server Operator (`@super-agent/server-operator`)

An independently installable Linux **Model Context Protocol (MCP)** stdio server for owner-authorized engineering and operational diagnostics. It depends only on explicit local configuration and can be adopted without installing the Super Agent web portal.

---

## 1. Security Boundary

- **Not a multi-tenant sandbox**: Server Operator runs as an owner-trusted local OS process over `stdio`.
- **Fail-closed startup**: Refuses to boot unless explicit absolute paths (`OP_MCP_WORKSPACE`, private `0700` `OP_MCP_STATE_DIR`, and `OP_MCP_PROJECT_REGISTRY_FILE`) are supplied. Never guesses host repositories, credentials, or privileged defaults.
- **Audit trail**: Records every tool invocation to a local SQLite audit database (`<OP_MCP_STATE_DIR>/audit.sqlite`) without storing raw secret values.

---

## 2. Configuration

| Environment Variable | Required | Purpose |
| --- | --- | --- |
| `OP_MCP_WORKSPACE` | Yes | Explicit absolute workspace root directory |
| `OP_MCP_STATE_DIR` | Yes | Private (`0700`) state directory for `audit.sqlite` and runtime manifests |
| `OP_MCP_PROJECT_REGISTRY_FILE` | Yes | Explicit JSON file enumerating allowed projects and repository paths |
| `OP_MCP_HOST_CONTROL_COMMAND` | No | Optional absolute path to a trusted native host-control wrapper (enables shared-worktree & continuity actions) |
| `OP_MCP_DEFAULT_PROJECT` | No | Default project ID from the registry |
| `OP_MCP_SERVER_NAME` | No | Custom MCP server identifier (default: `server-operator`) |

---

## 3. Standalone Installation & Verification

```sh
cd modules/server-infrastructure/operator
npm ci
npm test
```

Launch over `stdio` from any MCP-compatible client (Claude Desktop, Codex, Gemini CLI, or custom harnesses) by pointing to `node server/stdio.js` with the required environment variables above.
