import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8");

test("feed video cards support hover-intent muted autoplay preview with progress bar and reduced-motion guard", () => {
  const post = read("../src/features/Post.jsx");
  assert.match(post, /onPointerEnter=/);
  assert.match(post, /onPointerLeave=/);
  assert.match(post, /prefers-reduced-motion: reduce/);
  assert.match(post, /feed-video-progress/);
  assert.match(post, /vid\.muted = true/);
  assert.match(post, /vid\.loop = true/);
});

test("post detail videos auto-play with smart muted fallback pill and keyboard controls", () => {
  const post = read("../src/features/Post.jsx");
  assert.match(post, /function DetailVideoPlayer/);
  assert.match(post, /autoPlay/);
  assert.match(post, /detail-unmute-pill/);
  assert.match(post, /gallery-dots/);
  assert.match(post, /detail-heart-burst/);
});

test("portal polish keeps floating scroll controls hidden on native embedded sections", () => {
  const main = read("../src/main.jsx");
  const polish = read("../src/components/PortalPolish.jsx");
  assert.match(main, /<PortalPolish hideFloating=\{view\.type === "native-section" \|\| view\.type === "workbench"\}/);
  assert.match(polish, /sa-scroll-progress/);
  assert.match(polish, /sa-back-to-top/);
  assert.match(polish, /prefers-reduced-motion: reduce/);
});
