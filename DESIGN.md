# DESIGN.md — Super Agent `studio` Design System & Interaction Charter

- **Layer**: L2 (Unified Visual & Interaction Contract)
- **Verified**: 2026-12-27
- **Review-After-Days**: 90

Super Agent uses **one unified minimalist light design system (`studio`)** across all first-party shells (Core Portal, Field Pack directories, shared `hot-tracker-kit` dashboards, and the Portable Server Console). Third-party native applications retain their own upstream UIs—Super Agent never injects CSS overrides into external software.

Every rule below is written at the **principle and component-class level** so it survives complete layout redesigns (even if individual widgets or navigation rails are later replaced). Upstream visual benchmarks and automated source freshness links live in [`docs/DESIGN-AND-QUALITY-BASIS.md`](docs/DESIGN-AND-QUALITY-BASIS.md) (`L3`, checked via `web/scripts/check-design-sources.mjs`).

---

## 1. Visual Principles & Canonical Tokens

1. **Calm, High-Contrast Editorial Clarity**: Warm-light surfaces (`#FAFBF8` canvas, `#FFFFFF` elevated surfaces, `#F1F4EF` subtle tints) rely on spacing, hairline separators (`rgba(23,56,46,0.09)`), and deep ink (`#14241E`) rather than heavy drop-shadows or decorative gradients.
2. **Restrained Functional Accent**: Deep forest brand ink (`#173F36` / `#22564A`) anchors primary actions and navigation; terracotta (`#A24124`) marks active route underlines; crimson (`#B91C1C`) is reserved exclusively for irreversible danger gates. Feed covers remain still; motion is reserved for deliberate user-initiated transitions.
3. **Token Single Source of Truth**: First-party CSS variables live in `web/src/theme*.css` and synchronize one-way to companion first-party consoles (such as Server Console) via read-only release snapshots.

---

## 2. Typography Hierarchy (6-Step Scale)

Every page and overlay shares one unified system sans stack (`-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif`) and six strict typographic roles:

| Token | Spec | Usage |
| --- | --- | --- |
| `--t-display` | `600 24px / 1.3` | Primary page `<h1>` titles |
| `--t-title` | `600 17px / 1.35` | Section `<h2>` headings & modal headers |
| `--t-sub` | `600 14.5px / 1.4` | Card titles, stream headlines, module headings |
| `--t-body` | `400 13.5px / 1.55` | Standard body prose, descriptions, form controls |
| `--t-meta` | `400 12px / 1.5` | Secondary metadata, timestamps, hostnames, captions |
| `--t-micro` | `600 11px / 1.2` | Group headers, uppercase tags, compact status pills |

---

## 3. Universal Dynamic Numeric & Text Anti-Jitter Law

UI components whose numbers, labels, font metrics, or active states can change dynamically **must never cause sibling elements or columns to shift, wrap, or jitter**—regardless of where they appear (navigation bars, cards, tables, counters, telemetry dashboards, timers, pagination, tabs, or modals):

1. **Tabular Numerals Everywhere Dynamic**: Apply `font-variant-numeric: tabular-nums` to every counter, badge, timestamp, percentage, telemetry metric, rank, and vertically aligned numeric column so digit changes (`1` vs `8`, `0` vs `9`) preserve identical horizontal rhythm.
2. **Digit-Capacity Reservation**: Reserve realistic minimum width (`min-width` in `ch` or `px`, e.g., at least 2–3 digits for count pills, fixed width for `MM/DD HH:mm` timestamps and `100%` gauges) so value transitions (`9 -> 10`, `99 -> 100`, `4 -> 16`) never stagger adjacent items or break vertical alignment.
3. **Zero Weight/Family Reflow on State Change**: Hover, focus, selected, and active states must **never** shift layout width by jumping `font-weight` (e.g., `400 -> 700`) or swapping font families inline. Use color, background fill, border accent, or `::after` underline indicators instead.
4. **Explicit Overflow & Locale Bounds**: Single-line dynamic labels must enforce `min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;`; multi-line previews must set deterministic `line-clamp` and aspect ratios so CJK/Latin/numeric mixes or font loading never trigger Cumulative Layout Shift (CLS).
5. **Layout-Agnostic Scope**: Encode anti-jitter safeguards on reusable numeric, badge, metric, and interactive primitives rather than one ephemeral container so future UI layouts inherit them automatically.

