# Super Agent — Architecture Guide

- **Tier**: 1 (Core System Architecture)
- **Verified**: 2026-12-10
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

## 3. Dual-Mode Isomorphic Topologies (Standalone <-> Multi-Device Hub)

Super Agent makes **no assumptions about hardware topology, workstation count, operating system, or AI client**. Instead of forcing every user to provision a cloud server on day one, the exact same **three-tier contract** (AI Entrypoints -> Rules & State -> Execution Host) runs identically in two isomorphic modes:

### 3.1 Mode A: Standalone Single-Host (Zero Server Required)

Every tier lives inside one personal workstation—ideal for getting started with multiple local AI clients (e.g., Codex, Antigravity, Claude Code, Cursor) before adding any always-on server:

```mermaid
flowchart TD
    subgraph HOST["Single Personal Workstation (Self-Contained Loop)"]
        subgraph T1["Tier 1 · AI Entrypoints (Sessions Isolated)"]
            C1["Desktop / CLI Agent A<br/>Thin Pointer -> Central Rules"]
            C2["Desktop / CLI Agent B<br/>Thin Pointer -> Central Rules"]
            C1 -.-|"Sessions isolated"| C2
        end

        subgraph T2["Tier 2 · Local Rules & State Layer"]
            R["Single-Source Hub Directory (Git)<br/>AGENTS.md · workflows/ · local skills/"]
            H["Local Continuity<br/>Git History · HANDOFF.md"]
        end

        subgraph T3["Tier 3 · Local Execution Layer"]
            FS["Local Project Repositories · Filesystem · Terminal"]
        end

        C1 -->|"Load rules / per-skill junction"| R
        C2 -->|"Load rules / per-skill junction"| R
        R --> H
        C1 -->|"Direct local R/W"| FS
        C2 -->|"Direct local R/W"| FS
    end
```

### 3.2 Mode B: Hub-and-Spoke Multi-Device (Always-On Hub + Arbitrary N Workstations)

When you add multiple workstations, mobile/web AI clients, or 24/7 services, **Tier 2 elevates onto an always-on Hub node** while Tier 1 and Tier 3 scale cleanly to arbitrary N entrypoints and N replaceable hosts:

```mermaid
flowchart TD
    subgraph T1["Tier 1 · Arbitrary N Multi-Channel Entrypoints"]
        W1["Web AI Agent (Direct MCP)<br/>Hub MCP + Optional Per-Host MCP"]
        W2["Web / Mobile AI Agent (Hub-Relayed)<br/>HTTPS MCP -> Hub"]
        IM["Chat / IM Assistant<br/>Scoped Workspace · Least Privilege"]
        OP["Operator Consoles<br/>Core Portal · Thin Console"]
    end

    subgraph T2["Tier 2 · Always-On Hub Node (Single Source of Truth)"]
        HUB["Shared Rules & Runtime Plane<br/>AGENTS.md · WORKFLOWS.md · ANECA Handoffs · Git<br/>Standalone MCP Operator · Core Portal · Native Services"]
    end

    subgraph T3["Tier 3 · Arbitrary N Replaceable Workstations"]
        N1["Workstation 1<br/>Local Agents (Thin Pointer) · Local Files"]
        N2["Workstation 2<br/>Local Agents (Thin Pointer) · Domain Assets"]
        NN["Workstation N<br/>Local Agents (Thin Pointer) · Backup / Lab"]
        N1 x-.-x|"No P2P mesh (relay via Hub)"| N2
        N2 x-.-x|"No P2P mesh (relay via Hub)"| NN
    end

    W1 -->|"Hub MCP"| HUB
    W1 -.->|"Optional direct host MCP"| N1
    W2 -->|"HTTPS MCP (relays to hosts)"| HUB
    IM -->|"Scoped owner channel"| HUB
    OP -->|"Authenticated HTTPS"| HUB

    N1 -->|"Outbound SSH + reverse tunnel"| HUB
    N2 -->|"Outbound SSH + reverse tunnel"| HUB
    NN -->|"Outbound SSH + reverse tunnel"| HUB
    HUB -->|"Loopback reverse SSH (separate key)"| N1
    HUB -->|"Loopback reverse SSH (separate key)"| N2
    HUB -->|"Loopback reverse SSH (separate key)"| NN
```

### 3.3 Abstract Entrypoint x Host Connection Matrix

| Entrypoint Class | Standalone Mode (1 Host) | Multi-Device Mode -> Hub Node | Multi-Device Mode -> Remote Workstation |
| --- | --- | --- | --- |
| **Desktop IDE / CLI AI** | Direct local R/W via thin pointer | Direct Remote SSH or local `ssh hub` | Local R/W on active host; Hub-relayed SSH to peer hosts |
| **Web / Mobile AI (MCP)** | Not required (optional local bridge) | Direct authenticated HTTPS / Tunnel MCP | Optional direct host MCP, or Hub MCP -> loopback reverse SSH |
| **Chat / IM Assistant** | Not applicable | Runs on Hub in least-privilege sandbox | Scoped read/query via Hub only (never bypasses host approval) |
| **Native Terminal (SSH)** | Direct local shell | Direct outbound SSH (`ssh hub`) | Local shell, or `ssh hub` -> loopback reverse SSH (`scp -3` for file relay) |
| **Web Portal / Thin Console** | Optional local preview | Authenticated HTTPS to Hub | Read-only host telemetry; never exposes workstations to public internet |

### 3.4 Zero-Rework Evolution Path (Standalone -> Multi-Device Hub)

1. **Start Standalone**: Keep all global rules, topic workflows, and local tool-skills in one local Git hub directory. Use **short text thin pointers** in each AI client's global rule file (immune to cross-drive limits and `git pull` hardlink breakage) and **per-skill subdirectory junctions/symlinks** so built-in client skills (such as `.system`) are never overwritten.
2. **Promote Tier 2 to a Hub**: Clone that exact Git repository onto an always-on server and enable `ANECA` (`modules/engineering-continuity/`) plus the standalone `MCP Operator` (`modules/server-infrastructure/operator/`).
3. **Flip Local Pointers to Hub-First**: Replace the local global rule entry with a 5-line Hub pointer (`ssh hub 'ops context'` or MCP `server_context`, falling back offline to the local clone). **Zero client reinstallation, zero workflow rewrites, and zero lock-in.**

- **Device & Role Decoupling**: Replacing a laptop, adding a mobile entrypoint, or migrating to another cloud/bare-metal host never breaks ongoing work or locks up data.
- **Separate Privilege Planes**: The public-facing web Core (`L3`) never holds host `root`/`sudo` privileges. Host inspection and controlled operations live in the separately authenticated Infrastructure & MCP Operator plane (`L4`).
- **No Peer-to-Peer Workstation Mesh**: Workstations never expose SSH ports publicly and never form fragile N x N meshes; each maintains an outbound reverse tunnel to the Hub with independent directional keys.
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
