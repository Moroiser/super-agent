# Server Console

Portable first-party cockpit components; no host deployment, credentials, or service lifecycle changes are required to test them. Extracted from the native Server Console at the reviewed 2026-12-08 baseline.

- `server/host-metrics.js`: procfs memory/swap parsing and CPU sample calculations.
- `server/entrypoints.js`: project registry and entrypoint configuration projection; the caller reads its own configuration.
- `static/ai-usage-history.js`: ledger aggregation, CSV and workload display; pass the collector's fixed UTC offset, provider labels, filename and workload advice from the instance. UTC is the default; DST-changing ledgers are not supported by this fixed-offset contract.
- `static/entrypoints.js`: project group/card rendering, HTTP(S) and relative navigation links, and copy interactions; the caller owns the loader, authorization and navigation refresh.
- `static/lifecycle.js`: storage pressure and native lifecycle-rule rendering; the instance supplies its storage guard identity, read/update/reset operations and authorization. Disabled fields are never submitted.
- `static/agents.js`: read-only native service status; the instance supplies service identity, loader and failure guidance. No gateway access or credentials.
- `static/host-overview.js`: snapshot-based rendering using the existing design helpers. The caller supplies excluded owners and refresh cadence; the default includes all registered owners.

Run `npm test` in this directory (Node.js 22+, no dependencies).

The native host still owns trusted authentication, loopback bindings, registry and lifecycle configuration, release staging, and the existing design snapshot. Deploy only reviewed fixed-revision artifacts through the instance's native staging and runtime/browser regression gates. The initial four-component contract was activated and checked on the reference host on 2026-12-08; the entrypoint, lifecycle and agent panels are separate source-only additions pending native activation. Do not deploy from a mutable checkout.

## Standalone Read-Only Preview

Launch the zero-dependency loopback preview cockpit (`http://127.0.0.1:4179`) to inspect live local host metrics, projected entrypoints, and sample AI usage panels without host credentials:

```sh
npm start
```
