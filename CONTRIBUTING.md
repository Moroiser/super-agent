# Contributing to Super Agent

Thank you for your interest in **Super Agent**. We value concise, well-tested, native-first contributions that keep the framework lean, portable, and easy to maintain.

---

## 1. Before You Start

1. Read [`AGENTS.md`](AGENTS.md) and [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) to understand our **L0 Hard Invariants**, **Dual-Axis Governance (`L0–L3 × 4 Planes`)**, modular contracts, and **Living Constraints** workflow.
2. Check existing seams before inventing new abstractions:
   - Domain extensions belong in **Field Packs** (`shared/fields/`, see [`docs/FIELD-PACK-CONTRACT.md`](docs/FIELD-PACK-CONTRACT.md)).
   - Optional third-party server route bridges attach through `server/src/app-adapters.js`—keep Core `server/src/app.js` vendor-free.
   - New AI providers live under `server/src/ai/providers/`; business logic never branches on vendor names.
   - First-party UI changes follow the single minimalist light `studio` token set in [`DESIGN.md`](DESIGN.md).
3. If your change alters an architectural boundary, module contract, or security assumption, update the relevant subject-named document under `docs/` with explicit `Layer: L1|L2|L3`, `Verified: YYYY-MM-DD`, and `## Review Triggers` metadata (and register any new doc in `AGENTS.md`) (see [`docs/EVOLUTION-AND-LIVING-CONSTRAINTS.md`](docs/EVOLUTION-AND-LIVING-CONSTRAINTS.md)).

---

## 2. Repository Layout

| Path | Responsibility |
| --- | --- |
| `modules/engineering-continuity/` | `ANECA` handoff state machine, CLI, and Living Constraints auditor (Python 3.11+ stdlib) |
| `modules/server-infrastructure/` | Portable runtime registry, status collectors, zero-dep Console, and standalone MCP Operator |
| `server/` | Express 5 + SQLite Core API, auth/OIDC, flywheel supervisor, and AI runtime |
| `web/` | React 19 + Vite 7 Core portal and unified `studio` design tokens |
| `shared/` | Identity contract, Field Pack registry + fictional `example` pack, and `hot-tracker-kit` |
| `ops/` | Portable deployment/backup/Nginx templates and public boundary auditor |
| `docs/` | Subject-named Charter (`L1`), Architecture/Contracts (`L2`), Playbooks/Runbooks (`L3`), and Perspectives (`Non-Normative`) |

---

## 3. Local Verification Gates

Run the relevant checks before opening a pull request:

```sh
# 1. Core server & web tests + dual-mode builds
cd server && npm ci && npm test && SUPER_AGENT_FIELDS= npm run instance:check && SUPER_AGENT_FIELDS=example npm run instance:check
cd ../web && npm ci && npm test && SUPER_AGENT_FIELDS= npm run build && SUPER_AGENT_FIELDS=example npm run build

# 2. Portable modules
cd ../modules/server-infrastructure/console && npm test
cd ../operator && npm ci && npm test
cd ../../..
PYTHONPATH=modules/engineering-continuity python3 -m unittest discover -s modules/engineering-continuity/tests -v
PYTHONPATH=modules/server-infrastructure python3 -m unittest discover -s modules/server-infrastructure/tests -v
PYTHONPATH=modules/server-infrastructure python3 -m unittest discover -s modules/server-infrastructure/status/tests -v

# 3. Living Constraints & public boundary hygiene
PYTHONPATH=modules/engineering-continuity python3 -m aneca.living_constraints --root . --strict
python3 ops/audit-public-boundary.py
```

---

## 4. Security & Privacy Boundaries

- **Never commit** API keys, tokens, private keys, real `.env` files, SQLite databases, user media, host IPs, or private deployer assets.
- For security vulnerabilities, follow responsible disclosure in [`SECURITY.md`](SECURITY.md) rather than opening a public issue.
- Participation is governed by our [Code of Conduct](CODE_OF_CONDUCT.md).
