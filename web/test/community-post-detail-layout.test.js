import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const theme = readFileSync(new URL("../src/theme-variants.css", import.meta.url), "utf8");
const layout = readFileSync(new URL("../src/portal.css", import.meta.url), "utf8");

test("post detail receives its own wide dialog sizing rather than generic 460px modal", () => {
  const rule = theme.match(/html\[data-super-agent-theme\] \.modal\.post-view\s*\{([^}]+)\}/)?.[1];
  assert.ok(rule, "the themed post detail should own a first-party dialog sizing rule");
  assert.match(rule, /width:\s*min\(1040px,\s*calc\(100vw - 24px\)\)/);
  assert.match(rule, /padding:\s*0\s*;/);
  assert.match(layout, /grid-template-columns:\s*minmax\(0,\s*1\.15fr\) minmax\(360px,\s*0\.85fr\)/);
});

test("post detail keeps a full viewport single-column dialog on phones", () => {
  assert.match(theme, /@media\s*\(max-width:\s*720px\)\s*\{\s*html\[data-super-agent-theme\] \.modal\.post-view\s*\{[^}]*width:\s*100vw\s*;[^}]*height:\s*100dvh\s*;/s);
});
