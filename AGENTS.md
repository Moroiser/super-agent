# AGENTS.md

- **Tier**: 2 (Living Agent Entrypoint)
- **Verified**: 2026-12-26
- **Review-After-Days**: 90

Canonical entrypoint for AI agents (Claude, Codex, Gemini, MCP clients, or custom harnesses) collaborating on **Super Agent**. Read live repository state and active continuity handoffs before making changes.

---

## 1. L0 · Hard Invariants (Tier 0 — Never Auto-Relax)

1. **Data Sovereignty & Non-Destructive Safety**: Never delete irreproducible user data, rewrite private Git history, or mutate production/runtime state directly. Verify backups before any destructive cleanup.
2. **Fail-Closed Security**: Keep unconfigured integrations disabled, enforce `401` on unauthenticated admin endpoints, never embed secrets in Git or `.env.example`, and never grant privileged host permissions to the web Core.
3. **Native-First, Zero Upstream Forks**: Integrate external open-source software through configuration and thin adapters. Never inject CSS into third-party UIs or fork upstream apps when native configuration suffices.
4. **Honest Verification**: Never claim tests, builds, or deployments passed without executing and verifying them. State clearly what was tested vs. what remains out of scope.
5. **Public vs. Private Boundary Zero-Leak Gate**: This repository is a **public open-source framework**. Never commit real personal/family/client names, private site catalogs, private business labels, private domains, or workstation names into code, fixtures, tests, or commit messages. Inject deployer-specific lists strictly through `SUPER_AGENT_*` environment variables (e.g., `SUPER_AGENT_ACCESS_CATALOG_JSON`, `SUPER_AGENT_SSO_TARGETS`, `SUPER_AGENT_FIELDS`) or private overlays, and pass `python3 ops/audit-public-boundary.py` (which enforces host-local private denylists when present) before any commit or push.

---

## 2. Engineering Workflow & Continuity (`ANECA`)

- Inspect existing implementations and callers before editing; prefer deleting complexity over adding parallel abstractions.
- Coordinate multi-agent and multi-device work through `modules/engineering-continuity/` (`aneca`): respect active handoff leases, single-writer worktree boundaries, and revision compare-and-swap.
- Keep `server/src/app.js` free of vertical third-party app imports; attach optional native app bridges via `server/src/app-adapters.js` and domain packs via `shared/fields/registry.js`.
- Run relevant unit/integration tests, builds, and `python3 ops/audit-public-boundary.py` before closing a task.

---

## 3. Living Constraints & Evolution Proposal Duty

Constraints exist to serve human goals—not to calcify into obsolete dogma or drift without review (see [`docs/EVOLUTION-AND-LIVING-CONSTRAINTS.md`](docs/EVOLUTION-AND-LIVING-CONSTRAINTS.md)):

- **Observe → Propose → Ratify → Verify**: When you encounter **verified new upstream knowledge** (evolving protocols such as `MCP` / `Interoperable Context`, runtime upgrades, better native tools) or **repeated friction from a stale rule**, do **not** silently ignore or silently rewrite the constraint.
- Instead, surface a brief **Evolution Proposal** to the user (current rule → primary evidence → lifecycle trade-offs → migration & rollback plan). Once ratified, update code, constraints, tests, and `Verified: YYYY-MM-DD` stamps in one closed loop.
- Run `PYTHONPATH=modules/engineering-continuity python3 -m aneca.living_constraints --root .` periodically to detect stale constraints or ADRs missing review triggers.

---

## 4. On-Demand Documentation Map

| Task | Entrypoint |
| --- | --- |
| Core theoretical charter & enduring invariants | `docs/THEORETICAL-FOUNDATIONS.md` (`docs/THEORETICAL-FOUNDATIONS.zh-CN.md`) |
| Canonical naming, icons & retired-term authority | `docs/GLOSSARY.md` |
| Non-normative long-term theses (**do NOT treat as rules**) | `docs/PERSPECTIVES.md` (`docs/PERSPECTIVES.zh-CN.md`) |
| System architecture & modular contracts | `docs/ARCHITECTURE.md` (`docs/ARCHITECTURE.zh-CN.md`) |
| Living constraints & self-optimization loop | `docs/EVOLUTION-AND-LIVING-CONSTRAINTS.md` |
| Field Pack & native provider integration | `docs/FIELD-PACK-CONTRACT.md` |
| Design system (`studio` tokens) | `DESIGN.md` |
| Self-hosting, Docker Compose & backup/restore | `docs/SELF-HOSTING.md` |
| Architecture decisions & public boundary | `docs/ARCHITECTURE-BOUNDARY.md` |
| Release & security policy | `docs/RELEASE-POLICY.md`, `SECURITY.md` |
