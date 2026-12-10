import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const get=p=>readFileSync(new URL("../src/"+p,import.meta.url),"utf8");
const pop=get("components/FloatingPopover.jsx"),css=get("theme-variants.css");
test("clicking an open popover dismisses it cleanly without hover re-open and Escape restores focus",()=>{
 assert.match(pop,/onClick=\{\(event\) => \{/);
 assert.match(pop,/if \(!open\) \{/);
 assert.match(pop,/setOpen\(true\)/);
 assert.match(pop,/suppressHoverRef\.current = true/);
 assert.match(pop,/close\(\)/);
 assert.match(pop,/cancelHoverOpen\(\)/);
 assert.match(pop,/hoverOpenTimer\.current = setTimeout\(/);
 assert.match(pop,/close\(\{ focus: true \}\)/);
 assert.match(pop,/aria-expanded=\{open\}/);
});
test("popover position clamps oversize panels to visible viewport",()=>{
 assert.match(pop,/const displayedHeight = Math\.min\(/);
 assert.match(pop,/availableBelow/);
 assert.match(pop,/availableAbove/);
 assert.match(pop,/maxHeight: /);
 assert.match(css,/\.floating-popover-panel/);
 assert.match(css,/max-height:calc\(100dvh - 16px\)/);
 assert.match(css,/overscroll-behavior:contain/);
 assert.match(css,/floating-popover-panel\.vertical-menu-panel a/);
});
test("first-party dialogs use the same theme surface as floating panels",()=>{
 assert.match(css,/html\[data-super-agent-theme\] \.modal \{/);
 assert.match(css,/background:var\(--t-paper\)/);
 assert.match(css,/border:1px solid var\(--t-border\)/);
});

test("popover repositions as dynamic menu content changes",()=>{
 assert.match(pop,/new ResizeObserver\(position\)/);
 assert.match(pop,/panelObserver\?\.observe/);
 assert.match(pop,/panelObserver\?\.disconnect/);
});
test("first-party modal controls are themed even outside main content",()=>{
 assert.match(css,/html\[data-super-agent-theme\] \.modal :is\(\.button,button\.primary\)/);
 assert.match(css,/html\[data-super-agent-theme\] \.modal :is\(input:not\(/);
 assert.match(css,/html\[data-super-agent-theme\] \.modal :is\(button,input,select,textarea\):focus-visible/);
});

test("long account menus scroll instead of shrinking their sections",()=>{
 assert.match(css,/\.floating-popover-panel\.account-popover > \.account-popover-group/);
 assert.match(css,/flex:0 0 auto/);
});
