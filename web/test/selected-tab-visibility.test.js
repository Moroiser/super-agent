import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../src/components/ui.jsx",import.meta.url),"utf8");
const tabs=source.split("export function Tabs(")[1]?.split("export function MediaBadge(")[0] || "";
test("active tab is aligned inside its own overflow scroller on direct links",()=>{
 assert.match(tabs,/const tabsRef = useRef\(null\)/);
 assert.match(tabs,/const active = root\.querySelector\('\[data-state="on"\]'\)/);
 assert.match(tabs,/root\.scrollLeft \+=/);
 assert.match(tabs,/ref=\{tabsRef\}/);
});
test("active tab is realigned when value or viewport changes",()=>{
 assert.match(tabs,/useLayoutEffect\(\(\) => \{/);
 assert.match(tabs,/\[value\]/);
 assert.match(tabs,/window\.addEventListener\("resize", align\)/);
 assert.match(tabs,/window\.removeEventListener\("resize", align\)/);
});
