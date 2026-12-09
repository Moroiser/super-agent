# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in **Super Agent** (including authentication, session isolation, OIDC/SSO bridging, upload handling, or host-operator boundary enforcement), please report it responsibly instead of opening a public issue.

### How to Report

1. Use **GitHub Private Vulnerability Reporting** (Security Advisories) on the repository once public, or contact the project maintainer directly through the repository's configured security contact.
2. Include:
   - Affected component (`server/`, `web/`, `modules/engineering-continuity/`, `modules/server-infrastructure/`, or `ops/`)
   - Reproduction steps or proof of concept
   - Expected vs. actual security boundary behavior
   - Impact assessment (e.g., privilege escalation, cross-origin leakage, unauthenticated access)

### Response Expectations

- Initial acknowledgment target: within 72 hours.
- Confirmed vulnerabilities will be triaged, patched in a scoped release, and documented in release notes after a fix is available.

## Security Design Boundaries

- **Core vs. Host Infrastructure**: The public web/API Core (`server/`, `web/`) must never require privileged host permissions. Host operations (`modules/server-infrastructure/`) run with separate authentication and least-privilege controls.
- **Fail-Closed Defaults**: Unconfigured optional integrations (AI runtime, OIDC, native HOT origins, owner consoles) stay disabled by default and never fall back to external or hardcoded instances.
- **No Secrets in Instance Profiles**: `.env` / Instance Profiles store topology and public origins only. API keys, OAuth secrets, database credentials, and TLS keys belong exclusively in protected runtime-only environment files outside Git.
