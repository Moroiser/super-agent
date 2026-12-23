# Super Agent UI Design System & Interaction Charter

> **Living Charter** — This document defines the canonical typography scale, dynamic layout-stability invariants, modal hierarchy, reversible soft-delete contract, and self-explanatory page patterns for Super Agent UI implementations. Every rule is written at the **principle & component-class level** so it survives complete layout redesigns (even if any single widget such as a sidebar is later replaced or removed).

---

## 1. Typography Hierarchy (6-Step Scale)

Every page and overlay shares one unified system sans stack (`-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif`) and six strict roles:

| Token | Spec | Usage |
| --- | --- | --- |
| `--t-display` | `600 24px / 1.3` | Primary page `<h1>` titles |
| `--t-title` | `600 17px / 1.35` | Section `<h2>` headings & modal headers |
| `--t-sub` | `600 14.5px / 1.4` | Card titles, stream headlines, module headings |
| `--t-body` | `400 13.5px / 1.55` | Standard body prose, descriptions, form controls |
| `--t-meta` | `400 12px / 1.5` | Secondary metadata, timestamps, hostnames, captions |
| `--t-micro` | `600 11px / 1.2` | Group headers, uppercase tags, compact status pills |

---

## 2. Dynamic Numeric & Text Layout Stability (Universal Anti-Jitter Law)

UI components whose numbers, labels, font metrics, or active states can change dynamically **must never cause sibling elements or columns to shift, wrap, or jitter** — regardless of where they appear (navigation bars, cards, tables, counters, telemetry dashboards, timers, pagination, tabs, or modals):

1. **Tabular Numerals Everywhere Dynamic**: Apply `font-variant-numeric: tabular-nums` to every counter, badge, timestamp, percentage, telemetry metric, rank, and vertically aligned numeric column so digit changes (`1` vs `8`, `0` vs `9`) preserve identical horizontal rhythm.
2. **Digit-Capacity Reservation**: Reserve realistic minimum width (`min-width` in `ch` or `px`, e.g., at least 2–3 digits for count pills, fixed width for `MM/DD HH:mm` timestamps and `100%` gauges) so value transitions (`9 → 10`, `99 → 100`, `4 → 16`) never stagger adjacent items or break vertical alignment.
3. **Zero Weight/Family Reflow on State Change**: Hover, focus, selected, and active states must **never** shift layout width by jumping `font-weight` (e.g., `400 → 700`) or swapping font families inline. Use color, background fill, border accent, or `::after` indicators instead.
4. **Explicit Overflow & Locale Bounds**: Single-line dynamic labels must enforce `min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;`; multi-line previews must set deterministic `line-clamp` and aspect ratios so CJK/Latin/numeric mixes or font loading never trigger Cumulative Layout Shift (CLS).
5. **Layout-Agnostic Scope**: Never hard-code anti-jitter safeguards to a single ephemeral container; encode them on reusable numeric, badge, metric, and interactive primitives so future UI themes inherit them automatically.

---

## 3. Zero-Shift App Shell & Independent Multi-Pane Scrolling

- **Cross-Route Shell Stability (`0 px` displacement)**:
  - `html { scrollbar-gutter: stable; scroll-padding-top: 80px; }` prevents viewport jump between short and tall pages.
  - Page container width (`--page`) and top header height (`64px`) remain identical across all routes.
- **Motionless Top Bar + Independent Canvas Scrolling**:
  - The top app header (`#bar`) remains pinned at `position: sticky; top: 0; z-index: 40;` with a subtle translucent frosted backdrop, so scrolling primary content never pulls navigation offscreen.
  - Secondary navigation rails anchor cleanly right beneath the fixed header (`top: 80px; max-height: calc(100dvh - 96px); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none;`), scrolling independently without chaining into the primary canvas and preserving their exact `scrollTop` across route switches and in-place refreshes.

---

## 4. Strict 3-Tier Modal System + Mandatory Red Danger Confirmation

