import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const style = readFileSync(new URL("../src/theme-variants.css", import.meta.url), "utf8");

test("account, admin, post dialog and domain popovers are covered by single studio layer", () => {
  assert.match(style, /\.main-content \.account-page \.account-surface/);
  assert.match(style, /\.main-content \.admin-page \.admin-panel/);
  assert.match(style, /\.modal\.post-view \.gallery-controls/);
  assert.match(style, /\.floating-popover-panel\.vertical-menu-panel/);
  assert.doesNotMatch(style, /!important/);
});
