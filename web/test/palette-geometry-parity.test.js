import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const get=p=>readFileSync(new URL("../src/"+p,import.meta.url),"utf8");
const css=get("theme-variants.css");
test("unified studio theme owns shared page spacing, masonry and admin layout rules",()=>{
 for(const target of [
  ".app-body:not(.native-open) .main-content",
  ".feed-page .masonry",
  ".main-content .admin-page .admin-workspace > .admin-panel.governance-center",
  ".main-content .account-page .account-settings-page.account-surface",
  ".main-content .messages-page .chat-layout",
  ".main-content .account-page .wallet-layout",
 ]) assert.ok(css.includes("html[data-super-agent-theme] "+target),target);
 assert.doesNotMatch(css,/html\[data-super-agent-theme="studio"\] \.feed-page \.masonry/);
 assert.doesNotMatch(css,/html\[data-super-agent-theme="studio"\] \.main-content \.admin-page/);
});
test("studio palette block specifies colors only and not geometry",()=>{
 const block=css.match(/html\[data-super-agent-theme="studio"\]\s*\{([^}]+)\}/)?.[1];
 assert.ok(block,"studio block");
 for(const token of ["--t-radius","--t-card-radius","--t-shadow","--sa-page-gap"])
  assert.ok(!block.includes(token+":"),"studio overrides "+token);
 assert.match(css,/html\[data-super-agent-theme\]\s*\{[^}]*--t-radius:var\(--sa-control-radius\)/s);
 assert.match(css,/html\[data-super-agent-theme\]\s*\{[^}]*--t-shadow:none/s);
});
test("field menus have a content-readable minimum separate from trigger width",()=>{
 const vert=get("components/VerticalMenu.jsx");
 const community=get("components/CommunityMenu.jsx");
 const popup=get("components/FloatingPopover.jsx");
 assert.match(vert,/minPanelWidth=\{(?:180|192)\}/);
 assert.match(community,/minPanelWidth=\{(?:180|192)\}/);
 assert.match(popup,/minPanelWidth = 0/);
 assert.match(popup,/Math\.max\(triggerRect\.width, minPanelWidth\)/);
});

test("community editorial feed keeps spacious desktop rhythm and readable mobile cards",()=>{
 const feed = css.match(/html\[data-super-agent-theme\] \.feed-page \.masonry\s*\{([^}]+)\}/)?.[1];
 assert.ok(feed,"one shared editorial feed geometry owner");
 for(const value of ["--masonry-min-column-width:var(--sa-feed-column-min)","--masonry-max-columns:5","--masonry-row-gap:var(--sa-feed-row-gap)","column-gap:var(--sa-feed-column-gap)"])
   assert.ok(feed.includes(value),"missing "+value);
 for(const value of ["--sa-feed-column-min:280px","--sa-feed-column-gap:24px","--sa-feed-row-gap:18px"])
   assert.ok(css.includes(value),"missing "+value);
 assert.match(css,/@media\s*\(max-width:\s*720px\)\s*\{[^}]*html\[data-super-agent-theme\] \.feed-page \.masonry\s*\{[^}]*--masonry-min-column-width:168px;[^}]*--masonry-max-columns:2;/s);
});
