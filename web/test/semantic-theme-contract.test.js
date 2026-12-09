import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/theme-variants.css", import.meta.url), "utf8");
const section = css.split("/* Unified first-party component roles")[1] || "";

test("ported field menus use the same paper menu surface as account popovers", () => {
  assert.ok(section, "semantic component contract must live in the authoritative theme file");
  assert.match(section, /\.floating-popover-panel\.vertical-menu-panel/);
  assert.match(section, /\.vertical-menu-panel/);
  assert.match(section, /\.vertical-menu-panel a\[aria-current="page"\]/);
  assert.match(section, /background:var\(--t-paper\)/);
  assert.match(section, /background:var\(--t-selected\)/);
});

test("first-party neutral links are readable controls, not legacy dark voxel keys", () => {
  assert.match(section, /\.main-content \.studio-button\.secondary/);
  assert.match(section, /background:var\(--t-muted-surface\)/);
  assert.match(section, /color:var\(--t-ink\)/);
  assert.match(section, /border:1px solid var\(--t-border\)/);
});

test("popover rows use one canonical menu-height token", () => {
  assert.match(section, /--sa-menu-row-size:38px/);
  assert.match(section, /min-height:var\(--sa-menu-row-size\)/);
  assert.doesNotMatch(css, /--sa-popover-row-size/);
});

test("main, nested and account navigation have distinct stable semantic levels", () => {
  assert.match(section, /\.main-content \.page-nav \.tabs/);
  assert.match(section, /\.admin-page \.governance-toolbar \.tabs/);
  assert.match(css, /\.account-page \.page-nav \.tabs button\.selected/);
});

test("shared paper design covers native-shell-free pages and has keyboard focus", () => {
  assert.match(section, /\.main-content \.hot-control-page \.page-section-surface/);
  assert.match(section, /\.main-content \.post-view \.post-actions button/);
  assert.match(section, /:focus-visible/);
  assert.doesNotMatch(section, /!important/);
  assert.doesNotMatch(section, /\biframe\b/);
});
