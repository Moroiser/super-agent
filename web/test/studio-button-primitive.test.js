import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const src = new URL("../src/", import.meta.url);
const theme = readFileSync(new URL("theme-variants.css", src), "utf8");
const button = readFileSync(new URL("components/ui.jsx", src), "utf8");

test("one native button primitive is reused by React Button with flat studio styles", () => {
  assert.match(button, /className=\{\`button studio-button \$\{secondary \? "secondary" : "primary"\}/);
  assert.match(theme, /\.studio-button\s*\{/);
  assert.match(theme, /--t-shadow:none/);
});
