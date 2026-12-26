# Public Release Policy & Quality Gates

- **Layer**: L1 (Release & Boundary Policy)
- **Verified**: 2026-12-26
- **Review-After-Days**: 90

Super Agent follows a **framework-only open-source distribution model** defined in [Architecture & Public Boundary](ARCHITECTURE-BOUNDARY.md):

1. **Framework Only, Zero Private Assets**: Public releases distribute reusable Core code, Engineering Continuity (`ANECA`), Living Constraints auditing, Portable Server Infrastructure, the `studio` design system, Field Pack contracts, and one minimal fictional `example` Field Pack. Private deployer field packs, curated source catalogs, prompts, databases, host hardware details, and credentials stay strictly outside public distributions.
2. **Automated Boundary & Living-Constraints Audits**: Every commit and pull request is verified in CI via:
   - `python3 ops/audit-public-boundary.py` (zero secret patterns, zero hardcoded local paths, zero broken relative Markdown file or `#anchor` links, zero unreviewed binaries);
   - `PYTHONPATH=modules/engineering-continuity python3 -m aneca.living_constraints --root . --strict` (`L0` invariants, Agent Evolution Proposal duty, `Layer: L0–L3` headers, `Verified` freshness, 100% doc-map coverage, and `## Review Triggers`).
3. **Supply-Chain & Dependency Hygiene**: All shipped npm lockfiles (`server/`, `web/`, `modules/server-infrastructure/operator/`) must pass `npm audit` with zero unmitigated vulnerabilities and publish a deterministic dependency license inventory in [`THIRD-PARTY-NOTICES.md`](../THIRD-PARTY-NOTICES.md).
4. **Incremental, Auditable Release Maintenance**: Ongoing public releases mirror audited changes forward into the public repository's linear commit history (never force-pushing or leaking private history) and document user-facing changes in [`CHANGELOG.md`](../CHANGELOG.md).
5. **Honest Verification Scope**: Releases distinguish clearly between verified flows (automated tests, dual-mode builds, Compose Nginx + SQLite backup/restore drills) and preview templates not yet end-to-end verified on blank bare-metal hosts.
6. **Responsible Security Disclosure**: See [`SECURITY.md`](../SECURITY.md) for reporting vulnerabilities and Core vs. Host privilege boundaries.

---

## Review Triggers

Revisit this policy whenever:
1. Super Agent graduates from `v0.x-preview` to `v1.0.0` Stable after fresh bare-metal `systemd` + TLS acceptance;
2. Container images or npm/PyPI packages are published directly to public registries.
