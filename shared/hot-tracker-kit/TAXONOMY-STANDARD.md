# HOT Intelligence Tracker Kit — Taxonomy & Dashboard Standard

- **Tier**: 1 (Shared Tracker UI & Information Architecture Standard)
- **Verified**: 2026-12-18
- **Review-After-Days**: 90

`shared/hot-tracker-kit/` provides reusable taxonomy principles and shared UI primitives for domain intelligence dashboards backed by independently deployed native engines (such as **AIHOT** or standard RSS/Atom aggregators).

---

## 1. Archival & Faceted Classification Methodology (档案学 / 分面分类)

To avoid fragile one-dimensional folder hierarchies, domain intelligence feeds follow **archival provenance** and **faceted classification** principles:

1. **Provenance First (`Respect des fonds`)**: Every item preserves its original source identity, author/publisher handle, canonical URL, and publication timestamp so downstream analysts can always audit primary evidence.
2. **Orthogonal Facets**: Classify items along independent dimensions rather than overloading a single tag string:
   - **Topic / Domain Facet**: Subject area or research track defined by the deployer's private Field Pack.
   - **Content Type / Genre**: e.g., primary paper, official release, engineering update, industry analysis, community discussion.
   - **Entity / Organization**: Named labs, projects, institutions, or maintainers.
   - **Signal Strength & Freshness**: Editorial or model-assisted priority paired with verifiable timestamps.
3. **Iterative Evolution**: Taxonomies are living baselines—periodically review ingestion/coverage distributions and empty buckets rather than inventing speculative categories with zero verified sources.
4. **Holistic Refactoring Over Additive Patching (全盘审视重构，严禁只增不减)**: Never optimize a taxonomy, topic list, entity directory, or source roster by merely appending patches. Whenever onboarding new sources or expanding coverage, audit the full active set to merge overlapping entries, prune empty or fragmented micro-buckets, and tighten ambiguous labels. Route new sources into existing orthogonal categories and topics unless an entire domain axis is genuinely missing.

---

## 2. Upstream AIHOT Alignment & Native Governance (上游 AIHOT 原生对齐)

When integrating with an independently deployed **AIHOT** upstream instance:

- **Upstream-First Parity**: Read the upstream `AIHOT` implementation before customizing layout, section ordering, or taxonomy labels. Mirror native upstream conventions unless there is a documented, irreplaceable domain requirement.
- **Zero CSS Injection**: Apply consistent first-party styling only to first-party tracker shells built with `shared/hot-tracker-kit/web/`—never inject overrides into unmodified third-party web UIs.
- **Single Source for Shared Primitives**: Reusable components (such as `SourceFaces`, `SectionHeader`, `StatusBadge`, and `MetricCard`) live exclusively under `shared/hot-tracker-kit/web/` instead of being copy-pasted per deployment.
- **Native Timestamp Fidelity (时间展示尊重上游原生)**: Display `HH:MM` only when the upstream source publishes a verifiable clock time. When a source provides a calendar date without a clock time, omit the clock slot cleanly—never fabricate a time and never echo the calendar date inside the clock column beneath a date-group header. HTML `<time>` parsers must read both lowercase `datetime` and React camelCase `dateTime` attributes so valid disclosures are never silently dropped as `unknown-publication-time`.

---

## 3. Shared Dashboard Primitives

| Primitive | Purpose |
| --- | --- |
| `Hero / Top Summary` | High-signal digest window, freshness timestamp, and active scope indicator |
| `Progress / Landscape` | Structured comparison rows with uniform bar geometry and clear counts |
| `Topics & Facets` | Orthogonal filter pills bound strictly to verified active data |
| `Entities & Sources` | Provenance-backed organization/source attribution with compact `SourceFaces` avatar stacks |
| `Signals & Feed` | Scannable item list linking directly to primary upstream URLs |

### Physical-Asset Naming & Standard Tracker Color Semantics (物理设施锚点与标准色阶)

- **Physical-Asset Anchor**: Infrastructure and facility trackers must name each row after the fixed physical facility or device (`<Site> · <Device / Facility>`) rather than a corporate vendor, hospital, or operator that may transfer or rebrand. Separate manufacturing/factory EIA filings from active operational/experimental facilities so matrix counts reflect true physical installations.
- **Standard Tracker Shell**: Every domain tracker strictly uses the shared `_tracker-kit` structure (`TrackerHeader` -> `StageKpiGrid` -> `LandscapeStrip` -> Filter bar -> Matrix -> `TrackerFooter`). Do not insert bespoke summary banners or hardcode review/item counts in UI chrome; keep technical parameters and per-field inline citations inside expandable detail tabs.
- **Reserved Retired Gray**: Neutral slate/gray (`#64748b` / `#94a3b8`) is strictly reserved for **Retired / Decommissioned / Archived** items. Active stages must follow a smooth, monotonic progressive depth ramp (lighter for early short bars, progressively deeper for advanced long bars, with zero jarring hue jumps across adjacent stages) so users can read maturity at a glance and never mistake planned projects for abandoned ones.

---

## Review Triggers

Revisit this standard whenever:
1. Upstream `AIHOT` introduces breaking changes to dashboard layout sections, taxonomy contracts, or Tailwind scanning conventions;
2. Deployers standardize a second native intelligence engine schema requiring generalized adapter contracts.
