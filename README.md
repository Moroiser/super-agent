<div align="center">

# Super Agent

**A purpose-driven, native-first, agent-neutral personal digital system framework.**

*Keep your engineering continuity, personal data, and modular web infrastructure sovereign—while letting AI models, agent clients, devices, and upstream open-source tools evolve freely.*

[![License: MIT](https://img.shields.io/badge/License-MIT-111827.svg)](LICENSE)
[![Release](https://img.shields.io/badge/Release-v0.1.0--preview-2563EB.svg)](CHANGELOG.md)
[![Runtime](https://img.shields.io/badge/Node-22%2B%20%7C%20Python-3.11%2B-0F766E.svg)](docs/SELF-HOSTING.md)
[![Continuity](https://img.shields.io/badge/Continuity-ANECA%20%2B%20AGENTS.md%20%2B%20MCP-4F46E5.svg)](modules/engineering-continuity/README.md)

**English** · [简体中文](README.zh-CN.md) · [Architecture](docs/ARCHITECTURE.md) · [Living Constraints](docs/EVOLUTION-AND-LIVING-CONSTRAINTS.md) · [Self-Hosting](docs/SELF-HOSTING.md)

</div>

---

> **The faster external open-source software and AI models evolve, the more you benefit—and the less you have to maintain yourself.**

Modern personal infrastructure breaks in two places: **tools fragment into unmaintainable forks**, and **engineering work evaporates every time you switch AI agents, models, laptops, or servers**.

**Super Agent** is not another monolithic agent runtime or SaaS control panel. It is a **composable architectural framework** with three tightly scoped pillars:

1. **Agent-Neutral Engineering Continuity (`ANECA`)** — A zero-dependency, file-backed handoff state machine (`active ◀──▶ paused ──▶ done`) with cross-platform file locking, optimistic concurrency (`revision`), and single-writer Git worktree verification. Pick up any task seamlessly across Claude, Codex, Gemini, MCP clients, or any device.
2. **Living Constraints & Governed Self-Optimization** — Rules neither ossify into stale dogma nor drift silently. Three-tier constraints (`Tier 0` invariants → `Tier 1` ADRs → `Tier 2` living heuristics) plus a runnable freshness auditor prompt AI agents to propose evidence-backed architectural updates for human ratification.
3. **Native-First Modular Core & Portable Infrastructure** — A minimalist light (`studio`) portal (`React 19 + Vite 7 + Express 5 + SQLite`), declarative **Field Packs** for pluggable domains and external intelligence engines (such as independently deployed **AIHOT** or RSS/Atom services), a zero-dependency Server Console, and a standalone **MCP Operator**.

---

## Visual Overview

<p align="center">
  <img src="docs/assets/preview-console.png" alt="Super Agent Portable Server Console with ANECA Engineering Continuity" width="960" />
  <br />
  <sub><b>Portable Server Console (`modules/server-infrastructure/console`)</b> — Live ANECA continuity handoffs, service runtime status, and resource telemetry with zero third-party UI dependencies.</sub>
</p>

<table>
  <tr>
    <td width="50%">
      <img src="docs/assets/preview-community.png" alt="Super Agent Core Community Portal" />
      <br />
      <sub><b>Unified Core Portal</b> — Minimalist <code>studio</code> light design system; boots Core-only with zero API keys required.</sub>
    </td>
    <td width="50%">
      <img src="docs/assets/preview-directory.png" alt="Super Agent Native Application Directory" />
      <br />
      <sub><b>Field Pack & Native Directory</b> — Mount external open-source tools and intelligence engines without forking upstream UIs.</sub>
    </td>
  </tr>
</table>

---

## Why Super Agent?

In late 2026, open initiatives such as `AGENTS.md`, `MCP`, and the **Interoperable Context** working group accelerated *static* cross-agent portability. Real multi-device, multi-agent engineering still needs a **dynamic execution continuity layer** and **governed constraint evolution** anchored on local, sovereign files:

| Capability | Static Context Standards (`AGENTS.md`, `MCP`) | Monolithic Agent / Admin Platforms | **Super Agent** |
| --- | --- | --- | --- |
| **Static rules & tool protocol** | Portable specs | Vendor-coupled | Adopts open `AGENTS.md` + `MCP` natively |
| **Live multi-agent / N-device handoffs** | Out of scope | Tied to one cloud session | **ANECA**: locked JSON state machine + single-writer Git worktree checks |
| **Constraint evolution** | Static text files (rot over time) | Hidden prompt overrides | **Living Constraints**: Tiered invariants + `Verified` freshness auditor + human-ratified proposals |
| **Third-party open-source tools** | N/A | Forked or wrapped inside monolith | **Native-first**: zero forks, zero CSS injection, official upstream upgrades |
| **Private assets vs. framework code** | Manual separation | Mixed in one database | **Clean boundary**: public framework core vs. deployer-private Field Packs & overlays |

---

## Architecture at a Glance

```mermaid
flowchart TB
    H["Human Goals & Sovereign Data<br/>Local Git · Markdown · SQLite · Verified Backups"]

    subgraph SA["Super Agent Framework (Public · MIT)"]
        direction LR
        C["ANECA Continuity & Living Constraints<br/>Handoff Lease · Revision CAS · Freshness Auditor"]
        P["Core Portal & Studio Design System<br/>Community · Auth/OIDC · Field Pack Registry"]
        I["Portable Server Infrastructure<br/>Thin Console · Standalone MCP Operator · Status Collectors"]
    end

    subgraph EXT["External Open-Source Ecosystem (Unmodified Upstreams)"]
        direction LR
        AI["Any AI Agent / Model<br/>Claude · Codex · Gemini · MCP"]
        INT["Optional Intelligence Engines<br/>AIHOT · RSS/Atom · Feeds"]
        APPS["Optional Native Tools & Ops<br/>Docker · Nginx · Domain Apps"]
    end

    subgraph PRIV["Deployer Private Overlay (Never Published)"]
        PR["Custom Field Packs · Curated Sources · Prompts · Secrets · Host Topology"]
    end

    H --> SA
    SA <--> EXT
    PRIV -.->|"Runtime / Build Overlay"| SA
```

### Five First Principles

1. **Purpose over Tools** — Never bend your goals to fit one model, agent harness, or vendor ecosystem.
2. **Data over Software** — Protect irreproducible knowledge, archives, and verified backups—not re-downloadable binaries.
3. **Native over Reinvention** — Let mature open-source tools do what they do best and keep their native upgrade paths intact.
4. **Value over Scale** — Fewer moving parts and lower lifecycle maintenance beat sprawling codebases and server counts.
5. **Evolution over Lock-in** — Swap AI models, agent clients, workstations, servers, or intelligence providers independently.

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

### 4. Audit Living Constraints & Boundary Hygiene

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
| `docs/` | Architecture, Living Constraints, Field Pack Contract, Self-Hosting & ADR-0015 | Docs |

---

## Documentation

- [Architecture Guide](docs/ARCHITECTURE.md) ([简体中文](docs/ARCHITECTURE.zh-CN.md)) — Six-layer contract, N-device collaboration, `ANECA` vs. Interoperable Context
- [Governed Self-Evolution & Living Constraints](docs/EVOLUTION-AND-LIVING-CONSTRAINTS.md) — Three-tier constraints & `Observe → Propose → Ratify → Verify` loop
- [Field Pack & Native Provider Contract](docs/FIELD-PACK-CONTRACT.md) — Extending domains & wiring external engines (`AIHOT`, RSS/Atom) without forking Core
- [Self-Hosting & Operations Guide](docs/SELF-HOSTING.md) — Docker Compose, Nginx, SQLite online backup/restore & fail-closed security boundaries
- [ADR-0015: Purpose-Driven Decoupled Architecture](docs/decisions/ADR-0015-purpose-driven-decoupled-architecture-and-public-boundary.md) — Public framework vs. private deployer instance boundary
- [Design System (`studio`)](DESIGN.md) · [Release Policy](docs/RELEASE-POLICY.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [Third-Party Notices](THIRD-PARTY-NOTICES.md)

---

## Preview Scope & License

**Status (`v0.1.0-preview`)**: Core portal builds, automated module test suites, isolated Docker Compose Nginx + SQLite online backup/restore drills, Living Constraints auditing, and zero-vulnerability lockfile checks are verified. End-to-end fresh bare-metal `systemd` + automated TLS issuance is not yet claimed as stable.

Released under the [MIT License](LICENSE). Optional external upstream software retains its respective licenses (see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)).