All dialogs share `border-radius: 18px`, `padding: 20px 24px 22px`, `#FFFFFF` surface, `1px solid rgba(23,56,46,0.18)` border, frosted backdrop (`blur(6px)`), and a unified `.cap` header with circular close button.

| Tier | Class & Width | Usage |
| --- | --- | --- |
| **Small** | `.modal-sm` (`400px`) | Login/Register, identity menu, single confirmation prompts |
| **Medium** | `.modal-md` (`600px`) | Module & capability switches, quick add forms |
| **Large** | `.modal-lg` (`900px`) | Domain app-card grids (wrapped in dedicated `.appCardScroll`), live operational panels (Host Overview, Continuity, Flywheel) |
| **Danger** | `.modal-sm.modal-danger` (`400px`) | **Mandatory gate for every permanent / irreversible deletion** — red warning header, explicit consequence notice, safe Cancel default, and red destructive confirm button |

---

## 5. Reversible Soft-Delete Lifecycle (Undo First, Permanent Delete Second)

Deleting a module, domain, or sub-plugin inside the UI follows a strict two-stage safety flow:

1. **In-Place Soft-Delete (`×`)**:
   - Moves the removed item to the **end of its hierarchy level**, records its exact `originalIndex`, dims its border and text to muted grey, and displays a **`↺` Restore icon** in the top-right corner.
   - Clicking **`↺`** immediately restores the item **back to its exact original index** (not appended at the bottom).
   - Outside edit mode, soft-deleted items stay out of active navigation.
2. **Trash Review & Permanent Deletion (Settings → `已移出模块（回收站）`)**:
   - Users can inspect all soft-deleted entries in Settings, either **Undo / Restore (`↺ 撤回恢复`)** or choose **Permanent Delete (`彻底删除`)**.
   - Permanent Delete **always** triggers `.modal-sm.modal-danger` with a red warning before erasing custom definitions or permanently removing entries.

---

## 6. Provider-Capability-Driven Domain Modules

- A top-level **Domain** module wraps concrete domains (e.g., Nuclear, Fusion, BNCT, Finance, Game), and each concrete domain wraps its own capabilities.
- **Different domains may use different upstream architectures** (e.g., `AIHOT` as the reference provider offers `hot`, `apps`, `admin`, `flywheel`; a pure RSS or static provider may only offer `hot` and `apps` with no admin panel).
- The UI renders inline quick-chips (`应用`, `后台`, `飞轮`) strictly from the intersection of **(a) capabilities declared by that domain's provider** and **(b) the user's per-domain preferences**.

---

## 7. Self-Explanatory Page Clarity Contract

Every operational or workflow view (such as Multi-Entry Continuity, Host Overview, and Source Flywheel) MUST include:
1. A plain-language **1-sentence Purpose Banner** explaining what the view does and why it is useful;
2. A concise **visual workflow strip** (`Step 1 → Step 2 → Step 3`) where applicable;
3. Human-readable status pills, local wall-clock timezone (`Asia/Shanghai` for Chinese workspace deployments), and explicit next-step actions (e.g., one-click copy of a handoff resume prompt) instead of raw internal jargon.


## 6. Three-Tier Theme Incubation & Modern Shell Craft Laws

*Verified: 2026-12-22*

### 6.1 Three-Tier Theme Lifecycle (Single Source of Truth per Theme)

All Super Agent visual evolution follows a strict three-tier incubation model mirroring our project incubation lifecycle:

1. **Production (`/`)**: The stable public release served to everyday visitors; never overwritten without explicit owner approval.
2. **Candidate (`/candidate/`)**: The actively refined next-generation theme promoted from multi-style exploration.
3. **Multi-Style Exploration Workbench (`/foresight/`)**: Orthogonal multi-direction prototypes generated rapidly for horizontal comparison.

**Single-Source Rule**: Once a theme direction is promoted from the Multi-Style Exploration Workbench into Candidate, both `/candidate/` and its card in `/foresight/` MUST point to the **exact same single deployment**. Never maintain parallel "experimental" and "candidate" copies of the same theme.

