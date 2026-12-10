import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = (path) => readFileSync(new URL("../src/" + path,import.meta.url),"utf8");
test("Community modes are in the shared topbar popover and not duplicated in Feed",()=>{
 const main=src("main.jsx"), menu=src("components/CommunityMenu.jsx"), feed=src("features/Feed.jsx");
 assert.match(main,/CommunityMenu/);
 assert.match(menu,/FloatingPopover/);
 for (const name of ["Public Community", "Community"]) assert.ok(menu.includes(name));
 assert.doesNotMatch(main,/className="community-switch"/);
 for(const label of ["最新","热门","关注"])assert.ok(menu.includes(label));
 assert.match(menu,/requireUser\(navigate\)/);
 assert.match(main,/visibleRoute\.params\.get\("sort"\)/);
 assert.match(main,/<Feed requestedSort=\{feedSort\}/);
 assert.doesNotMatch(feed + menu,/location\.search/);
 assert.doesNotMatch(feed,/<Tabs/);
 assert.match(main,/item.key === "onlineProjects" \? \(isZh \? "应用" : "Apps"\)/);
});
