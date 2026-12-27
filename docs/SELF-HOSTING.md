# Self-Hosting & Operations Guide

- **Layer**: L3 (Operational Runbook)
- **Verified**: 2026-12-26
- **Review-After-Days**: 90

Super Agent runs cleanly on any Linux server, workstation, or container host with **Node.js 22+** and **Python 3.11+**. The Core portal requires **zero external database servers** (uses SQLite in WAL mode) and **zero AI API keys** (`SUPER_AGENT_AI_PROVIDER=none` by default).

---

## 1. Quick Start with Docker Compose (Recommended)

```sh
cp .env.example .env
# Optional: customize SUPER_AGENT_BRAND, SUPER_AGENT_FIELDS (empty = Core-only, or "example")
docker compose -f compose.example.yaml up --build -d
```

What `compose.example.yaml` provisions:
- **`server`** (`server/Dockerfile`): Express 5 + SQLite API listening internally on port `3010`, storing persistent data in a mounted volume (`/var/lib/super-agent`).
- **`web`** (`web/Dockerfile` + `web/nginx.example.conf`): Static React 19 + Vite 7 portal served by Nginx on port `8080`, proxying `/api/` cleanly to `server`.

Verify health:

```sh
curl -fsS http://127.0.0.1:8080/api/v2/health
```

---

## 2. Enabling Field Packs & External Intelligence Engines

By default, `SUPER_AGENT_FIELDS=` boots in **Core-only mode** (Community + Applications directory).

To enable the included fictional `example` Field Pack (or your own private Field Pack overlay):

```dotenv
SUPER_AGENT_FIELDS=example
SUPER_AGENT_CATALOG_PROJECTS=example-app,example-reference,example-tool
# Optional: connect an independently deployed native intelligence engine (e.g. AIHOT)
SUPER_AGENT_HOT_EXAMPLE_PUBLIC_ORIGIN=https://hot.example.org
```

Validate your instance profile before building:

```sh
cd server && npm run instance:check
```

---

## 3. Portable Standalone Modules

Each infrastructure module runs without requiring the Core web portal:

- **ANECA Engineering Continuity (`modules/engineering-continuity/`)**:
  ```sh
  PYTHONPATH=modules/engineering-continuity python3 -m aneca.cli --root /srv/your-infra/repo --state /var/lib/aneca context
  ```
- **Portable Server Console (`modules/server-infrastructure/console/`)**:
  ```sh
  cd modules/server-infrastructure/console && npm start
  # Listens on 127.0.0.1:4179 by default; place behind authenticated reverse proxy before exposing remotely.
  ```
- **Standalone MCP Operator (`modules/server-infrastructure/operator/`)**:
  See [`modules/server-infrastructure/operator/README.md`](../modules/server-infrastructure/operator/README.md) for configuring scoped host read/control actions for MCP-compatible AI clients.

---

## 4. SQLite Online Backup, Verification & Restore

Protect irreproducible data before upgrades or host migrations (`ops/backup.py` and `ops/verify-backup.py`):

1. **Online Snapshot**: Uses SQLite's online `.backup` API (never raw `cp` while writing) so WAL transactions remain consistent.
2. **Integrity Verification**: Runs `PRAGMA integrity_check;` on the snapshot and verifies expected schema tables.
3. **Restore Drill**: Stop `server`, swap the verified snapshot into `/var/lib/super-agent/community.sqlite`, remove stale `-wal`/`-shm` sidecars, restart `server`, and check `/api/v2/health`.

---

## 5. Security & Privilege Boundaries

- **Fail-Closed Defaults**: Unauthenticated admin endpoints always return `401`. Unconfigured optional integrations (AI providers, external HOT origins, OIDC, owner consoles) stay disabled.
- **Core vs. Host Isolation**: Never run the web Core container or Node process as `root` or grant it Docker socket / `sudo` access. Keep host-level administration strictly inside separately authenticated infrastructure tooling.
- **Secrets Outside Git**: Store API keys, session secrets, and TLS private keys exclusively in runtime environment files (mode `0600`) or secret managers—never in `.env.example` or tracked commits.

---

## 6. Bare-Metal `systemd` + Nginx Templates (Preview)

Portable templates live under `ops/` (`ops/nginx.conf.in`, `ops/super-agent-site.service.in`, `ops/render-instance.py`). Validate template rendering locally via:

```sh
python3 ops/validate-instance-render.py
```

> **Preview Note**: Containerized Compose + Nginx + SQLite backup/restore drills are verified end-to-end. Fresh bare-metal OS `systemd` + automated TLS issuance is provided as portable templates and is not yet claimed as verified stable.

---

## Review Triggers

Revisit this runbook whenever:
1. Automated fresh-VM `systemd` + TLS end-to-end verification is completed;
2. Node.js LTS or Python minimum supported versions advance.

### Application grants and OIDC

Before upgrading, match every non-owner single sign-on target to an entry in
`SUPER_AGENT_ACCESS_CATALOG_JSON`. Unknown applications cannot receive a ticket.
An example for a membership-restricted gallery is
`[{"id":"gallery","label":"Gallery","familyDefault":true,"requiresFamily":true}]`.
The default allows existing members when no explicit decision exists. The
requirement blocks nonmembers even when they have a grant. Approving a project
does not enroll the account in a group. Use the separate membership action.
Review existing members and grants before enabling enforcement.

Set `SUPER_AGENT_OIDC_APP_ID=gallery` to bind the configured OIDC client to
that resource. Without a binding, the legacy client requires family membership
but does not inherit other project roles. Verify authorize, token exchange and
userinfo after revocation. Check the relying party's own session termination
procedure separately. For a rollback, keep revoked resources closed until the
previous application and policy have been verified together.

For a managed native tool, set its policy's `accessId` to the catalog ID.
Session creation, renewal and proxy authorization all consult current grants.
Omitting the property preserves an independent tool's original policy. Keep
existing owner-only and guest restrictions. A native gateway still needs to
use the authorization endpoint for each protected request.

A catalog item may include `launchUrl` (HTTPS without credentials, query
or fragment), `mode` (native, ticket or oidc), `moduleClass` and `stage`.
The member overview includes a launch URL only for granted items. Bind optional
family menu links with `SUPER_AGENT_FAMILY_HOME_APP_ID` and
`SUPER_AGENT_FAMILY_PHOTOS_APP_ID`. Keep ticket origins in
`SUPER_AGENT_SSO_TARGETS` aligned with each application's callback host.

For a relying party supporting OpenID Connect Back-Channel Logout, set
`SUPER_AGENT_OIDC_LOGOUT_URL` on an already registered callback origin.
The optional administrator action is separate from grant withdrawal and
requires the current revoked row's timestamp. It requests termination of
sessions for the subject without a session ID. Depending on the relying
party, this can end every session for the linked account, including password
logins. Confirm the scope with a test account before enabling the action.
A timeout leaves the remote result unconfirmed. Check the relying party
before repeating the action. Removing the optional endpoint disables the
action and leaves existing grant decisions intact.
