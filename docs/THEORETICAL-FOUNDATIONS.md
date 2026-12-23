# Theoretical Charter: Durable Personal Infrastructure & Living Praxis in an Accelerating AI Era

- **Tier**: 1 (Normative Theoretical Charter)
- **Verified**: 2026-12-24
- **Review-After-Days**: 90

> **English** · [简体中文](THEORETICAL-FOUNDATIONS.zh-CN.md)

Technology cycles are compressing faster than traditional engineering roadmaps can survive. Vertical stacks that once took small teams two years to hand-craft—from fragile multi-hop prompt pipelines to narrow control glue—are increasingly absorbed within months by each new generation of general foundation models.

**Super Agent** does not compete with foundation models, nor does it aim to grow into a sprawling private monolith. It establishes a bidirectional **Charter & Praxis** system to answer one durable engineering question: **as AI accelerates toward automating execution, what structural mechanisms should individuals and small teams build, protect, and compound so their work stays valuable after the next model release?**

---

## 0. Constitutional Structure: Charter, Praxis & Idea Triage

Rules frozen around last quarter's assumptions ossify into dogma; workflows unmoored from architectural principles decay into brittle patches. Super Agent organizes normative governance into four tiers—paired with a separate **Non-Normative Perspectives** library so social theses never dilute engineering contracts:

| Tier | Layer | Scope | Evolution & Verification |
|---|---|---|---|
| **L0 · Hard Invariants** | *Constitutional Floor* | Data sovereignty, fail-closed security, public/private zero-leak gate, honest verification ([`AGENTS.md`](../AGENTS.md) §1) | Never auto-relaxed; requires explicit human security review |
| **L1 · Normative Charter** | *Mechanisms & Build Discipline* | This document: Three-Way Investment Triad, Fractal Module Model, Scoped Context & Federated Handoff, Accountable Principal & Perceptual Invariants | Every principle here maps to a concrete mechanism or build/defer rule; stamped with `Verified` & `Review Triggers` |
| **L2 · Architecture Contracts** | *Enforceable Seams* | Public/private boundary ([`ARCHITECTURE-BOUNDARY.md`](ARCHITECTURE-BOUNDARY.md)), naming authority ([`GLOSSARY.md`](GLOSSARY.md)), Field Pack schema, visual system ([`DESIGN.md`](../DESIGN.md)) | Enforced by automated tests, retired-term checks, and boundary audits |
| **L3 · Living Praxis** | *Workflows & Benchmarks* | Operational workflows, cross-agent `ANECA` handoffs, and dated living metrics (e.g., *Turns-to-Quality*) | Runs daily; feeds empirical friction back via `Observe → Propose → Ratify → Verify` ([`EVOLUTION-AND-LIVING-CONSTRAINTS.md`](EVOLUTION-AND-LIVING-CONSTRAINTS.md)) |
| **Non-Normative** | *Perspectives Library* | Macro social, economic, aesthetic, and labor theses ([`PERSPECTIVES.md`](PERSPECTIVES.md)) | Informs human judgment and long-term review triggers; **never treated by agents as executable rules** |

To prevent fragmented insights from either evaporating in chat or bloating L1 unchecked, every new human hypothesis enters through the **Idea Intake & Triage Protocol** ([`EVOLUTION-AND-LIVING-CONSTRAINTS.md`](EVOLUTION-AND-LIVING-CONSTRAINTS.md) §3): independent 50/50 truth checking → exact layer routing (`L0`–`L3`, `PERSPECTIVES`, or reject/park) → refactoring existing sections rather than appending bloat.

> **Epistemic Humility (Epochal Scope)**: Items marked **Epochal Thesis** below are falsifiable working hypotheses for the current phase—not eternal laws. Whenever primary evidence or real workflow outcomes supersede an assumption, collaborating agents must propose a revision for human ratification.

---

## 1. Compressed Tech Cycles & The Three-Way Investment Triad

AI history repeatedly validates Rich Sutton's *The Bitter Lesson*: hand-engineered heuristics and heavy vertical glue are eventually overtaken by general methods that scale with compute and broad representations. Yet treating automation as an excuse to neglect present-day craft is an equally serious mistake.

