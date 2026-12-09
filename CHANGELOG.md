# Changelog

All notable changes to the **Super Agent** public framework are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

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
