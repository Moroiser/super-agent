import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read=(relative)=>readFileSync(new URL("../src/"+relative,import.meta.url),"utf8");
const vertical=read("components/VerticalMenu.jsx");
const account=read("components/AccountMenu.jsx");
const community=read("components/CommunityMenu.jsx");
const popup=read("components/FloatingPopover.jsx");
const variants=read("theme-variants.css");

test("account and field navigation use one hover, exit, click and keyboard interaction engine",()=>{
  assert.match(vertical, /<FloatingPopover[\s\S]*?role="menu"/);
  assert.match(account, /<FloatingPopover/);
  assert.match(popup, /hover = true/);
  assert.match(popup, /hoverOpenTimer\.current = setTimeout\([\s\S]*?setOpen\(true\)[\s\S]*?130\)/);
  assert.match(popup, /closeTimer\.current = setTimeout\(\(\) => setOpen\(false\), 140\)/);
  assert.match(popup, /onPointerEnter=\{cancelClose\}/);
  assert.match(popup, /onPointerLeave=\{closeFromHover\}/);
});

test("domain and community menus stay readable independently of short trigger labels",()=>{
  assert.match(vertical, /matchTriggerWidth/);
  assert.match(community, /matchTriggerWidth/);
  assert.match(vertical, /minPanelWidth=\{180\}/);
  assert.match(community, /minPanelWidth=\{180\}/);
  assert.match(popup, /Math\.max\(triggerRect\.width, minPanelWidth\)/);
  assert.match(popup, /width: Math\.round\(measuredWidth\) \+ "px"/);
  assert.match(variants, /--sa-popover-account-width:216px/);
  assert.doesNotMatch(variants, /--sa-popover-menu-width/);
});

test("account and domain menu items share one token-driven appearance and hover/selection behavior",()=>{
  assert.match(vertical, /studio-menu-action/);
  assert.match(community, /studio-menu-action/);
  assert.match(account, /studio-menu-action/);
  assert.match(account, /role="menu"/);
  assert.match(account, /role="menuitem"/);
  assert.match(variants, /\.floating-popover-panel\.vertical-menu-panel a\s*\{[^}]*overflow-wrap:anywhere/s);
  assert.match(variants, /\.floating-popover-panel\.account-popover \.studio-menu-action:hover[\s\S]*?\.floating-popover-panel\.vertical-menu-panel a:hover/);
});
