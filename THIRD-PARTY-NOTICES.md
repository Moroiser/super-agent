# Third-Party Notices & Dependency License Inventory

Super Agent's own source code is licensed under the **MIT License** (see `LICENSE`).
Third-party packages installed via npm and optional upstream native applications retain their own licenses.

## 1. npm Lockfile License Summary

Generated deterministically from tracked `package-lock.json` metadata.

### Core Server (`server/package-lock.json`)

- Total locked packages: **199**
- Packages missing lockfile license field: `node_modules/busboy, node_modules/streamsearch`

| License | Count |
| --- | ---: |
| `MIT` | 139 |
| `Apache-2.0` | 15 |
| `BSD-2-Clause` | 11 |
| `ISC` | 11 |
| `LGPL-3.0-or-later` | 10 |
| `BSD-3-Clause` | 4 |
| `Apache-2.0 AND LGPL-3.0-or-later` | 3 |
| `UNKNOWN` | 2 |
| `(BSD-2-Clause OR MIT OR Apache-2.0)` | 1 |
| `(MIT OR WTFPL)` | 1 |
| `0BSD` | 1 |
| `Apache-2.0 AND LGPL-3.0-or-later AND MIT` | 1 |

### Core Web (`web/package-lock.json`)

- Total locked packages: **132**
- Packages missing lockfile license field: **0**

| License | Count |
| --- | ---: |
| `MIT` | 123 |
| `ISC` | 6 |
| `Apache-2.0` | 1 |
| `BSD-3-Clause` | 1 |
| `CC-BY-4.0` | 1 |

### Portable Operator (`modules/server-infrastructure/operator/package-lock.json`)

- Total locked packages: **129**
- Packages missing lockfile license field: **0**

| License | Count |
| --- | ---: |
| `MIT` | 111 |
| `ISC` | 10 |
| `BSD-3-Clause` | 3 |
| `Apache-2.0` | 2 |
| `(BSD-2-Clause OR MIT OR Apache-2.0)` | 1 |
| `(MIT OR WTFPL)` | 1 |
| `BSD-2-Clause` | 1 |

## 2. Optional External Open-Source Ecosystem (Not Bundled)

Per [ADR-0015](docs/decisions/ADR-0015-purpose-driven-decoupled-architecture-and-public-boundary.md), Super Agent integrates optional third-party open-source software
via configuration, routing, and documented contracts **without bundling or redistributing upstream source code**.
Deployers install and upgrade these upstream projects directly from their official repositories under their respective licenses:

| Upstream Category / Example | Role in Architecture | Relationship |
| --- | --- | --- |
| **AIHOT** / RSS & Atom Aggregators | Optional external native intelligence engines | Independently deployed provider (linked via HTTPS origin) |
| **Model Context Protocol (MCP)** & AI Agent Clients | Cross-agent tool & continuity protocol | Open standard integration |
| **Nginx** / Reverse Proxies | Public TLS termination & static/API routing | Native host or container runtime |
| **Docker** & **Docker Compose** / `systemd` | Portable container or host service orchestration | Native infrastructure runtime |
| **SQLite** | Embedded local-sovereign relational storage | Local library / runtime database |
