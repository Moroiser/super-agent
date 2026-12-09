# Super Agent — Architecture Guide

- **Tier**: 1 (Core System Architecture)
- **Verified**: 2026-12-09
- **Review-After-Days**: 90

> **One reusable public framework, an independent private deployer instance, and an open external ecosystem.**

Super Agent is a **purpose-driven, native-first, agent-neutral** personal digital system framework. Its engineering north star is simple:

> **The faster external open-source software and AI models evolve, the more you benefit—and the less you have to maintain yourself.**

---

## 1. Five First Principles

1. **Purpose over Tools**: Never reshape human goals to fit one model, vendor, or agent harness.
2. **Data over Software**: Protect irreproducible knowledge, domain archives, and verified backups rather than re-downloadable binaries.
3. **Native over Reinvention**: Delegate solved domains to mature open-source tools and keep their official upgrade paths intact—zero upstream UI forks.
4. **Value over Scale**: Repo counts, code volume, and node counts are not achievements; lower lifecycle maintenance and durable personal leverage are.
5. **Evolution over Lock-in**: Devices, hosts, LLM providers, intelligence engines, and AI agents must remain independently replaceable.

---

## 2. Six-Layer Modular Contract

| Layer | Responsibility | Source of Truth | Security & Replaceability Boundary |
| --- | --- | --- | --- |
| **L0 · Product Identity** | Display brand decoupled from stable technical IDs | `shared/identity.js` | Rebranding never triggers database or route migrations |
| **L1 · Field Packs** | Domain registries, grouped directories, optional intelligence slots | `shared/fields/registry.js` | Blank `Core-only` default; public repo ships only the fictional `example` pack |
| **L2 · Intelligence & Provenance** | Provenance-first feed standard & shared dashboard UI kit | `shared/source-standard.js`, `shared/hot-tracker-kit/` | External engines (e.g., **AIHOT**, RSS/Atom) run and upgrade independently |
| **L3 · Core Portal & Adapters** | Community, auth/OIDC, application directory, adapter seam | `server/`, `web/`, `server/src/app-adapters.js` | Zero privileged host dependencies; fail-closed admin (`401`) |
| **L4 · Continuity & Infrastructure** | `ANECA` handoff state machine, Living Constraints auditor, runtime registry, collectors, Thin Console, standalone MCP Operator | `modules/engineering-continuity/`, `modules/server-infrastructure/`, `ops/` | Independently installable and separately authorized from the web Core |
| **L5 · Unified Design System** | Minimalist light `studio` token system for first-party shells | `DESIGN.md`, `web/src/theme*.css` | First-party visual coherence without injecting CSS into third-party UIs |

---

## 3. Multi-Entry, N-Device Decoupled Collaboration

Super Agent makes **no assumptions about hardware topology, workstation count, operating system, or AI client**. Any number of human entrypoints and AI agents collaborate over one shared, auditable source of truth:

```mermaid
flowchart LR
    subgraph ENTRY["Arbitrary N Entrypoints (Replaceable)"]
        D1["Workstations & Laptops<br/>CLI · IDE · SSH"]
        D2["Web & Mobile Browsers<br/>Portal · Thin Console"]
        D3["Any AI Agent / Model<br/>Claude · Codex · Gemini · MCP"]
    end

    subgraph CORE["Shared Engineering & Runtime Plane"]
        A["ANECA Continuity Store<br/>Locked JSON Handoffs · Revision CAS · Git Worktrees"]
        M["Standalone MCP Operator<br/>Scoped, Audited Host Read/Control Seam"]
        P["Core Portal & Native App Links<br/>SQLite · Auth/OIDC · Field Packs"]
    end

    D1 <--> A
    D2 <--> P
    D3 <--> A
    D3 <--> M
```

- **Device & Role Decoupling**: Replacing a laptop, adding a mobile entrypoint, or migrating to another cloud/bare-metal host never breaks ongoing work or locks up data.
- **Separate Privilege Planes**: The public-facing web Core (`L3`) never holds host `root`/`sudo` privileges. Host inspection and controlled operations live in the separately authenticated Infrastructure & MCP Operator plane (`L4`).

---

## 4. Engineering Continuity (`ANECA`) vs. Interoperable Context

In late 2026, industry efforts including the **Interoperable Context** working group (`AGENTS.md`, `MCP`, `Agent Skills`, `Agent Plugins`) pushed *static* cross-agent portability forward, while *File-over-App* advocates highlighted that durable sovereignty requires local, open files rather than cloud-only silos.

