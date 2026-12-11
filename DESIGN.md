# DESIGN.md — Super Agent `studio` Design System

- **Tier**: 1 (Visual & Interaction Contract)
- **Verified**: 2026-12-11
- **Review-After-Days**: 90

Super Agent uses **one unified light workspace design system (`studio`)** across all first-party shells (Core Portal, Field Pack directories, shared `hot-tracker-kit` dashboards, and the Portable Server Console). Third-party native applications retain their own upstream UIs—Super Agent never injects CSS overrides into external software.

Research, upstream references, and browser checks live in [the design knowledge base](docs/DESIGN-AND-QUALITY-BASIS.md).

---

## 1. Visual Principles

1. **Calm, High-Contrast Editorial Clarity**: White canvas and surfaces use spacing, hairline separators, and deep ink to express structure. Pale neutral fills distinguish supporting regions and reserve media space.
2. **Restrained Functional Accent**: Cobalt identifies primary actions, active navigation, and focus. A small blue rule frames compact page headings. Text and semantic status colors retain their own contrast roles. Feed covers remain still, with motion reserved for user-initiated details and playback.
3. **Information Density with Breathing Room**: Compact headings and bounded media leave room for actual content. Both sites use the same white navigation bar, fixed control geometry, and the same favicon source. Selection uses paint and reserves its geometry. Keep metadata close to the task it supports.
4. **Zero Layout Thrash & Accessible Controls**: Full keyboard navigation (`Tab`, `Enter`, `Escape`), visible `:focus-visible` rings, `44px` minimum touch targets on mobile viewports, and zero horizontal overflow from `375px` to `1440px+`.

---

## 2. Canonical Token Reference

Shared CSS variables live in `web/src/theme.css` and `web/src/theme-variants.css`. The Core Portal and deployed Server Console share the white canvas, stable navigation geometry and compact heading treatments from `web/src/portal-light.css`. Portal-only media and account effects remain scoped to the portal.

| Token Role | Reference Value | Usage |
| --- | --- | --- |
| `--bg` / Canvas | `#f6f7f9` | Page backdrop |
| `--surface` / Card | `#ffffff` | Primary cards, popovers, modals |
| `--surface-subtle` | `#f1f5f9` | Secondary badges, hover backgrounds, code pills |
| `--text` / Primary Ink | `#0f172a` | Headings, body copy, primary labels |
| `--text-muted` | `#475569` | Secondary descriptions, timestamps, captions |
| `--border` | `#e2e8f0` | Hairline dividers and card outlines |
| `--accent` | `#2563eb` | Active tabs, primary buttons, links, focus outlines |
| `--ok` / `--warn` / `--err` | `#0f766e` / `#b45309` / `#be123c` | Semantic runtime health states only |

---

## 3. Navigation & Shell Boundaries

- **Top Navigation Island**: Houses the brand mark, Community entrypoint, enabled Field Pack menus (hidden automatically in Core-only mode), Applications directory, and account/session trigger.
- **Native App & Intelligence Engine Boundary**: Clicking an external native application or configured native HOT engine opens or navigates cleanly to its own origin—first-party navigation chrome does not attempt to iframe or skin external tools.
- **Portable Console (`modules/server-infrastructure/console/`)**: Renders as a zero-dependency standalone HTML/CSS/JS shell sharing the same calm light visual grammar, placing **ANECA Engineering Continuity** front-and-center above runtime service telemetry.

---

## Review Triggers

Revisit this design specification whenever:
1. A formal dark-mode token set is requested and verified end-to-end across Core and standalone shells;
2. Core navigation structure adds persistent sidebar or multi-workspace switching primitives.
