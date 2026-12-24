# Changelog

All notable changes to the **Super Agent** public framework are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- **Charter & Praxis Governance**: Normative bilingual `docs/THEORETICAL-FOUNDATIONS.md` (`.zh-CN.md`), decoupled non-normative `docs/PERSPECTIVES.md` (`.zh-CN.md`), and the 50/50 Idea Intake & Triage Protocol in `docs/EVOLUTION-AND-LIVING-CONSTRAINTS.md`.
- **Single Naming Authority & Retired-Term Guard**: `docs/GLOSSARY.md` enforced automatically by `ops/audit-public-boundary.py` (with optional `--glossary` cross-repo auditing and host-local private denylist support) plus `ops/tests/test_retired_terms.py`.
- **Living Design & Repository Craft Standards**: `docs/UI-DESIGN-SYSTEM.md` (universal numeric/text anti-jitter invariants, motionless sticky topbars, reversible soft-delete) and `docs/GITHUB-CRAFT-PLAYBOOK.md`.
- **Community & Identity Enhancements**: Strict 2-level comment threading with persistent reply likes (SQLite v34) and env-driven cross-site SSO credentials bridge & project access approval hub (`SUPER_AGENT_ACCESS_CATALOG_JSON`, SQLite v35).

### Changed
- Consolidated the public boundary decision into subject-named `docs/ARCHITECTURE-BOUNDARY.md` and purged legacy compatibility layers across `ops/`, `server/`, `shared/`, and `web/`.
- Switched companion ecosystem discovery in READMEs to dynamic GitHub topic aggregation (`topic:super-agent`).

## [v0.1.0-preview] - 2026-12-09

### Added
- **Agent-Neutral Engineering Continuity (`ANECA`)**: Zero-dependency Python state machine (`active ◀──▶ paused ──▶ done`), cross-platform exclusive file locking (POSIX `fcntl` + Windows `msvcrt`), optimistic-concurrency revision CAS, CLI (`python3 -m aneca.cli`), and automated test suite.
- **Living Constraints & Governed Self-Optimization**: Three-tier constraint protocol (`docs/EVOLUTION-AND-LIVING-CONSTRAINTS.md`) and runnable freshness/review-trigger auditor (`python3 -m aneca.living_constraints --strict`).
- **Unified Core Portal (`server/` + `web/`)**: Express 5 + SQLite API and React 19 + Vite 7 portal with minimalist `studio` light design system, fail-closed admin boundaries (`401`), Core-only zero-API-key default, and clean extension seam (`server/src/app-adapters.js`).
- **Field Pack Contract & Example Pack (`shared/`)**: Declarative domain registry (`docs/FIELD-PACK-CONTRACT.md`), minimal fictional `example` Field Pack, and shared `hot-tracker-kit` UI/taxonomy methodology for independently deployed native intelligence engines (such as AIHOT or RSS/Atom services).
- **Portable Server Infrastructure (`modules/server-infrastructure/`)**: Zero-dependency standalone Server Console (`npm start`, live ANECA panel, EN/中文 toggle), standalone **MCP Operator**, runtime registry, and native status collectors.
- **Containerized Quick Start & Boundary Hygiene**: End-to-end `compose.example.yaml`, zero-vendor `server/Dockerfile`, `web/Dockerfile`, `web/nginx.example.conf`, SQLite online backup/verify templates, `ops/audit-public-boundary.py`, and complete lockfile license inventory (`THIRD-PARTY-NOTICES.md`).

### Security & Verification
- `0 vulnerabilities` across all shipped npm lockfiles (`server/`, `web/`, `modules/server-infrastructure/operator/`).
- Verified isolated container dual-mode (`Core-only` and `example`) builds, unit/integration suites, Docker Compose Nginx + SQLite online backup/wipe/restore drill, and strict public/private boundary audit.
- **Preview Notice**: End-to-end fresh bare-metal `systemd` + automated TLS issuance has not yet been executed on a blank host.
