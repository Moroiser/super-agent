import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=readFileSync(new URL("../src/features/Account.jsx",import.meta.url),"utf8");
const part=src.split("export default function Account(")[1]?.split("const storeTabs")[0]||"";
test("private account category navigation is only shown to authenticated identities",()=>{
 assert.match(part,/session\?\.token && \(/);
 assert.match(part,/<PageNav>/);
 assert.match(part,/<Tabs items=\{tabs\}/);
});
test("account content still flows through the existing AuthGate and retains deep-link tab",()=>{
 assert.match(part,/<AuthGate key=\{session\?\.id\}>/);
 assert.match(part,/activeTab === "settings"/);
 assert.match(part,/route\("\/account\?tab=" \+ v\)/);
});
