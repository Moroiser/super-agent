# Multi-Entry AI Agent Continuity Cookbook

- **Layer**: L3 (Living Continuity Cookbook)
- **Verified**: 2026-12-26
- **Review-After-Days**: 90

> How to share one live engineering context across **local coding clients**, **web/mobile ChatGPT & Gemini**, and **multiple laptops/servers**—without vendor lock-in or manual copy-pasting.

## Why Multi-Entry Continuity Matters

On **December 7, 2026**, **OpenAI, Microsoft, NVIDIA, and Notion** published a joint industry open letter on **Interoperable Context**—explicitly calling out "digital amnesia" and vendor lock-in whenever individuals or teams switch AI tools, and converging on **MCP**, **`AGENTS.md`**, and **Agent Skills / Plugins** as open building blocks (alongside the Linux Foundation's **Agentic AI Foundation / AAIF**).

Meanwhile, in everyday engineering practice—popularized in multi-agent collaboration workflows such as **Digital Life Kazike (`KKKKhazix/khazix-skills`, `agent-cast`)**—developers increasingly combine multiple specialized AI models (for example, letting one model orchestrate plans, another implement backend modules, and another review or advise) rather than relying on one monolithic chat window.

**Super Agent** turns both trends into a runnable, self-hostable engineering protocol today—without hard-coding any vendor to a fixed role.

---

## Choose Your Setup Mode

| Mode | What You Have | How Context & Handoff Flow | Setup Effort |
|---|---|---|---|
| **Mode 1 · Local Multi-Client** | 1 workstation with 2+ CLI/IDE agents (Claude Code, Codex, Antigravity, Cursor, Gemini CLI) | Shared workspace `AGENTS.md` + local **ANECA** handoff file (`active <-> paused -> done`) + shared `skills/` | ~5 minutes |
| **Mode 2 · Cloud & Web AI Bridge** | Web ChatGPT, Web Gemini, mobile apps + local repos | Short thin bootstrap rule in each client + authorized **MCP Operator** (`server_context`) pointing to one canonical truth | ~15 minutes |
| **Mode 3 · Self-Hosted Relay Server** | Multiple laptops / desktops / mobile / web AI clients | Lightweight always-on VPS hosting `ANECA`, `MCP Operator`, project registry, and optional reverse-SSH tunnels to workstations | ~30 minutes |

---

## Mode 1: Local Multi-Client Continuity (Single Machine)

When switching between Claude Code, Codex, Cursor, Antigravity, or Gemini CLI on one computer:

1. **Keep one canonical `AGENTS.md`** at the workspace root. Never maintain divergent prompt copies per IDE; if a client requires its own dotfile, make it a 3-line pointer to `AGENTS.md`.
2. **Track active tasks in ANECA** (`modules/engineering-continuity/`):
   ```sh
   PYTHONPATH=modules/engineering-continuity \
     python3 -m aneca.cli --root . --state ./state context
   ```
   Every agent reads the exact same `active` / `paused` tasks, `revision` counter, and `next` pointer before touching code.
3. **Prevent split-brain edits with optimistic concurrency (`revision`) + single-writer Git worktree checks**: if two agents collide on a task, ANECA fails closed (`409` / revision mismatch) instead of silently clobbering work.
4. **Orchestrate dynamically instead of locking vendor roles**: assign whichever model currently fits best (strength, native tools, quota) and hand off cleanly via ANECA whenever you switch.

---

## Mode 2: Bridging Web ChatGPT, Web Gemini & Mobile Clients

Web-based AI apps cannot directly run `ssh` or inspect your local filesystem. To bring them into the exact same continuity loop without pasting giant prompts:

1. **Deploy the standalone MCP Operator** (`modules/server-infrastructure/mcp-operator/`) behind HTTPS with scoped read/write authorization.
2. **Expose a compact `server_context` entry tool** returning:
   - Current live guide & routing pointers (`guide.instructions`),
   - Active/paused ANECA handoffs,
   - Registered project & service metadata.
3. **Add a 3-line global bootstrap rule** in each web/desktop client:
   - For general public chat or offline tasks: do not call the relay.
   - For ongoing personal projects or task continuation: fetch `server_context` first, then check the matching handoff.
   - If the entry is unavailable or unauthorized: report honestly which layer was not verified—never fabricate live state from old chat memory.

---

## Mode 3: Self-Hosted Relay Server (Cross-Device Seamless Continuity)

If you work across multiple computers (office laptop, home workstation, backup machine) plus phone and web AI:

1. **Prepare one lightweight Linux VPS** (2 vCPU / 2–4 GB RAM is plenty) as your **sovereign continuity relay**:
   - Hosts your canonical private operations repository (rules, project registry, runbooks),
   - Runs `ANECA` handoff state and the portable Server Console (`modules/server-infrastructure/console`),
   - Exposes an authenticated HTTPS **MCP endpoint** for web and mobile AI clients.
2. **Connect workstations via outbound reverse SSH tunnels** (e.g., Workstation A -> relay `127.0.0.1:2201`, Workstation B -> `127.0.0.1:2202`) using least-privilege keys.
   - Now an authorized agent on your phone, web browser, or Laptop A can inspect live rules on the relay, check whether Laptop B is online, and pick up work seamlessly.
3. **Keep public framework & private relay strictly separated**:
   - Track **`Super Agent`** only for generic, reusable architecture.
   - Keep personal relay configs, host topology, curated feeds, prompts, and secrets in your **own private repository** (see [Architecture & Public Boundary](ARCHITECTURE-BOUNDARY.md)).

---

## Modular Personal Workbench: Why Native-First Beats Reinvention

Even as each new generation of AI models makes writing code dramatically cheaper, **maintaining a monolithic custom fork still carries permanent lifecycle cost**: dependency CVEs, upstream drift, auth bugs, database migrations, and UI upkeep.

Super Agent embraces the same modular philosophy shared by modern plugin-first ecosystems:

- **Agent Runtime Layer — [DeepSeek Harness (`dsh`)](https://github.com/deepseek-ai/deepseek-harness)**: Shares the "Super Agent" name and vision (`dsh-superagent-prototype`) through an *"everything is a plugin"* architecture (Cordis-based swappable agent loops, routers, tool registries, and `#dsh-plugin` community modules). Instead of building a fragile custom agent harness from scratch, mount DSH natively.
- **Domain Intelligence Layer — [AIHOT](https://github.com/KKKKhazix/AIHOT) & RSS/Atom**: Instead of writing and debugging bespoke scrapers inside your core app, deploy mature community-maintained intelligence engines independently and wire them via declarative [Field Packs](FIELD-PACK-CONTRACT.md).
- **Domain Apps Layer**: Media galleries, scientific analyzers, note vaults, and game panels remain on native upstream releases with native upgrades and verified backups.

**The compounding payoff:** the faster open-source communities and AI labs innovate, the stronger your personal workbench becomes—while your own custom maintenance burden shrinks.

---

## Review Triggers

Revisit this cookbook whenever:
1. Native `AGENTS.md` or `MCP` client bootstrap mechanisms change across major desktop/web AI clients;
2. New continuity primitives in `ANECA` simplify multi-host handoffs.