Super Agent therefore governs engineering effort through a **Three-Way Investment Triad** rather than a binary build-or-wait rule:

1. **Strategic Deferral**: When a capability gap demands months of brittle glue code whose *only* purpose is masking a temporary model limitation, do not burn health and focus grinding through it. Clarify the intent, safeguard your data, and defer—within months, general models or native upstreams often absorb that glue outright.
2. **Present-Utility Craft & Persistent Non-Automated Niches**: Long-term automation does not render present human-in-the-loop craft worthless. Just as autonomous driving being the long-term trajectory does not invalidate investing in chassis feel, human-machine steering ergonomics, or non-autonomous vehicles that retain real demand, **investing cleanly in today's operator experience, reliability, and direct human control still compounds real value** across both the multi-year transition and persistent non-automated niches. Keep such craft modular so future automation plugs in cleanly without throwing away good ergonomics.
3. **The Friction Window**: Today's AI stack still carries tangible friction—cross-region routing, fragmented local runtimes, and non-unified personal context. **Opportunity lives inside friction**: building a clean, unified personal core *while this friction exists* yields asymmetric leverage before every layer commoditizes.
4. **"Turns-to-Quality" as a Living Metric (*Epochal Benchmark*)**: As of `2026-12`, producing a genuinely high-craft few-minute video through AI workflows still routinely requires **~50 turns** of iterative steering. Measuring *turns-to-quality* quantifies real workflow friction—yet it must be treated as a **decaying living benchmark** logged as a dated review trigger, never as permanent dogma.

| Dimension | Temporary Glue (Defer) | Present-Utility Craft (Build Modularly) | Structural Invariants (Invest & Compound) |
|---|---|---|---|
| **Examples** | Fragile prompt chains, patches masking last quarter's model weaknesses, brittle anti-bot scripts | Responsive human-in-the-loop ergonomics, clear operator controls, clean local UX, direct manual overrides | Sovereign personal/domain data, cross-agent continuity (`ANECA`), public/private boundary gates, human visual clarity standards |
| **Trajectory as Models Improve** | **Decays into maintenance tax** | **Delivers immediate utility today** and stays usable as manual/fallback craft | **Compounds in leverage**—stronger models multiply the value of the same core |
| **Engineering Stance** | Defer, adopt mature native upstreams, or isolate behind a thin driver | Build cleanly with loose coupling; never over-engineer brittle lock-in | Guard with explicit contracts, automated audits, and verified backups |

---

## 2. The Fractal Module Model (Universal I/O Architecture)

To reason cleanly across personal devices, wearable sensors, household vaults, and organizational workflows with one mental model, Super Agent adopts the **Fractal Module Model** as an architectural abstraction and boundary metaphor:

> Much like a water purifier (Inputs: electricity + tap water → Outputs: clean water + rejected wastewater), **an individual, a household, a team, a company, a nation, or even a planetary system can be modeled recursively as a nested Module**.

Every module is defined by four explicit architectural surfaces:

| Module Surface | Engineering Role | Personal / Wearable Mapping | Organization / Team Mapping |
|---|---|---|---|
| **Inputs** | Raw signals, events, and documents crossing the boundary | Location movement, audio/video sensors, voice, typing, live feeds | Client briefs, transactions, cross-team tickets, domain intelligence |
| **Sovereign State & Transform** | Owned internal storage and processing rules | Personal knowledge vault, private health/life records, agent rules | Departmental context graphs, approval workflows, business ledgers |
| **Verifiable Outputs** | Ratified deliverables and structured responses | Reviewed documents, signed decisions, public assets, distilled briefs | Releases, API responses, external commitments, formal handoffs |
| **Exhaust & Privacy Isolation** | Noise, sensitive material, and unauthorized data filtered out | Raw private recordings, personal/family PII, algorithmic noise | Trade secrets, unscoped internal context, unapproved drafts |

- **Where Super Agent Sits**: Super Agent is the minimal, sovereign **core** for an individual or small team—providing clean input seams, sovereign state ownership, verifiable output contracts, and strict privacy isolation.
- **Boundary Caution**: The Fractal Module Model is an **interface and isolation abstraction**, not mechanistic reductionism of human agency or social ethics. Ultimate accountability for module outputs always remains with the human principal, never "dirty inputs."

---