### 6.2 Universal Zero-Scrollbar Law (First-Party Apps)

All self-developed first-party web surfaces MUST hide native browser scrollbars (`scrollbar-width: none; -ms-overflow-style: none;` and `::-webkit-scrollbar { display: none; }`) while preserving smooth wheel/touch scrolling and `overscroll-behavior: contain`. Never override third-party/upstream native applications.

### 6.3 Frameless Frosted Sticky Topbar & Strict Independent Dual-Pane Scrolling

- **Topbar**: Fixed/sticky top navigation uses a translucent frosted Gaussian blur (`backdrop-filter: saturate(180%) blur(...)`) and MUST remain strictly **shadow-free and borderless** across all routes and scroll positions (never toggle drop-shadows or bottom lines on scroll or tab switch).
- **Strict Dual-Pane Isolation (Desktop `>= 801px`)**: Left modular navigation rail and right content canvas MUST be two independent `100dvh` scroll containers (`overflow-y: auto; overscroll-behavior: contain`). Scrolling the right pane all the way to the footer MUST NEVER pull or nudge the left rail, and scrolling the left rail MUST NEVER move the right pane.
- **Zero Navigation Duplication**: Do not repeat top-bar logo home triggers as separate pinned buttons in the left rail, and do not duplicate external service links inside sub-overlays when they already exist in dedicated sidebar modules.

### 6.4 Optical Alignment, Input Breathing Room & Zero Legacy UI Mixing

- Every text input pill, modal close button, and action bar MUST maintain generous internal horizontal/vertical breathing room (zero cursor-to-border collision) and optical centerline alignment across sibling controls.
- Avoid mixing legacy UI styles across linked first-party surfaces; all first-party consoles and portals inherit synchronized design tokens and follow the same zero-scrollbar and frosted topbar craft rules.


### 6.5 Strict Hierarchical Navigation (Zero Sibling Leakage)

- If a navigation group or row exposes sibling options `[A, B, C, D]`, opening `D` MUST NOT repeat buttons or links to `A`, `B`, or `C` inside `D`'s content view or modal. Every action belongs cleanly to its own hierarchy level.

### 6.6 Strict Two-Level Comment Threading & Persistent Reactions

- Direct comments on a post form **main floors** (`parent_id = NULL`).
- Replying to a main floor OR any sub-floor reply ALWAYS attaches as a **sub-floor** directly under the same main-floor root (`parent_id = root_id`), indented visually beneath it with collapse/expand for threads with `>2` sub-replies.
- Comment likes persist server-side in `reply_reactions` with per-user toggle state and accurate counts.

### 6.7 Cross-Device Ergonomics & Gesture Parity

- All first-party apps MUST adapt cleanly across Desktop (`>=1061px`), Laptop (`<=740px` height), iPad/Tablet (`801px–1060px` & portrait), and Mobile (`<=800px` with safe-area insets and `16px` input text to prevent iOS Safari auto-zoom).
- Multi-image readers MUST support **mouse left-button drag**, **touch swipe**, **on-screen arrows**, and **keyboard `ArrowLeft`/`ArrowRight`** uniformly.


### 6.8 Multi-Section Layout Symmetry & Unified Identity Boundary

- **Balanced Multi-Section Grids**: Multi-panel views (such as 3D portraits, dashboards, and split workspaces) MUST balance row/column heights cleanly so no tall column creates a large empty void beside a shorter sibling card and no trailing card hangs as an unbalanced orphan across Desktop, Tablet, and Mobile viewports.
- **Uniform List & Menu Alignment**: Every navigation menu, popover, and modal list MUST keep icons and text strictly left-aligned with consistent spacing (never push icons right with `margin-left: auto`).
- **Unified Cross-Site Account & Access Approval**: All linked first-party sites/projects authenticate against the single Super Agent identity authority (`account_key`). Users can self-service update their login name and password directly from any linked app (synced via authenticated SSO bridge), and cross-site project access requests flow through one canonical approval pipeline (`app_access_requests` / `app_access_grants`).
