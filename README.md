<p align="center">
  <img src="docs/assets/hero-banner.svg" alt="Super Agent — Everything Modular. Agent-Neutral Continuity." width="100%" />
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-111827.svg?style=for-the-badge" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/Status-Active_Development-2563EB.svg?style=for-the-badge" alt="Status: Active Development" />
  <a href="docs/MULTI-ENTRY-CONTINUITY.md"><img src="https://img.shields.io/badge/Continuity-ANECA_%2B_AGENTS.md_%2B_MCP-0F766E.svg?style=for-the-badge" alt="ANECA + AGENTS.md + MCP" /></a>
  <a href="docs/SELF-HOSTING.md"><img src="https://img.shields.io/badge/Runtime-Node_22%2B_%7C_Python_3.11%2B-0284C7.svg?style=for-the-badge" alt="Node 22+ | Python 3.11+" /></a>
  <a href="docs/FIELD-PACK-CONTRACT.md"><img src="https://img.shields.io/badge/Architecture-Modular_%26_Native--First-059669.svg?style=for-the-badge" alt="Modular & Native-First" /></a>
</p>

<p align="center">
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <a href="#why-this-project-exists">Why This Exists</a> ·
  <a href="#architecture--multi-entry-continuity">Architecture</a> ·
  <a href="#3-tier-continuity-cookbook">Continuity Tiers</a> ·
  <a href="#modular-composition-matrix">Modular Matrix</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#documentation">Documentation</a>
</p>

---

**Super Agent** is a **purpose-driven, native-first, agent-neutral personal digital system framework**. It provides a sustainable architecture for the accelerating AI era across two core dimensions:

