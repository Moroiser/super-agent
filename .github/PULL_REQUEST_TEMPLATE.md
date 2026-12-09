## Summary

- What problem does this change solve, and why is it the simplest native-first approach?

## Verification

- [ ] Relevant unit / integration tests executed and passing
- [ ] `PYTHONPATH=modules/engineering-continuity python3 -m aneca.living_constraints --root . --strict` passes
- [ ] `python3 ops/audit-public-boundary.py` passes with zero blocking findings
- [ ] If modifying `server/` or `web/`: Core-only (`SUPER_AGENT_FIELDS=`) and `example` (`SUPER_AGENT_FIELDS=example`) builds/checks pass

## Architecture & Boundary Check

- [ ] No private credentials, host IPs, personal domains, or deployer-specific assets introduced
- [ ] Tier 0 hard invariants preserved (data sovereignty, fail-closed auth, Core vs. Host privilege separation, zero upstream forks)
- [ ] If evolving a Tier 1/Tier 2 constraint or ADR: updated `Verified: YYYY-MM-DD` stamp and `## Review Triggers`
