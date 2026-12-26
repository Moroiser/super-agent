# Governed Self-Evolution, Idea Triage & Living Constraints

- **Layer**: L1 (Architectural Governance Protocol)
- **Verified**: 2026-12-26
- **Review-After-Days**: 90

Most AI-agent instruction files fail in one of two opposite ways:

1. **Ossification (Dogma)**: Constraints written for last quarter's models, runtimes, or protocols remain frozen forever, forcing agents and humans into brittle workarounds.
2. **Uncontrolled Drift (Chaos)**: Agents silently weaken security boundaries, invent parallel abstractions, or rewrite architecture without evidence, user consent, or rollback safety.

Super Agent resolves both failure modes with a bidirectional **Charter & Praxis** model (see [`THEORETICAL-FOUNDATIONS.md`](THEORETICAL-FOUNDATIONS.md) / [`简体中文`](THEORETICAL-FOUNDATIONS.zh-CN.md)): **Charter guides Praxis** (`L0/L1/L2 → L3`), and **Praxis empirically revises Charter** (`L3 → L1/L2`) through **Tiered Living Constraints**, a **50/50 Idea Intake & Triage Protocol**, and **Automated Freshness Auditing**.

---

## 1. Dual-Axis Governance Model (Constraint Rigidity × Visibility Plane)

Every rule, artifact, and operational record is positioned along **two orthogonal axes** so any multi-entry AI agent knows both **how strict it is** and **where it physically belongs**:

### Axis A · Constraint & Evolution Layers (`L0–L3 + Perspectives`)

| Layer | Scope | Mutability Policy | Examples |
| --- | --- | --- | --- |
| **L0 · Hard Invariants** | Security, sovereignty, zero public/private leak, honest verification | **Never auto-relaxed.** Requires explicit human approval + security review. | Data sovereignty, fail-closed unauthenticated admin (`401`), Core vs. Host privilege separation, zero secrets in Git, owner-private vault isolation |
| **L1 · Normative Charter** | Foundational engineering principles & architectural philosophy | **Review-triggered.** Revised from L3 evidence via `Observe → Propose → Ratify → Verify`. | `docs/THEORETICAL-FOUNDATIONS*.md`, `docs/EVOLUTION-AND-LIVING-CONSTRAINTS.md` |
| **L2 · Architecture Contracts** | Enforceable module boundaries, naming authority, design tokens & gates | **Test- and audit-enforced.** Updated with regression tests & boundary checks. | `docs/ARCHITECTURE-BOUNDARY.md`, `docs/RELEASE-POLICY.md`, `docs/GLOSSARY.md`, `DESIGN.md`, Field Pack schema |
| **L3 · Living Praxis** | Operational workflows, instance runbooks, rollback points, active handoffs | **Continuously evolvable.** Updated in place upon verification; audited for freshness. | Private deployer `WORKFLOWS.md` / `OPERATIONS.md`, project configs, ANECA handoffs, test strategies |
| **Non-Normative · Perspectives** | Long-term macro hypotheses & worldview triggers | **Never executed as rules by AI agents.** Guides human reflection and future review triggers. | `docs/PERSPECTIVES*.md` |

### Axis B · Visibility & Ownership Planes (Zero Cross-Contamination)

| Plane | Allowed Layers | What Lives Here | Strictly Forbidden |
| --- | --- | --- | --- |
| **Public Framework** (`Super Agent` repo) | L0 · L1 · L2 · Perspectives | Reusable architecture, generic contracts, boundary auditors, fictional `example` | Private host paths, real endpoints, operational rollback points, personal data |
| **Private Engineering** (Deployer ops & project repos) | L0 enforcement · L2 internal contracts · **L3 Living Praxis** | Real host/service baselines, deployment configs, concrete rollback points, workflows | Personal life records or sensitive private data |
| **Owner-Private Vault** (Outside Git, L0-protected) | L0-protected personal data plane | Long-term personal goals, preferences, relationships, private arrangements | Committing into any Git repository or leaking into public outputs |
| **Ephemeral Continuity** (ANECA handoff & client pointers) | Transient state (never sole source of truth) | Active/paused handoffs (`finish` on completion) & thin client bootstrap pointers | Permanent rules, chat transcripts, or diverging local rule copies |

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
2. **Never blindly treat stale L1 / L2 / L3 rules as eternal law** when primary evidence shows a simpler, safer, or lower-maintenance path.
3. **Surface a concise Evolution Proposal** to the human owner containing:
   - **Current Constraint & Origin**: exact file/section and `Verified` date.
   - **Primary Evidence**: what changed (primary upstream spec/release, benchmark, or observed failure—not hype).
   - **Lifecycle Comparison**: keep vs. adopt native vs. minimal adaptation vs. retire (cost across dev, ops, upgrades, recovery, and token budget).
   - **Migration & Rollback Plan**: exact tests and rollback path if ratified.
