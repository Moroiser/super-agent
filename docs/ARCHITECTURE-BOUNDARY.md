# Purpose-Driven Decoupled Architecture & Public Framework Boundary

- **Status**: Accepted
- **Layer**: L1 (Foundational Architecture Decision)
- **Verified**: 2026-12-26
- **Review-After-Days**: 90

## 1. Context & Problem

Personal digital infrastructure typically degenerates along two axes:

1. **Tight Coupling to Transient Tools**: Business workflows, data, and UIs get entangled with a single AI agent runtime, cloud vendor, host panel, or forked third-party web app—turning every upstream upgrade into a painful migration.
2. **Framework vs. Private Asset Entanglement**: Reusable engineering architecture gets mixed directly with personal domain catalogs, private credentials, host hardware specifics, and bespoke business policies—making it impossible to open-source the framework cleanly or migrate instances safely.

## 2. Five First Principles

Every structural choice in Super Agent is governed by five non-negotiable principles:

1. **Purpose over Tools**: Never alter human goals to fit one software stack or agent client.
2. **Data over Software**: Protect irreproducible knowledge, curated archives, and verified backups—not re-downloadable binaries.
3. **Native over Reinvention**: Delegate solved capabilities to mature external open-source software and preserve official upgrade paths without UI forks or CSS injection.
4. **Value over Scale**: Judge architecture by lower lifecycle maintenance and higher personal leverage—not by repository count, code volume, or host count.
5. **Evolution over Lock-in**: Workstations, servers, AI models, agent clients, intelligence engines, and domain tools must all remain independently replaceable.

## 3. Core Architectural Decisions

### 3.1 Converged Generic Source, Independent Instances

- **One Public Framework (`Super Agent`)**: Owns reusable Core portal (`server/` + `web/`), `ANECA` engineering continuity (`modules/engineering-continuity/`), Living Constraints auditing, Portable Server Infrastructure (`modules/server-infrastructure/`), `studio` design tokens (`DESIGN.md`), Field Pack extension contracts (`shared/fields/`), and one minimal fictional `example` Field Pack.
- **Independent Private Deployer Instances**: Each deployer keeps real domain Field Packs, curated source lists, prompts, historical databases, host topologies, secrets, and personal tools in their own private repository and runtime environment (`/etc/`, persistent data volumes).
- **Zero Fork Requirement**: Deployers layer private assets via environment configuration (`SUPER_AGENT_FIELDS`, `SUPER_AGENT_CATALOG_PROJECTS`, `SUPER_AGENT_HOT_<ID>_PUBLIC_ORIGIN`), private Field Pack overlays, and the `server/src/app-adapters.js` seam rather than modifying Core internals.

### 3.2 Native Ecosystem & Zero Upstream Forks

- External intelligence engines (such as independently deployed **AIHOT** instances or standard RSS/Atom services) and domain applications retain their own upstream repositories, licenses, containers/services, and UIs.
- Super Agent integrates them through clean links, declarative registries, and optional thin adapters—never bundling third-party source code or injecting CSS overrides into upstream interfaces.

### 3.3 Core vs. Host Privilege Separation

- The public-facing web Core (`server/` + `web/`) runs unprivileged and fails closed (`401`) on unauthenticated administrative routes.
- Host inspection, release orchestration, backup verification, and controlled maintenance belong in the separately authenticated Portable Server Infrastructure & standalone MCP Operator plane (`modules/server-infrastructure/`).

### 3.4 Lifecycle Cost Evaluation

Before building or modifying any component, compare four options across full lifecycle cost (development, operations, upstream upgrades, backup/recovery, and AI context/token overhead):
1. Do nothing (no new code);
2. Adopt a mature native open-source tool unmodified;
3. Add a minimal thin adapter behind an existing seam;
4. Build and own first-party code only when no native alternative satisfies the human goal.

## 4. Consequences

- **Positive**: Public open-source releases stay small, auditable, zero-secret, and universally applicable to any deployer; private deployments absorb upstream improvements effortlessly.
- **Trade-off**: Maintaining a strict framework/instance seam requires discipline (enforced automatically by contract tests, boundary audits, and Living Constraints freshness checks).

---

## Review Triggers

Revisit this architecture contract whenever:
1. Dynamic runtime plugin/Field Pack loading replaces build-time registry composition;
2. Multi-tenant hosted deployment becomes a primary goal (today Super Agent optimizes for sovereign personal/small-team self-hosting);
3. Cross-agent standards (`AGENTS.md`, `MCP`, `Interoperable Context`) supersede `ANECA`'s local handoff model.