Super Agent adopts open static formats (`AGENTS.md` + `MCP`) on **local Git, Markdown, and SQLite**, and supplies the two layers missing from static specs:

1. **Dynamic Execution Continuity (`ANECA`)**:
   - Deterministic handoff lifecycle: `active ◀──▶ paused ──▶ done` with immutable append-only event history.
   - Cross-platform exclusive write locks (POSIX `fcntl` + Windows `msvcrt`) and optimistic concurrency (`revision` compare-and-swap).
   - Single-writer Git worktree ownership verification to prevent silent cross-agent overwrite collisions.
2. **Governed Self-Evolution (`Living Constraints`)**:
   - Constraints carry `Tier`, `Verified: YYYY-MM-DD`, `Review-After-Days`, and explicit ADR `## Review Triggers`.
   - Automated auditing (`python3 -m aneca.living_constraints --strict`) flags stale rules so AI agents surface evidence-backed **Evolution Proposals** for human co-decision instead of obeying outdated dogma or drifting silently (see [`EVOLUTION-AND-LIVING-CONSTRAINTS.md`](EVOLUTION-AND-LIVING-CONSTRAINTS.md)).

---

## 5. Native Ecosystem & Intelligence Providers

Super Agent separates **generic orchestration contracts** from **domain-specific engines**:

- **Intelligence Engines**: A Field Pack can optionally bind an external native intelligence service—such as an independently deployed **AIHOT** instance or a standard RSS/Atom aggregator—via an explicit HTTPS origin environment variable (`SUPER_AGENT_HOT_<ID>_PUBLIC_ORIGIN`). When unconfigured, the slot hides cleanly.
- **Shared Tracker UI & Taxonomy Kit (`shared/hot-tracker-kit/`)**: Provides reusable archival/faceted taxonomy principles and dashboard primitives so domain dashboards stay coherent without locking into any single private vertical.
- **Optional Native Applications**: Third-party open-source tools keep their own repositories, containers/services, licenses, and upgrade paths. Optional server-side route bridges attach strictly through `server/src/app-adapters.js` so Core `server/src/app.js` stays completely clean.

---

## 6. Standalone Module Matrix

| Module | Dependencies | Independent Run / Test Command |
| --- | --- | --- |
| `modules/engineering-continuity/` | Python 3.11+ stdlib only | `PYTHONPATH=modules/engineering-continuity python3 -m unittest discover -s modules/engineering-continuity/tests -v` |
| `modules/server-infrastructure/console/` | Node 22+ stdlib only | `cd modules/server-infrastructure/console && npm start` (`npm test`) |
| `modules/server-infrastructure/operator/` | Node 22+ (`@modelcontextprotocol/sdk`, `zod`) | `cd modules/server-infrastructure/operator && npm test` |
| `modules/server-infrastructure/` (registry & status) | Python 3.11+ stdlib only | `PYTHONPATH=modules/server-infrastructure python3 -m unittest discover -s modules/server-infrastructure/tests -v` |
| `server/` + `web/` (Core Portal) | Node 22+, SQLite, Vite 7 | `docker compose -f compose.example.yaml up --build` |

---

## 7. Public Framework vs. Private Deployer Overlay

**Converged generic source, independent instances; shared capabilities, private assets.**

| Dimension | Public Framework (`Super Agent`) | Private Deployer Instance |
| --- | --- | --- |
| **Contents** | Core portal, `ANECA`, Living Constraints, Portable Infrastructure, `studio` tokens, Field Pack contract + fictional `example` pack | Real domain Field Packs, curated source catalogs, prompts, databases, secrets, host topology, personal tools |
| **Distribution** | Open-source (MIT), zero secrets, zero private anchors | Private Git repo + runtime `/etc/` & persistent volumes |
| **Evolution** | Reusable capabilities updated cleanly upstream | Layered via build/runtime env & private overlays without forking Core |

---

## Review Triggers

Revisit this architecture guide whenever:
1. Dynamic runtime Field Pack discovery supersedes build-time registry imports;
2. `Interoperable Context` or `MCP` standardizes native cross-agent handoff state machines that can supersede or bridge `ANECA`;
3. Core storage or deployment primitives migrate beyond SQLite + single-node Compose/systemd defaults.
