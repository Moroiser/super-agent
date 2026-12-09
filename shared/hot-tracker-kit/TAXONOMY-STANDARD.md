# HOT Intelligence Tracker Kit — Taxonomy & Dashboard Standard

- **Tier**: 1 (Shared Tracker UI & Information Architecture Standard)
- **Verified**: 2026-12-09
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

---

## 2. Upstream AIHOT Alignment & Native Governance (上游 AIHOT 原生对齐)

When integrating with an independently deployed **AIHOT** upstream instance:

- **Upstream-First Parity**: Read the upstream `AIHOT` implementation before customizing layout, section ordering, or taxonomy labels. Mirror native upstream conventions unless there is a documented, irreplaceable domain requirement.
- **Zero CSS Injection**: Apply consistent first-party styling only to first-party tracker shells built with `shared/hot-tracker-kit/web/`—never inject overrides into unmodified third-party web UIs.
- **Single Source for Shared Primitives**: Reusable components (such as `SourceFaces`, `SectionHeader`, `StatusBadge`, and `MetricCard`) live exclusively under `shared/hot-tracker-kit/web/` instead of being copy-pasted per deployment.

---

## 3. Shared Dashboard Primitives

| Primitive | Purpose |
| --- | --- |
| `Hero / Top Summary` | High-signal digest window, freshness timestamp, and active scope indicator |
| `Progress / Landscape` | Structured comparison rows with uniform bar geometry and clear counts |
| `Topics & Facets` | Orthogonal filter pills bound strictly to verified active data |
| `Entities & Sources` | Provenance-backed organization/source attribution with compact `SourceFaces` avatar stacks |
| `Signals & Feed` | Scannable item list linking directly to primary upstream URLs |

---

## Review Triggers

Revisit this standard whenever:
1. Upstream `AIHOT` introduces breaking changes to dashboard layout sections, taxonomy contracts, or Tailwind scanning conventions;
2. Deployers standardize a second native intelligence engine schema requiring generalized adapter contracts.
