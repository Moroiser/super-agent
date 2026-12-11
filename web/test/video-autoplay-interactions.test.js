import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8");

test("feed video tiles keep a poster or paused first frame until the detail is opened", () => {
  const source = read("../src/features/Post.jsx");
  const cards = source.slice(source.indexOf("function DeferredVideo"), source.indexOf("function DetailVideoPlayer"));
  assert.doesNotMatch(cards, /onPointerEnter|onPointerLeave|\.play\(|autoPlay|previewing/);
  assert.match(cards, /className="feed-video-poster"/);
  assert.match(cards, /preload="metadata"/);
  assert.doesNotMatch(read("../src/theme-variants.css"), /ds-cover-glint|--feed-ambient-image/);
});

test("post detail videos auto-play with smart muted fallback pill and keyboard controls", () => {
  const post = read("../src/features/Post.jsx");
  assert.match(post, /function DetailVideoPlayer/);
  assert.match(post, /await vid\.play\(\)/);
  assert.match(post, /prefers-reduced-motion: reduce/);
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

test("opening media retains the card origin for intentional detail transitions", () => {
  const post = read("../src/features/Post.jsx");
  const transition = read("../src/lib/media-transition.js");
  assert.match(post, /captureCardOrigin/);
  assert.match(post, /consumeCardOrigin/);
  assert.match(post, /post-photo-zoom-bar/);
  assert.match(transition, /export function captureCardOrigin/);
});

test("community uses one compact feed while retaining navigation and store controls", () => {
  const feed = read("../src/features/Feed.jsx");
  const community = read("../src/components/CommunityMenu.jsx");
  const account = read("../src/features/Account.jsx");
  const post = read("../src/features/Post.jsx");
  assert.match(feed, /section className="feed-grid" aria-label="动态列表"/);
  assert.doesNotMatch(feed, /sa_feed_view|feed-view-switcher|feed-cinema-track|feed-hero-bento/);
  assert.doesNotMatch(post.slice(post.indexOf("export function PostCard"), post.indexOf("function DetailVideoPlayer")), /mediaRatio|onRatio/);
  assert.match(community, /公共社区/);
  assert.match(community, /自建社区/);
  assert.match(account, /store-hero/);
  assert.match(account, /store-product-stage/);
});
