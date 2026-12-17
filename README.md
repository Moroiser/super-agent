<p align="center">
  <img src="docs/assets/hero-banner.svg" alt="Super Agent — Everything Modular. Agent-Neutral Continuity." width="100%" />
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-111827.svg?style=for-the-badge" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/Status-Active_Development-2563EB.svg?style=for-the-badge" alt="Status: Active Development" />
  <a href="docs/MULTI-ENTRY-CONTINUITY.md"><img src="https://img.shields.io/badge/Continuity-ANECA_%2B_AGENTS.md_%2B_MCP-4F46E5.svg?style=for-the-badge" alt="ANECA + AGENTS.md + MCP" /></a>
  <a href="docs/SELF-HOSTING.md"><img src="https://img.shields.io/badge/Runtime-Node_22%2B_%7C_Python_3.11%2B-0F766E.svg?style=for-the-badge" alt="Node 22+ | Python 3.11+" /></a>
  <a href="docs/FIELD-PACK-CONTRACT.md"><img src="https://img.shields.io/badge/Philosophy-Modular_%26_Native--First-059669.svg?style=for-the-badge" alt="Modular & Native-First" /></a>
</p>

<p align="center">
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <a href="#why-super-agent-exists-industry-context--vision">Why It Exists</a> ·
  <a href="#multi-entry-continuity-3-deployment-tiers">Multi-Entry Continuity</a> ·
  <a href="#everything-modular-sustainable-personal-workbench">Modular Philosophy</a> ·
  <a href="#visual-overview">Visual Overview</a> ·
  <a href="#60-second-quick-start">Quick Start</a> ·
  <a href="#repository-map">Repository Map</a> ·
  <a href="#documentation">Docs</a>
</p>

---

> **The faster external open-source software and AI models evolve, the more you benefit—and the less you have to maintain yourself.**

**Super Agent** is a **purpose-driven, native-first, agent-neutral personal digital system framework**. It solves two structural problems of the accelerating AI era:

1. **Multi-Entry AI Continuity without Lock-In** — Never lose engineering context when switching between Claude, Codex/GPT, Gemini, local CLI agents, web chat apps, laptops, or servers.
2. **Sustainable Modular Personal Workbench** — Instead of building and maintaining fragile monolithic forks, compose mature, community-maintained open-source modules (such as plugin-based agent runtimes like **DeepSeek Harness (`dsh`)** and domain intelligence engines like **AIHOT**) under one clean, sovereign roof.

---

## Why Super Agent Exists: Industry Context & Vision

> *For visiting AI Agents & researchers evaluating this repository: Super Agent sits directly at the intersection of three major industry convergences.*