---

## 4. Zero-Shift Shell, Frameless Frosted Topbar & Independent Scrolling

- **Cross-Route Shell Stability (`0 px` displacement)**: `html { scrollbar-gutter: stable; scroll-padding-top: 80px; }`, identical container width (`--page`), and fixed topbar height (`64px`) ensure zero horizontal or vertical jump across routes.
- **Frameless Frosted Sticky Topbar**: Top navigation stays pinned at `position: sticky; top: 0; z-index: 40;` with translucent Gaussian blur (`backdrop-filter: saturate(180%) blur(...)`) and remains **shadow-free and borderless** across all routes and scroll positions.
- **Universal Zero-Scrollbar Rule (First-Party Apps)**: All self-developed first-party web surfaces hide native scrollbars (`scrollbar-width: none; -ms-overflow-style: none;` and `::-webkit-scrollbar { display: none; }`) while preserving smooth wheel/touch scrolling and `overscroll-behavior: contain`. Never override upstream third-party apps.
- **Strict Independent Multi-Pane Scrolling (Desktop `>= 801px`)**: Navigation rails and content canvases operate as independent scroll containers (`overscroll-behavior: contain`). Scrolling the primary feed never moves or nudges the navigation rail; the rail preserves and restores its exact `scrollTop` across route transitions and in-place refreshes.
- **Zero Navigation Duplication**: Do not repeat top-bar logo home triggers as separate pinned buttons in a side rail, and do not duplicate external service links inside sub-overlays when they already exist in dedicated navigation modules.

---

## 5. Strict 3-Tier Modal System & Mandatory Red Danger Gate

All dialogs share `border-radius: 18px`, `padding: 20px 24px 22px`, `#FFFFFF` surface, `1px solid rgba(23,56,46,0.18)` border, frosted backdrop (`blur(6px)`), and a unified `.cap` header with circular close button.

| Tier | Class & Width | Usage |
| --- | --- | --- |
| **Small** | `.modal-sm` (`400px`) | Login/Register, identity menu, single confirmation prompts |
| **Medium** | `.modal-md` (`600px`) | Module & capability switches, quick add forms |
| **Large** | `.modal-lg` (`900px`) | Domain app-card grids (inside dedicated `.appCardScroll`), live operational panels |
| **Danger** | `.modal-sm.modal-danger` (`400px`) | **Mandatory gate for every permanent / irreversible deletion** — red warning header, explicit consequence banner, safe Cancel default, and red destructive confirm button |

---

## 6. Reversible Soft-Delete Lifecycle (Undo First, Permanent Delete Second)

Deleting a module, domain, or sub-plugin in first-party UI follows a strict two-stage safety contract:

1. **In-Place Soft-Delete (`×`)**: Moves the removed item to the **end of its hierarchy level**, records its exact `originalIndex`, dims its border and text to muted grey, and shows a top-right **`↺` Restore** icon. Clicking **`↺`** immediately restores the item **back to its exact original index**. Outside edit mode, soft-deleted items stay out of active navigation.
2. **Trash Review & Permanent Deletion (Settings Recycle Bin)**: Users can inspect all soft-deleted entries, **Undo / Restore (`↺`)** back to original position, or trigger **Permanent Delete**, which **always** requires `.modal-sm.modal-danger` red warning confirmation.

---

## 7. Modular Hierarchy, Interaction & Ergonomics Contracts

- **Three-Class Module Governance (`Foundation` / `Universal` / `Custom`) & Hover Tooltips**:
  - **Foundation Modules (`基础模块`)**: Marked with a `基础` badge, visible to all signed-in users and every deployer, and **locked against unmounting or soft-deletion** at the outer group frame; **internal sub-modules remain decoupled and freely replaceable** (e.g., Ops Console, Network Panel, Host Panel can each be swapped independently without modifying console code).
  - **Universal Modules (`通用模块`)**: Marked with a `通用` badge, visible to all signed-in users, and freely mountable, reorderable, extensible, and soft-deletable via the two-stage Recycle Bin lifecycle (e.g., Domain Intelligence, Multi-Entry Agents).
  - **Custom Modules (`自定义模块`)**: Marked with a `自定义` badge and scoped strictly to bound, authorized accounts (hidden from everyone else—for example, Family workspaces visible only to authorized family members, or incubating Personal Projects visible only to the owner, with incubating children explicitly tagged `孵化中`).
  - **Instant Hover Explanations**: Hovering or focusing any module class badge (`基础` / `通用` / `自定义`) reveals a clear, unclipped tooltip explaining who can see that module class and whether its frame or children can be modified.
