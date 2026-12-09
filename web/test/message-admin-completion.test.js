import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const get=f=>readFileSync(new URL("../src/"+f,import.meta.url),"utf8");
const messages=get("features/Messages.jsx"),css=get("theme-variants.css");
const block=css.split("/* First-party management and messaging closure")[1]||"";
test("mobile messages switch between inbox and conversation",()=>{
 assert.match(messages,/chat-layout.*has-current/);
 assert.match(messages,/chat-back/);
 assert.match(messages,/返回会话列表/);
 assert.match(block,/\.chat-layout\.has-current \.chat-list/);
 assert.match(block,/\.chat-layout:not\(\.has-current\) \.chat-thread/);
 assert.match(block,/max-width:720px/);
});
test("messages constrain desktop width and wrap long messages",()=>{
 assert.match(block,/max-width:1280px/);
 assert.match(block,/overflow-wrap:anywhere/);
 assert.match(block,/min-height:0/);
});
test("admin user table scrolls locally and rows remain flat",()=>{
 assert.match(block,/\.admin-users \.table-scroll/);
 assert.match(block,/\.admin-users tbody td/);
 assert.match(block,/\.operations-grid/);
 assert.doesNotMatch(block,/!important/);
 assert.doesNotMatch(block,/\biframe\b/);
});
