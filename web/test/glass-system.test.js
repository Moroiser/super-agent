import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("Gaussian Glass has one canonical token namespace and one blur radius", () => {
  const theme = read("src/theme.css");
  const portal = read("src/portal.css");
  const immersive = read("src/immersive.css");
  const styles = read("src/styles.css");
  const all = [theme, portal, immersive, styles].join("\n");

  assert.match(theme, /--glass-blur:\s*24px;/);
  assert.match(portal, /backdrop-filter:\s*blur\(var\(--glass-blur\)\)/);
  assert.doesNotMatch(all, /--liquid-glass-/);
  assert.doesNotMatch(all, /--glass-[^\s:;]*sheen|--glass-(?:saturate|contrast|brightness|immersive-blur)/);
  assert.doesNotMatch(portal, /\.liquid-glass-dynamic/);

  const definitions = new Set([...all.matchAll(/(--glass-[\w-]+)\s*:/g)].map((match) => match[1]));
  const references = new Set([...all.matchAll(/var\((--glass-[\w-]+)/g)].map((match) => match[1]));
  const unused = [...definitions].filter((name) => !references.has(name)).sort();
  assert.deepEqual(unused, []);
});

test("modal backdrop is a dimming layer, not a full-screen glass surface", () => {
  const portal = read("src/portal.css");
  const styles = read("src/styles.css");
  const combined = [styles, portal].join("\n");
  const modalBlocks = [...combined.matchAll(/\.modal::backdrop\s*\{([\s\S]*?)\}/g)].map((match) => match[1]);

  assert.equal(modalBlocks.length, 1);
  assert.doesNotMatch(modalBlocks[0], /backdrop-filter/);
  assert.match(modalBlocks[0], /background:/);
});

test("immersive tone detection carries only the dark-light decision", () => {
  const chrome = read("src/components/ImmersiveChrome.jsx");

  assert.doesNotMatch(chrome, /variation/);
  assert.doesNotMatch(chrome, /rgb:/);
  assert.doesNotMatch(chrome, /\.rgb\b/);
  assert.doesNotMatch(chrome, /240\)/);
  assert.match(chrome, /TONE_SAMPLE_INTERVAL_MS\s*=\s*1000/);
  assert.match(chrome, /return \{ dark:/);
});

test("legacy dynamic liquid-glass runtime is fully removed", () => {
  const main = read("src/main.jsx");
  const legacyPath = path.join(root, "src/components/LiquidGlassDynamics.jsx");

  assert.equal(fs.existsSync(legacyPath), false);
  assert.doesNotMatch(main, /LiquidGlassDynamics/);
});
