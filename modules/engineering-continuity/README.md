# Engineering Continuity (`ANECA`)

**Agent-Neutral Engineering Continuity Architecture** — a zero-dependency Python 3.11+ protocol and CLI that preserves engineering state, single-writer discipline, and task handoffs across different AI agents, sessions, and physical devices.

## Why It Exists

Open standards such as `AGENTS.md`, `MCP`, and industry efforts like *Interoperable Context* focus on **static context portability** (instructions, knowledge bases, tools). Real multi-agent and multi-device engineering fails on **dynamic execution continuity**:

- An agent times out mid-task — what was committed vs. what was actually deployed?
- Two agents on two machines try to edit the same repository — who owns the active lease?
- You switch from one AI client to another — how does the new agent read live ground truth instead of stale chat memory?

`aneca` solves this using **local-sovereign, append-safe JSON/file state + Git worktree verification**, with zero vendor lock-in and zero cloud dependencies.

## Handoff State Machine

```text
  start ──▶ active ◀── resume ── paused
               │   ─── pause ──▶    │
               └────── finish ──────┴──▶ done (immutable)
```

Every transition enforces:
- **Optimistic concurrency (`revision`)**: stale updates are rejected atomically via file locks (`fcntl`).
- **Single-writer worktree guard**: validates that a worktree belongs to the registered project repository and catches dirty/abandoned worktrees (`worktree_alerts`).
- **Channel neutrality (`--via ssh|codex|mcp|dsh`)**: SSH operators and MCP agents read and mutate the exact same state source.

## 60-Second Runnable Demo

No installation or external packages required (Python 3.11+ & `git`):

```sh
# 1. Create a tiny sandbox with a registered Git repo
DEMO=$(mktemp -d)
mkdir -p "$DEMO/repo" "$DEMO/root/config" "$DEMO/state"
git -C "$DEMO/repo" init -b main
git -C "$DEMO/repo" -c user.name=Demo -c user.email=demo@example.invalid commit --allow-empty -m "init"

cat > "$DEMO/root/config/project-registry.json" <<EOF
{"projects": [{"id": "demo-app", "repo": "$DEMO/repo"}]}
EOF

# 2. Inspect live context and status (read-only, non-root) — returns structured JSON
PYTHONPATH=modules/engineering-continuity \
  python3 -m aneca.cli --root "$DEMO/root" --state "$DEMO/state" status

# 3. Record a task handoff checkpoint (writes require root / privileged wrapper by design
#    so unprivileged agents cannot silently forge shared continuity state)
# sudo PYTHONPATH=modules/engineering-continuity \
#   python3 -m aneca.cli --root "$DEMO/root" --state "$DEMO/state" \
#   start demo-app auth-refactor --note "Extracting OAuth token verifier" --via mcp
#
# sudo PYTHONPATH=modules/engineering-continuity \
#   python3 -m aneca.cli --root "$DEMO/root" --state "$DEMO/state" \
#   finish work-<id> 1 --note "Verified and merged" --via ssh

rm -rf "$DEMO"
```

## Running Tests

```sh
PYTHONPATH=modules/engineering-continuity python3 -m unittest discover -s modules/engineering-continuity/tests -v
```
