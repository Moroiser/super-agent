# Governed Self-Evolution & Living Constraints

- **Tier**: 1 (Architectural Governance Protocol)
- **Verified**: 2026-12-24
- **Review-After-Days**: 90

Most AI-agent instruction files fail in one of two opposite ways:

1. **Ossification (Dogma)**: Constraints written for last quarter's models, runtimes, or protocols remain frozen forever, forcing agents and humans into brittle workarounds.
2. **Uncontrolled Drift (Chaos)**: Agents silently weaken security boundaries, invent parallel abstractions, or rewrite architecture without evidence, user consent, or rollback safety.

Super Agent resolves both failure modes with a bidirectional **Charter & Praxis** model (see [`THEORETICAL-FOUNDATIONS.md`](THEORETICAL-FOUNDATIONS.md) / [`简体中文`](THEORETICAL-FOUNDATIONS.zh-CN.md)): **Charter guides Praxis** (`L0/L1/L2 → L3`), and **Praxis empirically revises Charter** (`L3 → L1/L2`) through a **Tiered Living Constraints** and **Closed-Loop Self-Optimization Protocol**.

---

## 1. Three-Tier Constraint Hierarchy

| Tier | Scope | Mutability Policy | Examples |
| --- | --- | --- | --- |
| **Tier 0 · Hard Invariants** | Security, sovereignty, non-destructive safety | **Never auto-relaxed.** Requires explicit human approval + security review. | Data sovereignty, fail-closed unauthenticated admin (`401`), Core vs. Host privilege separation, zero secrets in Git, verified backup before destructive cleanup |
| **Tier 1 · Theoretical Charter & Architecture Contracts** | Theoretical foundations, module contracts, provider choices, design tokens | **Review-triggered.** Updated through evidence-backed charter/spec revision + regression verification. | `docs/THEORETICAL-FOUNDATIONS*.md`, `docs/ARCHITECTURE-BOUNDARY.md`, `docs/RELEASE-POLICY.md`, Field Pack schema, single `studio` design token source |
| **Tier 2 · Living Heuristics & Workflows** | Operational practices, tooling recipes, model policies | **Continuously evolvable.** Stamped with `Verified: YYYY-MM-DD` and `Review-After-Days: N`; audited automatically. | Build pipelines, Node/Python baselines, MCP tool ergonomics, upstream adapter versions, test strategies |

---

## 2. The Closed-Loop Self-Optimization Cycle

```mermaid
flowchart LR
    O["1. Observe<br/>Upstream shifts · friction · audit alerts"] --> P["2. Propose<br/>Evidence-backed Evolution Proposal"]
    P --> R["3. Ratify<br/>Human + Agent co-decision"]
    R --> V["4. Verify & Close<br/>Update code + constraint + test + handoff"]
    V -.->|"New baseline + Verified date"| O
```

### Mandatory Duty of Every AI Agent

When an AI agent working on a Super Agent repository discovers **verified new upstream knowledge** (e.g., an evolving protocol like `MCP` / `Interoperable Context`, a superior native open-source tool, or a new runtime capability) **or repeated execution friction** caused by an existing constraint:

1. **Never silently bypass or rewrite the constraint** during an unrelated task.
2. **Never blindly treat stale Tier 1 / Tier 2 rules as eternal law** when primary evidence shows a simpler, safer, or lower-maintenance path.
3. **Surface a concise Evolution Proposal** to the human owner containing:
   - **Current Constraint & Origin**: exact file/section and `Verified` date.
   - **Primary Evidence**: what changed (primary upstream spec/release, benchmark, or observed failure—not hype).
   - **Lifecycle Comparison**: keep vs. adopt native vs. minimal adaptation vs. retire (cost across dev, ops, upgrades, recovery, and token budget).
   - **Migration & Rollback Plan**: exact tests and rollback path if ratified.
4. **Close the Loop Together**: Once the human ratifies the change, update **code, constraints (`AGENTS.md` / ADR), automated tests, and the ANECA handoff record** in the same verified cycle.

---

## 3. Automated Freshness Auditing (Runnable Code)

Living constraints are enforced by code rather than good intentions. Run the zero-dependency auditor included in `modules/engineering-continuity/`:

```sh
PYTHONPATH=modules/engineering-continuity \
  python3 -m aneca.living_constraints --root .
```

It inspects `AGENTS.md`, this protocol, `docs/THEORETICAL-FOUNDATIONS.md` (and `.zh-CN.md`), `docs/ARCHITECTURE-BOUNDARY.md`, `docs/RELEASE-POLICY.md`, and any optional `docs/decisions/ADR-*.md` for:
- Presence of Tier 0 invariants and Agent Evolution Proposal duty;
- Freshness of `Verified: YYYY-MM-DD` stamps against `Review-After-Days`;
- Presence of explicit `## Review Triggers` in every Charter, Policy, and Architecture Boundary document.

Pass `--strict` in CI or release preparation to flag stale constraints before they silently rot.

---

## Review Triggers

Revisit this protocol whenever:
1. A standardized machine-readable format for cross-agent constraints/policies reaches broad adoption under `AGENTS.md` or `Interoperable Context`;
2. Automated constraint auditing produces repeated false positives or fails to catch real architectural drift;
3. Multi-agent autonomous workflows introduce new execution roles requiring finer-grained ratification rules.
