import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const src = path.resolve(import.meta.dirname, "../src");
const main = fs.readFileSync(path.join(src, "main.jsx"), "utf8");
const studio = fs.readFileSync(path.join(src, "theme-variants.css"), "utf8");

test("Super Agent imports clean studio theme stylesheets in canonical cascade order", () => {
  const imports = ["theme.css", "styles.css", "portal.css", "immersive.css", "theme-variants.css"];
  const positions = imports.map((name) => main.indexOf('import "./' + name + '";'));
  assert.ok(positions.every((pos) => pos >= 0));
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
});

test("single studio theme serves first-party UI cleanly without legacy hard-coded colors", () => {
  for (const term of ["--color-canvas", "--color-surface", "--color-accent", ".portal-navigation-island", ".admin-card", ".account-card", ".main-content", ".site-footer"]) {
    assert.ok(studio.includes(term), "missing shared token " + term);
  }
  assert.ok(studio.includes("Embedded upstream workbench remains untouched."));
  assert.ok(studio.includes("prefers-reduced-motion"));
  assert.doesNotMatch(studio, /#2c1d14|#7b6754|#c7c7c7|#2e7d32|#ffffa0/i);
  assert.doesNotMatch(studio, /body:has\(> \.topbar\)/);
});

test("canonical semantic type, spacing and control scale live in theme-variants.css", () => {
  for (const token of ["--ds-title-page:clamp(", "--ds-title-section:1.125rem", "--text-body:14px",
    "--ds-text-label:var(--text-sm)", "--ds-text-caption:var(--text-xs)",
    "--ds-panel-padding:16px", "--ds-control-main:2.75rem", "--ds-control-sub:2.75rem", "--ds-media-ratio:16 / 9"]) {
    assert.ok(studio.includes(token), "missing canonical scale " + token);
  }
});

test("domain dropdown follows its visible navigation trigger and wraps instead of clipping labels", () => {
  const popover = fs.readFileSync(path.join(src, "components/FloatingPopover.jsx"), "utf8");
  const vertical = fs.readFileSync(path.join(src, "components/VerticalMenu.jsx"), "utf8");
  assert.match(popover, /const measuredWidth = matchTriggerWidth/);
  assert.match(vertical, /matchTriggerWidth/);
  assert.match(studio, /\.floating-popover-panel\.vertical-menu-panel\s*\{[^}]*min-width:0;/s);
  assert.match(studio, /overflow-wrap:anywhere/);
});