## 3. Ambient Capture, Scoped Context Enrichment & Federated Agent Handoff (*Epochal Thesis*)

From 24/7 wearable audio recorders and live meeting transcription to group-chat summarization, video digests, and AI-assisted input methods, hardware and software ecosystems are converging on **low-friction capture, structuring, and auditability of everyday human observation**.

1. **Wearables as the Physical-to-Digital Bridge**: Lightweight audio, visual, and location sensors turn everyday physical movement and speech into structured personal traces. Filtered through explicit consent and privacy isolation, those signals feed either a **Personal/Household Module** or an **Organization/Business Module**.
2. **Scoped Context Enrichment (Not Indiscriminate Exposure)**: Organizations are deploying departmental agents that continuously synthesize internal context, creating a high-density **Context-Enriched State**. Unconstrained all-to-all sharing produces permission blast radius and noise; durable systems require **role-scoped context projection + tamper-evident audit trails + explicit approval gates**.
3. **Federated Agent-to-Agent Handoff**: Routine cross-team and cross-company coordination is shifting toward **bounded Agent-to-Agent protocol rooms**—where agents exchange verified context, check interfaces, and draft proposals, escalating binding commitments to human principals. `ANECA` provides the continuity substrate to scale from single-owner multi-device handoffs toward federated inter-module handoffs.
4. **Staged Governance Evolution (*Epochal Thesis · Verified: 2026-12-24*)**:
   - **Early Stage (High Context, Thin Guardrails)**: Wide agent permissions paired with immature approval and audit rails create large blast radii → human operator rigor and conscientiousness contain operational risk;
   - **Mature Stage (Approval, Audit & Rollback Closed-Loop)**: Once role-based permissions, automated approval gates, tamper-evident audits, and verification pipelines become default infrastructure → human effort concentrates on **intent framing, high-dimensional judgment, cross-boundary synthesis, and exception arbitration**.

---

## 4. Human Accountability, Verifiable Track Record & Perceptual Invariants

This section records only the **normative architectural invariants** that map directly to Super Agent mechanisms. Broader sociological and economic theses on taste, signaling, employment, and private relationships live in the non-normative companion essay [`PERSPECTIVES.md`](PERSPECTIVES.md).

### 4.1 The Accountable Principal & Owner-Held Work Ledger

As one human increasingly directs a fleet of coding, research, and operational agents, **every autonomous action must still resolve to an accountable human principal**. Delegated authority, external trust, and resource access scale with that principal's **verifiable track record × accountability**—not with unverified self-claims and never with a centralized social score.

- **Concrete Mechanism Today**: Super Agent's `ANECA` handoff log (`actor`, `via`, `commit`, `note`, timestamps, optimistic `revision`) combined with signed Git commit history already functions as an **owner-held, auditable work ledger**—portable across devices and vendors without surrendering data to a third-party scoring platform.

### 4.2 Hard Constraints on Future Attestation Export (*Deferred*)

Exporting slices of an owner-held work ledger as portable cryptographic attestations (e.g., aligning with **W3C Verifiable Credentials 2.0** or supply-chain attestation formats like `in-toto`) is **explicitly deferred** under Strategic Deferral until cross-vendor agent identity and delegation standards stabilize. Whenever built, any attestation mechanism in Super Agent **must** obey four hard constraints:

1. **Owner-Held**: Stored in the principal's sovereign state, never aggregated by a mandatory central broker;
2. **Selective Disclosure**: Prove a scoped claim (e.g., verified delivery or delegated mandate) without exposing unrelated private history;
3. **Contestable & Revocable**: Support explicit dispute, correction, and revocation rather than permanent algorithmic blacklists;
4. **Time-Decaying**: Weight recent verified execution over stale historical artifacts, honoring the legal and ethical red line exemplified by **EU AI Act Article 5(1)(c)** (prohibition of cross-context or disproportionate social scoring, applicable February 2025).

### 4.3 Enduring Structural & Biological Invariants