1. **Multi-Entry AI Engineering Continuity** — Preserve rules, task state, and verified handoffs seamlessly across Claude, Codex/GPT, Gemini, local coding agents, web/mobile chat apps, and multiple workstations.
2. **Modular Native-First Composition** — Compose battle-tested, community-maintained upstream modules (such as plugin-first agent runtimes like **[DeepSeek Harness (`dsh`)](https://github.com/deepseek-ai/deepseek-harness)** and intelligence engines like **[AIHOT](https://github.com/KKKKhazix/AIHOT)**) without maintaining fragile monolithic forks.

> **Core principle:** As general AI compresses technology cycles and extends automation from digital workflows into physical reality, durability comes from **strategically deferring model-absorbable complexity and compounding sovereign data, cross-agent continuity, human visual invariants, and live authoritative feed contracts** (see [Theoretical Charter](docs/THEORETICAL-FOUNDATIONS.md)). The faster external ecosystems and foundation models evolve, the more leverage this core gains—and the less custom code you have to maintain yourself.

---

## Why This Project Exists

Personal digital infrastructure tends to break in two ways: **switching AI tools wipes out live engineering context**, and **custom monolithic forks accumulate endless maintenance debt**.

Super Agent sits at the convergence of three verified industry trends:

- **Interoperable Context Standards (`2026-12-07`)** — **OpenAI, Microsoft, NVIDIA, and Notion** published a joint initiative on **Interoperable Context** to eliminate digital amnesia and vendor lock-in using **`AGENTS.md`**, **MCP**, and **Agent Skills / Plugins** (alongside the Linux Foundation's **Agentic AI Foundation / AAIF**). Super Agent ships a runnable, self-hostable implementation today via **`ANECA`**, **`AGENTS.md`**, **`Living Constraints`**, and **`MCP Operator`**.
- **Multi-Agent Engineering Practice** — Widely adopted developer workflows (such as **Kazike / `KKKKhazix/khazix-skills` (`agent-cast`)**) demonstrate dividing planning, coding, and review across specialized models instead of manual copy-pasting. Super Agent generalizes this into a **model-agnostic, cross-device protocol** that never locks any vendor to a fixed role.
- **Plugin-First Modularity (`DSH` & `AIHOT`)** — Echoing **[DeepSeek Harness (`deepseek-ai/deepseek-harness`, `dsh-superagent-prototype`)](https://github.com/deepseek-ai/deepseek-harness)**'s *"everything is a plugin"* (`#dsh-plugin`) philosophy and pairing cleanly with upstream intelligence engines like **[AIHOT](https://github.com/KKKKhazix/AIHOT)**, Super Agent keeps your custom surface tiny while inheriting upstream progress automatically.

| Dimension | Ad-Hoc Multi-Chat | Monolithic Personal Fork | **Super Agent** |
|---|:---:|:---:|:---:|
| Cross-agent & cross-device handoff | Manual copy-paste | Tied to one client | **Versioned `ANECA` + `AGENTS.md` + `MCP`** |
| Model & vendor flexibility | High friction to switch | Hard-wired SDKs | **Agent-neutral, zero lock-in** |
| Local AI agent runtime | Custom scripts | Fragile DIY loop | **Native **[DSH](https://github.com/deepseek-ai/deepseek-harness)** plugin integration** |
| Domain intelligence streams | Broken scrapers | Tightly coupled DB | **Declarative Field Packs (`AIHOT` / RSS)** |
| Long-term maintenance cost | High cognitive load | Constant upgrade tax | **Minimal core + native upstream upgrades** |

---

## Architecture & Multi-Entry Continuity

<p align="center">
  <img src="docs/assets/architecture-overview.svg" alt="Super Agent Multi-Entry Continuity and Modular Personal Workbench Architecture" width="100%" />
</p>

### Five First Principles

1. **Purpose over Tools** — Never bend your goals to fit one model, client, or commercial platform.
2. **Data over Software** — Protect irreproducible knowledge, archives, and verified backups rather than re-downloadable binaries.
3. **Native over Reinvention** — Let mature open-source tools do what they do best and preserve their native upgrade paths.
4. **Value over Scale** — Fewer moving parts and lower lifecycle tax beat sprawling custom codebases.
5. **Evolution over Lock-in** — Swap AI models, agent clients, laptops, relay servers, or intelligence engines independently.

---

## 3-Tier Continuity Cookbook

Adopt the level that fits your setup—from a single laptop to an N-device cloud relay (full walkthrough in [Multi-Entry Continuity Cookbook](docs/MULTI-ENTRY-CONTINUITY.md)):

| Tier | Entry Points Covered | How Context Flows | Key Advantage |
|---|---|---|---|
| **Tier 1 · Local Multi-Client** | Claude Code, Codex, Antigravity, Cursor, Gemini CLI on one machine | One canonical `AGENTS.md` + local `ANECA` state + shared `skills/` | Switch coding agents mid-task with zero amnesia or split-brain overwrites |
| **Tier 2 · Web & Mobile Bridge** | Web ChatGPT, Web Gemini, mobile apps + local repos | Thin 3-line bootstrap rule + authenticated `MCP Operator` (`server_context`) | Web/mobile AI inspects live truth on demand without pasting prompts |
| **Tier 3 · Self-Hosted Relay** | Multiple workstations + web/mobile AI + always-on cloud hub | Lightweight Linux VPS hosting `ANECA` + `MCP` + optional reverse SSH tunnels | Seamless cross-device, cross-model handoff from any entry point |

---

## Modular Composition Matrix

| Module Layer | Recommended Native Upstream | Integration Boundary |
|---|---|---|
| **Engineering Continuity** | Built-in **`ANECA`** + **`Living Constraints`** (Python 3.11+ stdlib) | Zero external dependencies; works standalone in any Git repo |
| **Plugin Agent Runtime** | **[DeepSeek Harness (`dsh`)](https://github.com/deepseek-ai/deepseek-harness)** (`#dsh-plugin`) | Native runtime & upstream upgrades; never forked into Core |
| **Domain Intelligence** | **[AIHOT](https://github.com/KKKKhazix/AIHOT)** (reference) or RSS/Atom / custom providers | Provider-capability-driven [Field Pack Contract](docs/FIELD-PACK-CONTRACT.md) — each domain can use a different upstream architecture and expose only its native capabilities (`apps`, `admin`, `flywheel`, etc.) |
| **Portable Host Ops** | Built-in **Server Console** + **MCP Operator** (`modules/server-infrastructure/`) | Zero-build console UI + fail-closed HTTPS MCP endpoint |
| **Companion Repositories** | Discoverable dynamically via the [`super-agent` topic](https://github.com/search?q=user%3AMoroiser+topic%3Asuper-agent&type=repositories) | Standalone public repositories connected via open contracts (never hand-maintained in prose) |
| **Personal & Domain Apps** | Native upstream tools (media galleries, scientific tools, note vaults) | Mounted via deployer private overlay; zero coupling to public Core |

---

## Quick Start

Every module can be evaluated independently—no API keys, cloud accounts, or external databases required.

```sh
# 1. Boot the Core portal in Core-only mode (SQLite + Nginx)
cp .env.example .env
docker compose -f compose.example.yaml up --build
# -> http://localhost:8080

# 2. Preview the zero-dependency Portable Server Console
cd modules/server-infrastructure/console && npm start
# -> http://127.0.0.1:4179

# 3. Audit Living Constraints & public boundary hygiene
PYTHONPATH=modules/engineering-continuity python3 -m aneca.living_constraints --root . --strict
python3 ops/audit-public-boundary.py
```

<details>
<summary><strong>Explore Repository Structure</strong></summary>

```text
super-agent/
├── AGENTS.md                              # Canonical agent contract & living constraints
├── README.md / README.zh-CN.md            # Unified bilingual documentation
├── modules/
│   ├── engineering-continuity/            # ANECA handoff state machine, CLI & freshness auditor
│   └── server-infrastructure/             # Portable runtime registry, zero-dep Console & MCP Operator
├── server/ & web/                         # Unified Core portal (Express 5 + SQLite, React 19 + Vite 7)
├── shared/                                # Identity contract, Field Pack registry & fictional example pack
├── ops/                                   # Compose/systemd/Nginx templates, backup drills & boundary auditor
└── docs/
    ├── THEORETICAL-FOUNDATIONS.md/.zh-CN.md # Normative Charter & Praxis foundations
    ├── PERSPECTIVES.md / .zh-CN.md          # Non-normative essays & long-term theses
    ├── GLOSSARY.md                          # Single naming authority, icon map & retired-term guard
    ├── MULTI-ENTRY-CONTINUITY.md            # 3-tier local / web-MCP / VPS relay cookbook
    ├── ARCHITECTURE.md / .zh-CN.md          # Six-layer architecture & N-device continuity
    ├── EVOLUTION-AND-LIVING-CONSTRAINTS.md  # Living constraints & 50/50 idea triage protocol
    ├── FIELD-PACK-CONTRACT.md               # Native-first module & feed integration contract
    ├── UI-DESIGN-SYSTEM.md                  # Living `studio` UI charter & anti-jitter invariants
    ├── GITHUB-CRAFT-PLAYBOOK.md             # Minimalist bilingual repository craft playbook
    ├── SELF-HOSTING.md                      # Deployment, online SQLite backup & security boundaries
    └── ARCHITECTURE-BOUNDARY.md             # Public framework vs. private overlay boundary
```

</details>

---

## Documentation

- [Theoretical Charter](docs/THEORETICAL-FOUNDATIONS.md) · [理论纲领 (简体中文)](docs/THEORETICAL-FOUNDATIONS.zh-CN.md) — **Charter & Praxis** governance, Three-Way Investment Triad (Strategic Deferral, Present-Utility Craft, Friction Window), Fractal Module Model, Accountable Principal & enduring invariants
- [Perspectives (Non-Normative)](docs/PERSPECTIVES.md) · [思想库 (简体中文)](docs/PERSPECTIVES.zh-CN.md) — Taste in art & game design, cognitive signaling crisis, verifiable track record × accountability, and social/employment theses (non-rule essay)
- [Canonical Glossary & Retired Terms](docs/GLOSSARY.md) — Single naming authority, `lucide-react` icon map, and automated retired-term guard
- [Multi-Entry AI Agent Continuity Cookbook](docs/MULTI-ENTRY-CONTINUITY.md) — Tier 1 (Local) / Tier 2 (Web ChatGPT & Gemini via MCP) / Tier 3 (Self-Hosted Relay)
- [Architecture Guide](docs/ARCHITECTURE.md) · [系统架构详解 (简体中文)](docs/ARCHITECTURE.zh-CN.md)
- [Governed Self-Evolution & Living Constraints](docs/EVOLUTION-AND-LIVING-CONSTRAINTS.md)
- [Field Pack & Native Provider Contract](docs/FIELD-PACK-CONTRACT.md)
- [Self-Hosting & Operations Guide](docs/SELF-HOSTING.md)
- [Decoupled Architecture & Public Boundary](docs/ARCHITECTURE-BOUNDARY.md)
- [UI Component Library & Interaction Charter (`studio`)](docs/UI-DESIGN-SYSTEM.md) — 6-step typography scale, universal dynamic numeric/text anti-jitter law, motionless header + independent scrolling, 3-tier modals + red danger gate, reversible soft-delete & provider-capability domain rows
- [GitHub Profile & README Craft Playbook](docs/GITHUB-CRAFT-PLAYBOOK.md) — viral minimalist README architecture, non-redundant bilingual structure, anti-jargon rule & enduring voice standards
- [Design System (`studio`)](DESIGN.md) · [Release Policy](docs/RELEASE-POLICY.md) · [Security](SECURITY.md) · [Third-Party Notices](THIRD-PARTY-NOTICES.md)

## Licensing & Compliance

- **Framework code & documentation**: **MIT License** (see [LICENSE](LICENSE)).
- **External upstream modules**: Optional modules (`DeepSeek Harness`, `AIHOT`, etc.) retain their respective licenses (see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)).

---

<p align="center">
  Built with rigor by <a href="https://github.com/Moroiser"><strong>Morois</strong></a> · <em>Everything modular. Continuity without lock-in.</em>
</p>
