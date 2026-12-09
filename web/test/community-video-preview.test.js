import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8");

test("deferred video shows stable fallback until a decoded frame exists", () => {
  const source = read("../src/features/Post.jsx");
  const component = source.match(/function DeferredVideo\([\s\S]*?\n}\n\nfunction FeedImage/)?.[0];
  assert.ok(component, "DeferredVideo component must exist");
  assert.match(component, /feed-video-inner/);
  assert.match(component, /className="feed-video-placeholder"/);
  assert.match(component, /const isReady = ready && !failed/);
  assert.match(component, /!isReady &&/);
  assert.match(component, /onLoadedData=\{\(\) => setReady\(true\)\}/);
});

test("a video load error retains the fallback instead of an endless loading animation", () => {
  const source = read("../src/features/Post.jsx");
  const styles = read("../src/portal.css");
  assert.match(source, /onError=\{\(\) => setFailed\(true\)\}/);
  assert.match(source, /near && !failed/);
  assert.match(styles, /\.feed-video-inner::before\s*\{[^}]*animation:\s*none/s);
});