1. **Physical Infrastructure Demand Grows**: Stronger AI does not reduce demand for **reliable electricity** or **network bandwidth**; it structurally amplifies both.
2. **Human Visual Cognition Is a Biological Invariant**: AI may reason across thousands of latent dimensions, yet its conclusions **must still terminate at human eyes and human judgment**. Human visual perception and working memory do not double every six months. Consequently, timeless visual principles—**simplicity, clear hierarchy, intuitive comprehension, high data-ink ratio (Edward Tufte), overview-first exploration (Ben Shneiderman), and jitter-free stability**—outlive every model generation. This is why Super Agent treats [`DESIGN.md`](../DESIGN.md) and [`docs/UI-DESIGN-SYSTEM.md`](UI-DESIGN-SYSTEM.md) as evergreen core assets rather than disposable styling.

---

## 5. Digital-to-Physical Automation & Convergence Toward Primary Authority

1. **"AI Automates Everything" (Digital to Physical)**: General AI paired with open environment contracts (`AGENTS.md`, `MCP`, `ANECA`) has automated digital workflows and is extending into physical sites via spatial reasoning and embodied control. Across both realms, only three assets remain durably yours: **Intent & Judgment**, **Sovereign Data**, and **Verifiable Environment Contracts**.
2. **Information Consumption Shift Toward Primary Authority**: Attention economics (Herbert Simon) and Information Foraging Theory (Pirolli & Card) sharpen dramatically under AI. As agents drive the marginal cost of generic "how-to tutorials" toward zero, human attention consolidates around **verifiable primary sources, grounded practitioners, and sustained live emitters**. Because static model weights always lag behind breaking events (*temporal freshness*) and active priorities (*personal context*), delegating feed noise to an AI proxy delivers durable **attention arbitrage**.

---

## 6. Dual-Audience Open Source & Four-Quadrant Engineering Triage

Publishing open repositories in the AI era means embracing **Silent Agent Discovery**: a growing share of visitors are AI agents fetching `AGENTS.md` and JSON schemas and bookmarking reference URLs locally—**without clicking Star or Follow**. Visible stars still follow institutional authority and preferential attachment. Super Agent therefore optimizes for **quiet, machine-legible, human-clear durability** over vanity metrics.

Super Agent serves as the calm, minimal **core**, surrounded by focused standalone **companion repositories** connected via open contracts and discoverable dynamically through the [`super-agent` GitHub topic](https://github.com/search?q=user%3AMoroiser+topic%3Asuper-agent&type=repositories) (never hand-maintained in prose tables). Triage every new effort before writing code:

| Bucket | Signal | Action |
|---|---|---|
| **1. Core Framework** | Cross-agent continuity (`ANECA`), data sovereignty, public/private boundary gates, naming authority, visual invariants, module I/O contracts | Build into `Super Agent` core with automated tests, retired-term/boundary audits, and Living Constraints checks |
| **2. Native Upstream** | Mature community-maintained open-source leader exists (native agent runtimes, intelligence engines, photo vaults, protocol fetchers) | Mount natively and preserve clean official upgrade paths without private forks |
| **3. Companion Repository** | Distinct problem boundary, distinct audience, or high-churn external surface | Maintain in a minimal standalone repository tagged `super-agent` and connected via open contracts |
| **4. Strategic Deferral** | Heavy brittle middleware whose sole purpose is masking a temporary model gap (no enduring present-utility craft) | Record intent and review triggers; defer building and invest energy in present-utility craft and compounding invariants |

---

## Review Triggers

Revisit and revise this Theoretical Charter (`Observe → Propose → Ratify → Verify`) whenever:
1. **Living Metrics Shift by an Order of Magnitude**: e.g., *Turns-to-Quality* for high-craft short video compresses drastically, or multimodal long-horizon consistency crosses a generational threshold;
2. **Capture & Agent Protocols Standardize**: OS-level computer/phone-use agents, open wearable context protocols, or federated Agent-to-Agent approval/handoff standards achieve broad adoption;
3. **Attestation & Agent-Identity Standards Mature**: Verifiable credential / agent-identity standards (e.g., W3C VC 2.0, KYA, AP2/A2A) reach broad interoperable adoption, warranting an L2 attestation export contract;
4. **Physical Module Seams Mature**: Open cross-vendor protocols emerge for embodied site control, warranting a dedicated physical contract layer at L2;
5. **Praxis Feedback Contradicts Theory**: Daily workflows or companion deployments produce repeated primary evidence invalidating any thesis above.