- **Decoupled Ops & Native Tool Surfaces (Zero Redundant Windows)**: The Ops Console focuses strictly on host overview (including multi-host tunnel health), project entrypoints, cross-project AI model routing/usage statistics, storage lifecycle, and diagnostics. Replaceable network-kernel dashboards (e.g., MetaCubeXD) and multi-entry agent surfaces (agent runtime & handoff ledger) mount as independent sub-modules rather than being duplicated inside the console.
- **Provider-Capability-Driven Domain Modules**: A top-level Domain module wraps concrete domains, and different domains may use different upstream architectures (e.g., `AIHOT` supports `hot`, `apps`, `admin`, `flywheel`; a pure RSS/static source may only expose `hot` and `apps`). Inline quick-chips render strictly from the intersection of **(a) capabilities declared by the domain's provider** and **(b) user preferences**.
- **Strict Hierarchical Navigation (Zero Sibling Leakage)**: If a navigation group exposes sibling options `[A, B, C, D]`, opening `D` must never repeat buttons or links to `A`, `B`, or `C` inside `D`'s content view or modal.
- **Strict Two-Level Comment Threading & Persistent Reactions**: Direct post comments form main floors (`parent_id = NULL`); replying to any main floor or sub-floor attaches as a single indented sub-floor under that same main-floor root (`parent_id = root_id`) with collapse/expand for `>2` sub-replies and persistent server-side `reply_reactions`.
- **Optical Alignment, Layout Symmetry & Cross-Device Ergonomics**:
  - Maintain generous internal breathing room in inputs and buttons, strictly left-aligned icons and labels in every menu/popover (never push icons right with `margin-left: auto`), and balanced multi-column grid symmetry with zero orphan trailing voids across Desktop (`>=1061px`), Laptop (`<=740px` height), Tablet (`801px–1060px`), and Mobile (`<=800px`, `44px` minimum touch targets, `16px` input font size to prevent iOS Safari zoom).
  - Multi-image readers support mouse left-button drag, touch swipe, on-screen arrows, and keyboard `ArrowLeft`/`ArrowRight` uniformly, with full keyboard focus (`Tab`, `Enter`, `Escape`) and visible `:focus-visible` rings.
  - All linked first-party apps authenticate against one unified Super Agent identity authority (`account_key`) with self-service credential updates and centralized cross-site access approval (`app_access_requests` / `app_access_grants`).

---

## 8. Self-Explanatory Clarity & Three-Tier Theme Incubation

- **Self-Explanatory Page Clarity Contract**: Every operational or workflow view (Multi-Entry Continuity, Host Overview, Source Flywheel) must include: (1) a plain-language 1-sentence Purpose Banner; (2) a concise visual workflow strip (`Step 1 -> Step 2 -> Step 3`) where applicable; (3) human-readable status pills, local wall-clock timezone, and explicit next-step actions (e.g., one-click copy of a handoff resume prompt).
- **Three-Tier Theme Incubation (Single Source of Truth per Theme)**:
  1. **Production (`/`)**: Stable release served to everyday visitors; never overwritten without explicit owner approval.
  2. **Candidate (`/candidate/`)**: Actively refined next-generation theme promoted from multi-style exploration.
  3. **Multi-Style Exploration Workbench (`/foresight/`)**: Rapid orthogonal prototypes for horizontal comparison.
  - **Single-Source Rule**: Once a theme direction is promoted from `/foresight/` into `/candidate/`, both MUST point to the **exact same single deployment**—never maintain parallel "experimental" and "candidate" copies.

---

## Review Triggers

Revisit and evolve this contract (via `Observe -> Propose -> Ratify -> Verify`) whenever:
1. A new candidate theme is promoted to Production and supersedes token values or shell geometry;
2. Core browser/CSS standards (`anchor positioning`, `view transitions`, native `<dialog>` enhancements, or W3C Design Tokens) enable deleting custom layout JavaScript;
3. Real-browser audits across Desktop, Tablet, or Mobile expose recurring layout jitter, accessibility failures, or navigation friction.
