import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const source=(p)=>readFileSync(new URL("../src/"+p,import.meta.url),"utf8");

test("medium viewports keep a bounded scrollable nav rail separate from fixed actions",()=>{
 const css=source("portal.css");
 assert.match(css,/@media\s*\(min-width:\s*921px\)\s*and\s*\(max-width:\s*1280px\)/);
 assert.match(css,/\.portal-navigation-island\s*\{[^}]*flex:1 1 auto/);
 assert.match(css,/\.portal-nav\s*\{[^}]*overflow-x:auto/);
 assert.match(css,/\.portal-nav\s*\{[^}]*min-width:0/);
});
test("guest auth gate uses the same real favicon as the portal, not a letter tile",()=>{
 const ui=source("components/ui.jsx");
 assert.match(ui,/className="auth-gate-brand"/);
 assert.match(ui,/favicon\.svg/);
 assert.doesNotMatch(ui,/<span className="seal">M<\/span>/);
});
test("post detail back action has exactly one framed control, no header chrome",()=>{
 const css=source("theme-variants.css");
 assert.match(css,/\.modal\.post-view > header\s*\{[^}]*background:transparent;[^}]*border:0;/);
 assert.match(css,/\.modal\.post-view > header \.modal-return\s*\{[^}]*border:1px solid var\(--t-border\)/);
});
test("comparison bar and multi-theme picker remain retired from production shell",()=>{
 const sourceText=source("components/ThemePreview.jsx");
 const mainText=source("main.jsx");
 assert.match(sourceText,/DEFAULT_THEME = "studio"/);
 assert.doesNotMatch(mainText,/<ThemePreview\s*\/>|<ThemePicker\s*\/>/);
});
test("detail gallery supports finger gestures and keyboard navigation including expanded image",()=>{
 const post=source("features/Post.jsx");
 assert.match(post,/swipeDirection/);
 assert.match(post,/onTouchStart=\{startSwipe\}/);
 assert.match(post,/onTouchEnd=\{endSwipe\}/);
 assert.match(post,/onKeyDown=\{handleGalleryKeyDown\}/);
 assert.match(post,/post-photo-viewer-controls/);
});
test("draft video has a local preview player and cleans blob URLs on replacement",()=>{
 const feed=source("features/Feed.jsx");
 assert.match(feed,/URL\.createObjectURL/);
 assert.match(feed,/URL\.revokeObjectURL/);
 assert.match(feed,/onChange=\{\(event\) => setSelectedVideo/);
 assert.match(feed,/compose-video-preview/);
});
test("medium nav uses compact domain widths so every item is fully legible",()=>{
 const css=source("theme-variants.css");
 assert.match(css,/@media\s*\(min-width:921px\)\s*and\s*\(max-width:1280px\)/);
 assert.match(css,/\.vertical-menu:not\(\.community-menu\) > \.floating-popover-trigger\s*\{[^}]*width:66px/);
 assert.match(css,/\.community-menu > \.floating-popover-trigger\s*\{[^}]*width:94px/);
});
test("detail gallery and author controls take semantic night palette, never gray voxel borders",()=>{
 const css=source("theme-variants.css");
 assert.match(css,/\.modal\.post-view \.gallery-controls\s*\{[^}]*border:1px solid var\(--t-border\)/);
 assert.match(css,/\.modal\.post-view :is\([^)]*\.detail-copy/);
 assert.match(css,/\.modal\.post-view \.conversation-footer \.post-actions button\s*\{[^}]*color:var\(--t-muted\)/);
});

test("mobile primary navigation uses compact content widths without changing popover content width",()=>{
 const css=source("theme-variants.css");
 const vertical=source("components/VerticalMenu.jsx");
 const community=source("components/CommunityMenu.jsx");
 assert.match(css,/@media\s*\(max-width:750px\)\s*\{\s*\.portal-navigation-island \.vertical-menu > \.floating-popover-trigger\s*\{[^}]*width:auto;min-width:74px;/s);
 assert.match(css,/@media\s*\(max-width:750px\)[\s\S]*?\.portal-navigation-island \.community-menu > \.floating-popover-trigger\s*\{[^}]*width:auto;min-width:108px;/s);
 assert.match(vertical,/minPanelWidth=\{180\}/);
 assert.match(community,/minPanelWidth=\{180\}/);
});
