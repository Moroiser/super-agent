# GitHub Profile & Repository README Craft Playbook

- **Layer**: L3 (Living Editorial Playbook)
- **Verified**: 2026-12-26
- **Review-After-Days**: 90

> **Living Playbook** — Distilled from high-star open-source maintainers and viral developer repositories (`Anthony Fu`, `Sindre Sorhus`, `Simon Willison`, `Vercel`, `shadcn/ui`, `Linear`, and leading bilingual AI engineering repos). Continuously refined whenever stronger visual or editorial patterns emerge.

---

## 1. Core Principles (Why Top Repos Feel Effortless)

1. **Digital Restraint over Badge Clutter**: Skip vanity profile-view counters, animated streak flames, rainbow language pie charts, and 15-badge walls. Let clean typography, active repositories, and crisp architecture diagrams carry authority.
2. **Inverted Pyramid (30-Second Above-the-Fold Hook)**: A visitor — human or AI agent — should grasp *what this is, why it endures, and how to enter* in under 30 seconds:
   - Signature Hero Card (`1280×360` SVG identity banner, kept visually consistent across the Morois repository family)
   - One-line language switcher (`简体中文 · English`)
   - Razor-sharp value proposition (1–2 sentences)
   - Visual architecture proof or quick-start path (for project repos)
3. **Theme Parity**: Prefer clean SVG banners, native Markdown typography, `<details>` progressive disclosure, and `<picture>` (`prefers-color-scheme`) over raw screenshots with clashing backgrounds so Light and Dark modes look equally composed.
4. **Progressive Disclosure**: Treat `README.md` as an executive foyer and routing map — never a 10,000-word dump. Deep protocols, ADRs, and design charters live in `docs/` and link cleanly from the README.

---

## 2. Non-Redundant Bilingual Architecture (Zero Overlap Rule)

A common mistake in bilingual repositories and GitHub profiles is stacking an English section (e.g., `### Notes`) and a Chinese section (e.g., `### 关于这里`) back-to-back inside the same `README.md`. That creates two structural flaws:
- **Redundancy & Visual Fatigue**: The exact same points appear twice in one scroll.
- **Browser Auto-Translate Collisions**: Readers with browser translation enabled see awkward machine-translated duplicates (e.g., `Notes` → `注释` colliding right next to `关于这里`, or English insider terms like `Frontier models` turning into puzzling `Frontier 模型`).

### Standard Morois Pattern
- **Project Repositories** (`super-agent`, `monte-carlo-transport`, etc.): Default `README.md` in crisp, global English for GitHub discovery + full idiomatic Chinese twin in `README.zh-CN.md`, linked at the very top via `English · 简体中文`.
- **Personal Profile Repository** (`Moroiser/Moroiser`): Default `README.md` in a single, cohesive, high-craft voice (with at most one brief untranslated epigraph line) + full English/Chinese twin in a sibling file (`README.en.md` / `README.zh-CN.md`), linked cleanly at the top. **Never repeat the same section in two languages back-to-back.**

---

## 3. Anti-Jargon & Enduring Voice Standard

- **Ban Alien Insider Shorthand in Top-Level Copy**: Replace ambiguous English buzzwords like `"Frontier models"` with clear, timeless language (`新一代大模型` / `each new generation of AI models`).
- **Canonical Voice Benchmark (Verified 2026-12-18)**: Maintain a poised, literary, effortless tone — confident without boasting, inviting without begging (*"疏朗倜傥、举重若轻、言有尽而意无穷"*). Never sound eager for stars or stiff like a corporate brochure; let solid architecture and quiet craft speak for themselves (reference benchmark: the streamlined `Moroiser/Moroiser` profile copy).
- **Understated Confidence ("举重若轻，藏锋于拙")**:
  - Never beg for stars or shout *"Follow me for awesome stuff!"*.
  - Convey quiet, long-term craftsmanship: projects here target structural layers that *compound* as models improve rather than brittle prompts or static encyclopedic dumps that next quarter's release replaces.
  - Welcome both human engineers and visiting AI agents naturally through clean structure, verifiable upstream citations, and living maintenance.
- **Grounded Citations Only**: When citing industry initiatives, papers, standards, or upstream projects, verify primary sources directly and format citations cleanly without cluttering the narrative flow.

---

## 4. Evolution Checklist (Before Updating Any Public README)

- [ ] Does the hero banner match the Morois visual identity family (`1280×360` precision SVG)?
- [ ] Is there **zero section overlap** between languages?
- [ ] Are there **zero untranslated/confusing buzzwords** (no `"Frontier"` ambush)?
- [ ] Does the prose read calmly, concisely, and naturally without hollow superlatives?
- [ ] Does `ops/audit-public-boundary.py` pass with `0` private leaks?
- [ ] Remember: pushing refined docs to `main` does **not** trigger a GitHub Release unless explicitly approved.

---

## Review Triggers

Revisit this playbook whenever:
1. GitHub Markdown rendering, dark/light `<picture>` support, or profile discovery conventions evolve;
2. A new companion repository joins the `super-agent` ecosystem and tests the bilingual layout checklist.
