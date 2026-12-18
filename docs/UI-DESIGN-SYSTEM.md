# UI Component Library & Interaction Charter (`studio`)

> A living, enforceable design contract for Super Agent portals, modular sidebars, overlays, and operational dashboards. Every page and interactive control follows these exact tokens and interaction laws so interfaces never drift into ad-hoc styles.

---

## 1. Typography Scale (6 Strict Steps)

Every heading, body block, card, and badge MUST map to one of six semantic steps (never invent arbitrary intermediate pixel sizes):

| Token | Spec (`weight size/line-height`) | Usage |
|---|---|---|
| `--t-display` | `600 24px / 1.3` | Primary page `h1` across all views (`#modules`, `#inbox`, `#server`, `#handoff`, `#hot`) |
| `--t-title` | `600 17px / 1.35` | Modal titles (`.cap h2`) and major section headings (`h2`) |
| `--t-sub` | `600 14.5px / 1.4` | Card titles, feed post headlines, navigation items (`500` weight for nav) |
| `--t-body` | `400 13.5px / 1.55` | Standard prose, inputs, controls (`500` for interactive buttons/rows) |
| `--t-meta` | `400 12px / 1.5` | Card descriptions, secondary metadata, timestamps, helper copy |
| `--t-micro` | `600 11px / 1.2` | Section labels, status chips, type tags (`letter-spacing: 0.04em`) |

---

## 2. Numeric Badges & Equal-Width Alignment

- Every numeric badge or count pill in a vertical list (e.g., `应用 16` vs. `应用 4`) **MUST**:
  1. Set `font-variant-numeric: tabular-nums;`
  2. Reserve fixed width for at least **two digits** (`min-width: 52px; justify-content: center;`) so stacked rows align cleanly on a vertical grid regardless of whether the count is `1`, `4`, or `16`.

---

## 3. Zero-Shift Shell & Independent Dual-Pane Scrolling

- **0 px Cross-Route Layout Shift**:
  - `html { scrollbar-gutter: stable; }` prevents horizontal jump between tall and short pages.
  - Top header container width (`--page`), height (`64px`), and bottom margin (`16px`) stay identical across all routes.
  - Active navigation links use color + underline indicator (`::after`), **never** a heavier `font-weight` that widens text and shifts neighbors.
- **Independent Left/Right Scrolling + Scroll Persistence**:
  - Left modular rail uses `position: sticky; max-height: calc(100dvh - 32px); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none;` (hidden scrollbar, zero ugly middle divider bar).
  - Scrolling the main right canvas never moves the left rail, and scrolling the left rail never chains into the main page.
  - The left rail persists and synchronously restores its exact `scrollTop` across route transitions and in-place refreshes.

---

## 4. Strict 3-Tier Modal System + Mandatory Red Danger Confirmation

All dialogs share `border-radius: 18px`, `padding: 20px 24px 22px`, `#FFFFFF` surface, `1px solid rgba(23,56,46,0.18)` border, frosted backdrop (`blur(6px)`), and a unified `.cap` header with circular close button.

| Tier | Class & Width | Intended Use |
|---|---|---|
| **Small** | `.modal-sm` (`400px`) | Login/Register, account menu, concise confirmations |
| **Medium** | `.modal-md` (`600px`) | Structured configuration panels (module/plugin toggle switches) |
| **Large** | `.modal-lg` (`900px`, `max-height: 86dvh`) | Multi-column card grids (Domain Apps overlay), live operational panels (Host Overview, Continuity, Flywheel) |
| **Danger** | `.modal-sm.modal-danger` (`400px`) | **Mandatory gate for every permanent / irreversible deletion** — red warning header, explicit consequence notice, safe Cancel default, and red destructive confirm button |

---

## 5. Reversible Soft-Delete Lifecycle (Undo First, Permanent Delete Second)

Deleting a module, domain, or sub-plugin inside the UI follows a strict two-stage safety flow:

1. **In-Place Soft-Delete (`×`)**:
   - Moves the removed item to the **end of its hierarchy level**, records its exact `originalIndex`, dims its border and text to muted grey, and replaces `×` with a **`↺` Restore icon** in the top-right corner.
   - Clicking **`↺`** immediately restores the item **back to its original position** (not appended at the bottom).
   - Outside edit mode, soft-deleted items stay hidden from the active sidebar.
2. **Trash Review & Permanent Deletion (Settings → `已删除模块`)**:
   - Users can inspect all soft-deleted entries in Settings, either **Undo / Restore (`↺ 撤回恢复`)** or choose **Permanent Delete (`彻底删除`)**.
   - Permanent Delete **always** triggers `.modal-sm.modal-danger` with a red warning before erasing custom definitions or permanently removing entries.

---

## 6. Provider-Capability-Driven Domain Modules

- A top-level **Domain** module wraps concrete domains (e.g., Nuclear, Fusion, BNCT, Finance, Game), and each concrete domain wraps its own capabilities.
- **Different domains may use different upstream architectures** (e.g., `AIHOT` as the reference provider offers `hot`, `apps`, `admin`, `flywheel`; a pure RSS or static provider may only offer `hot` and `apps` with no admin panel).
- The UI renders inline quick-chips (`应用`, `后台`, `飞轮`) strictly from the intersection of **(a) capabilities declared by that domain's provider** and **(b) the user's per-domain sidebar preferences**.

---

## 7. Self-Explanatory Page Clarity Contract

Every operational or workflow view (such as Multi-Entry Continuity, Host Overview, and Source Flywheel) MUST include:
1. A plain-language **1-sentence Purpose Banner** explaining what the view does and why it is useful;
2. A concise **visual workflow strip** (`Step 1 → Step 2 → Step 3`) where applicable;
3. Human-readable status pills and explicit next-step actions (e.g., one-click copy of a handoff resume prompt) instead of raw internal jargon.