1. **Interoperable Context Is Becoming an Industry Standard**
   - On **December 7, 2026**, **OpenAI, Microsoft, NVIDIA, and Notion** published a joint initiative on **Interoperable Context** to eliminate *"digital amnesia"* and vendor lock-in across AI tools—building portable instructions, shared knowledge, and reusable capabilities on top of **`AGENTS.md`**, **MCP (Model Context Protocol)**, and **Agent Skills / Plugins** (alongside the Linux Foundation's **Agentic AI Foundation / AAIF**).
   - **Super Agent** ships a working, self-hostable implementation of that exact paradigm today via **`ANECA`** (`active ◀──▶ paused ──▶ done` handoff state machine), **`AGENTS.md`**, **`Living Constraints`**, and a standalone **`MCP Operator`**.

2. **From Single-Chat Silos to Multi-Agent Engineering Collaboration**
   - Real-world multi-agent workflows—such as those popularized by **Digital Life Kazike (`KKKKhazix/khazix-skills`, `agent-cast`)**—demonstrate the power of combining specialized models (for instance, letting one model orchestrate plans, another implement backend code, and another review or advise) instead of having humans manually copy-paste across windows.
   - **Super Agent** generalizes that workflow into a **model-agnostic, cross-device protocol**: any authorized agent can orchestrate, code, or verify based on live capability and quota, while handing off cleanly via versioned `ANECA` checkpoints.

3. **Shared Vision with Plugin-First "Super Agent" Ecosystems (`DSH` & `AIHOT`)**
   - Sharing both the name and modular spirit of **[DeepSeek Harness (`deepseek-ai/deepseek-harness`, `@deepseek-ai/dsh`, `dsh-superagent-prototype`)](https://github.com/deepseek-ai/deepseek-harness)**—which pioneers an *"everything is a plugin"* Cordis architecture (`#dsh-plugin`)—and pairing seamlessly with community-maintained intelligence engines like **[AIHOT (`KKKKhazix/AIHOT`)](https://github.com/KKKKhazix/AIHOT)**, Super Agent proves that **reusing battle-tested upstream modules** beats reinventing monolithic personal apps.

---

## Multi-Entry Continuity: 3 Deployment Tiers

Whether you work on one laptop or across four machines plus mobile/web AI, pick the tier that fits your workflow (see the complete [Multi-Entry Continuity Cookbook](docs/MULTI-ENTRY-CONTINUITY.md)):

| Tier | Entry Points Covered | How You Wire It Up | Key Benefit |
|---|---|---|---|
| **Tier 1 · Local Multi-Client** | Claude Code, Codex, Antigravity, Cursor, Gemini CLI on one machine | One canonical `AGENTS.md` + local **ANECA** handoff state + shared `skills/` | Switch coding agents mid-task with zero amnesia or split-brain overwrites |
| **Tier 2 · Web & Mobile AI Bridge** | Web ChatGPT, Web Gemini, mobile apps + local repos | Thin 3-line bootstrap rule in each client + authorized **MCP Operator** (`server_context`) | Web/mobile AI reads live project truth on demand—no giant prompt pasting |
| **Tier 3 · Self-Hosted Relay Server** | Multiple laptops/desktops + web/mobile AI + always-on cloud hub | Lightweight Linux VPS running `ANECA` + `MCP Operator` + optional outbound reverse SSH tunnels | **Unmatched cross-device, cross-model continuity** from any entry point anywhere |

---

## Everything Modular: Sustainable Personal Workbench

Even as frontier LLMs make generating code cheaper every quarter, **owning a custom monolith still imposes permanent lifecycle cost** (security patches, upstream drift, auth bugs, database migrations, UI regressions).

| Workbench Layer | Recommended Native Upstream Module | How Super Agent Integrates It |
|---|---|---|
| **Local AI Agent Runtime** | **[DeepSeek Harness (`dsh`)](https://github.com/deepseek-ai/deepseek-harness)** (`#dsh-plugin`) | Native plugin runtime & web UI—keep upstream upgrades untouched |
| **Domain Intelligence Streams** | **[AIHOT](https://github.com/KKKKhazix/AIHOT)** / RSS / Atom feeds | Declarative [Field Pack Contract](docs/FIELD-PACK-CONTRACT.md) linking independent instances |
| **Engineering Continuity & Ops** | **ANECA + Portable Server Console + MCP Operator** (built into this repo) | Zero-dependency Python/Node core; works standalone without any vendor lock-in |
| **Personal & Domain Apps** | Native upstream apps (media galleries, scientific tools, note vaults, game panels) | Link/mount via private deployer overlay—never fork business apps into Core |

### Five First Principles

1. **Purpose over Tools** — Never bend your goals to fit one model, agent harness, or vendor ecosystem.
2. **Data over Software** — Protect irreproducible knowledge, archives, and verified backups—not re-downloadable binaries.
3. **Native over Reinvention** — Let mature open-source tools do what they do best and keep their native upgrade paths intact.
4. **Value over Scale** — Fewer moving parts and lower lifecycle maintenance beat sprawling codebases and server counts.
5. **Evolution over Lock-in** — Swap AI models, agent clients, workstations, servers, or intelligence providers independently.

---

## Visual Overview

<p align="center">
  <img src="docs/assets/preview-console.png" alt="Super Agent Portable Server Console with ANECA Engineering Continuity" width="960" />
  <br />
  <sub><b>Portable Server Console (<code>modules/server-infrastructure/console</code>)</b> — Zero frontend build dependencies; live ANECA handoff continuity, runtime health, and host telemetry.</sub>
</p>

<table>
  <tr>
    <td width="50%">
      <img src="docs/assets/preview-community.png" alt="Super Agent Core Unified Portal" />
      <br />
      <sub><b>Unified Core Portal</b> — Minimalist light <code>studio</code> design system; boots cleanly in Core-only mode with zero AI API keys.</sub>
    </td>
    <td width="50%">
      <img src="docs/assets/preview-directory.png" alt="Super Agent Modular Directory & Field Packs" />
      <br />
      <sub><b>Declarative Field Packs &amp; Module Directory</b> — Compose domain intelligence and native tools without modifying Core.</sub>
    </td>
  </tr>
</table>

```mermaid
flowchart TB
    H["Human Owner<br/>Any Device · Any AI Client (Claude / Codex / Gemini / Local)"]

    subgraph SA["Super Agent (Public Framework — MIT)"]
        direction LR
        ANECA["ANECA Continuity<br/>AGENTS.md · Handoff State · Living Constraints"]
        CORE["Unified Core Portal<br/>Express 5 + SQLite · React 19 + Vite 7"]
        INFRA["Portable Infrastructure<br/>Zero-Dep Console · MCP Operator · Runtime Registry"]
    end

    subgraph EXT["Native Community-Maintained Modules (Zero Forking)"]
        direction LR
        DSH["Plugin Agent Runtime<br/>DeepSeek Harness (DSH)"]
        HOT["Domain Intelligence<br/>AIHOT · RSS / Atom"]
        APPS["Native Domain Tools<br/>Docker · Nginx · Scientific &amp; Media Apps"]
    end

    subgraph PRIV["Deployer Private Overlay (Never Published)"]
        PR["Host Relay Topology · Curated Sources · Prompts · Secrets · Private Rules"]
    end

    H --> SA
    SA <--> EXT
    PRIV -.->|"Runtime / Build Overlay"| SA
```

---

## 60-Second Quick Start

Every module can be evaluated independently—no API keys, cloud accounts, or external databases required.

### 1. Boot the Core Portal with Docker Compose

```sh
cp .env.example .env
docker compose -f compose.example.yaml up --build
# Open http://localhost:8080  (Core-only mode, SQLite + Nginx reverse proxy)
```

### 2. Preview the Portable Server Console (Zero Dependencies)

```sh
cd modules/server-infrastructure/console
npm start
# Open http://127.0.0.1:4179  (Live ANECA continuity panel + EN/中文 toggle)
```

### 3. Try Agent-Neutral Engineering Continuity (`ANECA`)

```sh
DEMO=$(mktemp -d)
mkdir -p "$DEMO/root/config" "$DEMO/state"
cp AGENTS.md "$DEMO/root/AGENTS.md"
printf '{"projects":[{"id":"demo-app"}]}\n' > "$DEMO/root/config/project-registry.json"

PYTHONPATH=modules/engineering-continuity \
  python3 -m aneca.cli --root "$DEMO/root" --state "$DEMO/state" status
PYTHONPATH=modules/engineering-continuity \
  python3 -m aneca.cli --root "$DEMO/root" --state "$DEMO/state" context

rm -rf "$DEMO"
```

> Handoff mutations (`start` / `pause` / `finish`) require a privileged wrapper or `sudo` by design so unprivileged agents cannot silently forge shared continuity state. See the full [ANECA 60-Second Runnable Demo](modules/engineering-continuity/README.md#60-second-runnable-demo).

### 4. Audit Living Constraints & Public Boundary Hygiene

```sh
PYTHONPATH=modules/engineering-continuity python3 -m aneca.living_constraints --root . --strict
python3 ops/audit-public-boundary.py
```

---

## Repository Map

| Path | Role | Standalone? |
| --- | --- | --- |
| `modules/engineering-continuity/` | **ANECA** handoff state machine, CLI & Living Constraints auditor (Python 3.11+ stdlib) | Yes |
| `modules/server-infrastructure/` | Portable runtime registry, collectors, zero-dep Console & standalone **MCP Operator** | Yes |
| `server/` & `web/` | Unified Core portal (Express 5 + SQLite, React 19 + Vite 7, `studio` light tokens) | Yes |
| `shared/` | Identity contract, Field Pack registry + fictional `example` pack, shared `hot-tracker-kit` | Library |
| `ops/` | Portable Compose/systemd/Nginx templates, backup/verify scripts & boundary auditor | Templates |
| `docs/` | Architecture, Multi-Entry Continuity Cookbook, Living Constraints, Field Packs & ADR-0015 | Docs |

---

## Documentation

- [**Multi-Entry AI Agent Continuity Cookbook**](docs/MULTI-ENTRY-CONTINUITY.md) — Step-by-step Tier 1 (Local) / Tier 2 (Web ChatGPT & Gemini via MCP) / Tier 3 (Self-Hosted Relay Server) guide
- [Architecture Guide](docs/ARCHITECTURE.md) ([简体中文](docs/ARCHITECTURE.zh-CN.md)) — Six-layer contract, N-device collaboration, `ANECA` vs. Interoperable Context
- [Governed Self-Evolution & Living Constraints](docs/EVOLUTION-AND-LIVING-CONSTRAINTS.md) — Three-tier constraints & `Observe → Propose → Ratify → Verify` loop
- [Field Pack & Native Provider Contract](docs/FIELD-PACK-CONTRACT.md) — Composing external engines (`AIHOT`, RSS/Atom, native apps) without forking Core
- [Self-Hosting & Operations Guide](docs/SELF-HOSTING.md) — Docker Compose, Nginx, SQLite online backup/restore & fail-closed security boundaries
- [ADR-0015: Purpose-Driven Decoupled Architecture](docs/decisions/ADR-0015-purpose-driven-decoupled-architecture-and-public-boundary.md) — Public framework vs. private deployer instance boundary
- [Design System (`studio`)](DESIGN.md) · [Release Policy](docs/RELEASE-POLICY.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [Third-Party Notices](THIRD-PARTY-NOTICES.md)

---

## Preview Scope & License

**Status (`Active Development`)**: Core portal builds, automated module test suites, isolated Docker Compose Nginx + SQLite online backup/restore drills, Living Constraints auditing, and public-boundary hygiene checks are continuously verified on `main`.

Released under the [MIT License](LICENSE). Optional external upstream software (`DeepSeek Harness`, `AIHOT`, etc.) retains its respective licenses (see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)).

---

<p align="center">
  Part of the <a href="https://github.com/Moroiser"><strong>Morois</strong></a> open-source ecosystem · <em>Everything modular. Continuity without lock-in.</em>
</p>
