# Field Pack & Native Provider Contract

- **Layer**: L2 (Extension Architecture Contract)
- **Verified**: 2026-12-26
- **Review-After-Days**: 90

Super Agent separates **generic framework mechanics** from **domain-specific business assets**. Deployers extend the platform for any subject domain (research, engineering, operations, media, personal knowledge) without forking Core.

---

## 1. What a Field Pack Owns

A Field Pack is a declarative module registered in `shared/fields/registry.js` (see the minimal fictional reference in `shared/fields/example/vertical.js`):

- **Stable Identity**: Immutable `id` (used for routing and env binding) decoupled from mutable display `label` / `shortLabel`.
- **Optional Directory Module (`view: "directory"`)**: Grouped application cards linking authoritative web references or independently deployed native open-source tools.
- **Optional Intelligence Engine Slot (`view: "news"`)**: Binds to an external native intelligence engine (for example, an independently deployed **AIHOT** instance or an RSS/Atom aggregator) strictly via an explicit HTTPS origin (`SUPER_AGENT_HOT_<ID>_PUBLIC_ORIGIN`). When unset, the module hides cleanly—Core never falls back to external or hardcoded instances.
- **Optional Control & Admin Slots (`adminOnly: true`)**: Fail-closed administrative entrypoints requiring explicit authentication and matching cookie-domain authorization.

## 2. Native Ecosystem Integration (Zero Upstream Forks)

- **Intelligence Providers**: Super Agent defines the integration contract and shared dashboard UI kit (`shared/hot-tracker-kit/`), while intelligence engines such as **AIHOT** or standard RSS/Atom services run and upgrade independently upstream.
- **Domain Applications**: Mature third-party tools keep their own repositories, licenses, UIs, and upgrade paths. Optional server-side route bridges attach exclusively through the `server/src/app-adapters.js` seam so Core `server/src/app.js` stays vendor- and domain-free.
- **Deployer Asset Isolation**: Curated source lists, domain taxonomies, prompt templates, digests, and historical databases belong in the deployer's private instance overlay—never in the public framework.

## 3. Activation & Verification

```sh
# Blank Core-only deployment (zero fields enabled)
SUPER_AGENT_FIELDS= npm run instance:check

# Enable the fictional example Field Pack
SUPER_AGENT_FIELDS=example npm run instance:check
```

---

## Review Triggers

Revisit this contract whenever:
1. Dynamic runtime Field Pack discovery replaces static build-time registry imports;
2. A second major intelligence provider architecture requires generalizing `nativeHotPath` or feed schemas.
