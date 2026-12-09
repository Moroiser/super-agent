import test from "node:test";
import assert from "node:assert/strict";
import {renderEntrypointsHtml,attachEntrypoints} from "../static/entrypoints.js";

test("retains configured group order, labels, native sign-in and copy destination",()=>{
  const html=renderEntrypointsHtml({entries:[
    {group:"第一组",label:"<测试>",kind:"工具",role:"native",audience:"owner",available:true,openable:true,url:"https://example.org/",login_url:"https://example.org/login"},
    {group:"第二组",label:"未启用",available:false,openable:true,url:"https://example.org/other"},
  ]});
  assert.ok(html.indexOf("第一组")<html.indexOf("第二组"));
  assert.match(html,/&lt;测试&gt;/);
  assert.match(html,/原生面板/);
  assert.match(html,/entry-access is-owner/);
  assert.match(html,/href="https:\/\/example.org\/login"/);
  assert.match(html,/data-copy="https:\/\/example.org\/"/);
  assert.match(html,/待启用：https:\/\/example.org\/other/);
  assert.equal((html.match(/data-copy=/g)||[]).length,1);
});
test("renders empty state and refuses executable link schemes",()=>{
  assert.match(renderEntrypointsHtml({entries:[]}),/暂无入口/);
  const html=renderEntrypointsHtml({entries:[{group:"g",label:"bad",available:true,openable:true,url:"https://example.org",login_url:"javascript:alert(1)"}]});
  assert.doesNotMatch(html,/href=/);
  assert.match(html,/data-copy="https:\/\/example.org"/);
});
test("refreshes from caller loader and escapes errors",async()=>{
  const root={innerHTML:"",addEventListener(){},removeEventListener(){}};
  let fail=false;
  const panel=attachEntrypoints(root,async()=>{if(fail)throw Error("<failure>");return {entries:[]};});
  await panel.refresh();
  assert.match(root.innerHTML,/暂无入口/);
  fail=true;await panel.refresh();
  assert.match(root.innerHTML,/读取失败：&lt;failure&gt;/);
  panel.dispose();
});

test("preserves native relative sign-in routes",()=>{
  const html=renderEntrypointsHtml({entries:[{group:"g",label:"Native panel",available:true,openable:true,url:"https://example.org",login_url:"/native-login"}]});
  assert.match(html,/href="\/native-login"/);
});
