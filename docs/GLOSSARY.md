# Canonical Glossary & Retired Terms

- **Layer**: L2 (Naming Authority & Terminology Contract)
- **Verified**: 2026-12-26
- **Review-After-Days**: 90

This glossary is the single naming authority for **Super Agent** across documentation, UI copy, and companion repositories. Retired terms listed below are enforced automatically by `ops/audit-public-boundary.py`.

---

## Canonical terms

| Term | 中文 | Definition | Icon (`lucide-react`) |
|---|---|---|---|
| **Super Agent** | Super Agent 框架 | The public, agent-neutral personal digital system framework providing reusable core, protocols, and verification gates. | `Layers` |
| **instance** | 私有实例 | A private deployment of Super Agent carrying real credentials, personal/business data, domains, and host overlays. | `Server` |
| **ANECA** | ANECA 工程连续性 | Agent-Neutral Engineering Continuity Architecture — versioned handoff state machine (`active <-> paused -> done`) with optimistic concurrency. | `Activity` |
| **AGENTS.md** | 全局 / 仓库引导契约 | Open, vendor-neutral agent instruction entry point read by CLI, IDE, and remote agents. | `FileText` |
| **MCP** | 模型上下文协议 | Model Context Protocol — open transport connecting web and desktop agents to bounded tools and live context. | `Link` |
| **Field Pack** | 领域包 | Declarative domain module wiring an external intelligence engine (such as AIHOT or RSS/Atom) into the portal without core forks. | `Database` |
| **Living Constraints** | 活约束 | Tiered governance rules stamped with `Verified` dates and `Review Triggers`, audited automatically to prevent dogma or silent drift. | `ShieldCheck` |
| **Charter & Praxis** | 纲领与实践 | Dual-axis bidirectional governance loop: Constraint layers (`L0` Hard Invariants, `L1` Normative Charter, `L2` Architecture Contracts, `L3` Living Praxis + non-normative Perspectives) crossed with four Visibility planes (Public Framework, Private Engineering, Owner-Private Vault, Ephemeral Continuity). | `BookOpen` |
| **Idea Intake & Triage** | 观点研判与沉淀协议 | 50/50 adversarial evaluation routing raw human insights to the exact architectural layer (`L0`–`L3`, `PERSPECTIVES`, or reject/park). | `SlidersHorizontal` |
| **companion repository** | 伴生仓库 | A focused standalone public repository connected to Super Agent via open contracts and the `super-agent` GitHub topic. | `ArrowUpRight` |
| **Strategic Deferral** | 战略性搁置 | Deliberately deferring brittle temporary glue that decays into maintenance debt as general models absorb it. | `Clock` |
| **Present-Utility Craft** | 当下可用性打磨 | Modular investment in present human-in-the-loop ergonomics and enduring non-automated demand, even when long-term automation is expected. | `Compass` |
| **Friction Window** | 门槛窗口 | The period while real ecosystem friction still exists and building a clean, sovereign core yields asymmetric leverage. | `Zap` |

> **Icon & numbering policy**: First-party web portals use `lucide-react` icons mapped consistently by concept above; dense operational consoles (such as Server Console) stay text-only. Across governance metadata, **`L0`–`L3` + `Non-Normative`** is the sole constraint-rigidity scale (never reused for software stack rows or deployment setup modes `Mode 1`–`Mode 3`, and distinct from domain feed source-authority codes in `shared/`).

---

## Retired terms

Any occurrence of the backticked terms below outside this glossary is flagged as a blocking `retired_term` finding by `ops/audit-public-boundary.py`.

| Retired term | Use instead |
|---|---|
| `Mother Chassis` | core |
| `Module Chassis` | core |
| `Satellite repo` | companion repository |
| `satellite repositor` | companion repository |
| `Big Sleep` | Strategic Deferral |
| `大睡` | 战略性搁置 |
| `母框架` | 核心框架 |
| `卫星` | 伴生仓库 |
| `Server Infra` | instance repository (does not match `Server Infrastructure`) |
| `Morois host control plane` | instance / private hub (do not use coined alias) |
| `ADR-00` | subject-named document |

---

## Review Triggers

Revisit and update this glossary whenever:
1. A new public module, contract, or UI concept is introduced and needs a single canonical name and icon;
2. An upstream open standard (`AGENTS.md`, `MCP`, `A2A`, `W3C VC`) stabilizes terminology that supersedes a local term;
3. Automated retired-term auditing reports repeated false positives or new naming drift across repositories.