4. **Close the Loop Together**: Once the human ratifies the change, update **code, constraints (`AGENTS.md` / contract docs), automated tests, and the ANECA handoff record** in the same verified cycle.
5. **Proactive Post-Task Closure (No Prompting Required)**: Whenever any task produces durable configuration, verified baselines, or ratified decisions, proactively persist structured conclusions, paths, and verification evidence into the single authoritative plane above (never raw chat transcripts; **concrete rollback points belong strictly in the L3 Private Engineering plane, never in L0–L2 architecture or public repos**), and finish or update the active ANECA handoff.

---

## 3. Idea Intake & Triage Protocol (50/50 Adversarial Co-Thinking)

Human owners frequently generate valuable but fragmented insights across conversations. Without a structured intake gate, agents fall into two opposite traps: **sycophantically pasting unvetted thoughts directly into the normative Charter** (bloating L1 with non-executable prose), or **agreeing politely in chat and letting real architectural insights evaporate**.

Whenever the human contributes a raw intuition or hypothesis, the collaborating agent must exercise **independent 50/50 judgment** across four steps before editing any file:

1. **Truth & Scope Check (Adversarial, Not Sycophantic)**:
   - Evaluate whether the claim is **empirically supported**, **partially true and needing sharpening**, an **epochal falsifiable thesis**, or **wrong / over-generalized**.
   - Actively check counter-examples, primary sources, and edge cases; state plainly where you disagree or refine the idea.
2. **Exact Layer Routing (Six Destinations)**:

   | Destination | When an idea belongs here | Target Artifact |
   | --- | --- | --- |
   | **L0 · Hard Invariant** | Non-negotiable security, data sovereignty, or zero-leak floor | [`AGENTS.md`](../AGENTS.md) §1 (rare; explicit human security review) |
   | **L1 · Normative Charter** | Engineering/architecture principle that **maps directly to a concrete mechanism or build/defer decision** | [`docs/THEORETICAL-FOUNDATIONS.md`](THEORETICAL-FOUNDATIONS.md) (+ `.zh-CN.md`) |
   | **L2 · Contract / Glossary / Code** | Enforceable interface seam, canonical/retired term, schema, icon mapping, or automated gate | [`docs/GLOSSARY.md`](GLOSSARY.md), [`docs/ARCHITECTURE-BOUNDARY.md`](ARCHITECTURE-BOUNDARY.md), [`DESIGN.md`](../DESIGN.md), `ops/` & code |
   | **L3 · Living Praxis / Instance** | Operational workflow, SOP, tool tuning, or deployer-specific rule | Private instance `WORKFLOWS.md` / `OPERATIONS.md` / `ANECA` |
   | **Non-Normative Perspectives** | Macro social, economic, aesthetic, or career thesis that **does not yet dictate code**—useful for worldview, public essays, and long-term review triggers | [`docs/PERSPECTIVES.md`](PERSPECTIVES.md) (+ `.zh-CN.md`) |
   | **Reject / Park** | Contradicted by evidence, unfalsifiable, or premature hype | State clearly why rejected or what review trigger would reopen it |

3. **Refactoring Impact Check**: Ask whether the new insight sharpens, contradicts, or merges with an existing section. **Refactor or replace the existing section** rather than appending a parallel layer.
4. **Distillation & Verification**: Land the distilled change in the single right destination, refresh `Verified` / `Review Triggers`, and run tests + `ops/audit-public-boundary.py`.

---

## 4. Automated Freshness & Terminology Auditing (Runnable Code)

Living constraints and terminology boundaries are enforced by code rather than good intentions. Run the zero-dependency auditors shipped in this repository:

```sh
PYTHONPATH=modules/engineering-continuity \
  python3 -m aneca.living_constraints --root . --strict
python3 ops/audit-public-boundary.py
```

`aneca.living_constraints` inspects `AGENTS.md`, this protocol, `docs/THEORETICAL-FOUNDATIONS.md` (and `.zh-CN.md`), `docs/ARCHITECTURE-BOUNDARY.md`, `docs/RELEASE-POLICY.md`, `docs/GLOSSARY.md`, `docs/PERSPECTIVES.md` (and `.zh-CN.md`), and any optional `docs/decisions/ADR-*.md` for:
- Presence of `L0` Hard Invariants, Agent Evolution Proposal duty, explicit `Layer: L0–L3 / Non-Normative` headers, and 100% `AGENTS.md` documentation-map coverage (zero orphan docs);
- Freshness of `Verified: YYYY-MM-DD` stamps against `Review-After-Days`;
- Presence of explicit `## Review Triggers` in every `L1`, `L2`, and `Non-Normative` document.

`ops/audit-public-boundary.py` additionally parses `## Retired terms` from [`docs/GLOSSARY.md`](GLOSSARY.md) and fails closed on any retired-term drift, secret leak, broken link, or private-boundary denylist hit.

---

## Review Triggers

Revisit this protocol whenever:
1. A standardized machine-readable format for cross-agent constraints/policies reaches broad adoption under `AGENTS.md` or `Interoperable Context`;
2. Automated constraint or retired-term auditing produces repeated false positives or fails to catch real architectural drift;
3. Multi-agent autonomous workflows introduce new execution roles requiring finer-grained ratification rules.
