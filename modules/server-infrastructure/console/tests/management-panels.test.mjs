import test from "node:test";
import assert from "node:assert/strict";
import {attachLifecycle} from "../static/lifecycle.js";
import {attachAgentManagement} from "../static/agents.js";

function element() {
  const listeners=new Map();
  return {innerHTML:"",textContent:"",className:"",dataset:{},
    listeners, addEventListener(k,f){listeners.set(k,f)}, removeEventListener(k,f){if(listeners.get(k)===f)listeners.delete(k)},
    querySelectorAll(){return []}, append(...children){this.children=children},replaceChildren(...children){this.children=children}};
}
function fixture(ids) {
  const nodes=Object.fromEntries(ids.map(id=>[id,element()]));
  return {nodes,document:{querySelector(id){return nodes[id]||null},createElement:element}};
}
test("lifecycle uses explicit storage guard, native rules, and caller loader",async()=>{
  const {nodes,document}=fixture(["#lifecycleUpdated","#lifecycleDiskOverview","#lifecycleRules"]);
  const panel=attachLifecycle(document,{load:async()=>({has_overrides:false,
    storage:{root_total_bytes:60*2**30,root_used_bytes:47*2**30,root_free_bytes:11*2**30},
    items:[{id:"guard",label:"Native cache",management:"Docker",editable:false,defaults:{trigger_free_gib:12},fields:{}},
      {id:"x",label:"<cache>",editable:true,effective:{days:3},fields:{days:{type:"integer",label:"Days",min:1,max:30}}}]}),
    storageGuardId:"guard"});
  await panel.refresh();
  assert.match(nodes["#lifecycleDiskOverview"].innerHTML,/81\.0%/);
  assert.match(nodes["#lifecycleDiskOverview"].innerHTML,/可用空间偏低/);
  assert.match(nodes["#lifecycleRules"].innerHTML,/&lt;cache&gt;/);
  assert.match(nodes["#lifecycleRules"].innerHTML,/只读/);
  assert.match(nodes["#lifecycleRules"].innerHTML,/value="3"/);
  panel.dispose();
  assert.equal(nodes["#lifecycleRules"].listeners.size,0);
});
test("agent rendering uses caller service identity and read-only loader",async()=>{
  const {nodes,document}=fixture(["#agentServiceState","#agentUpdated","#agentRuntime"]);
  const panel=attachAgentManagement(document,{serviceId:"other-agent",load:async()=>({system:{services:[
    {id:"other-agent",active_state:"active",unit:"test.service",visibility:"loopback"}]}})});
  await panel.refresh();
  assert.equal(nodes["#agentServiceState"].textContent,"运行中");
  assert.equal(nodes["#agentRuntime"].children[0].children[1].textContent,"test.service");
  assert.equal(nodes["#agentRuntime"].children[1].children[1].textContent,"仅本机访问");
});
test("agent failure is generic and never assumes a private gateway",async()=>{
  const {nodes,document}=fixture(["#agentServiceState","#agentUpdated","#agentRuntime"]);
  const panel=attachAgentManagement(document,{serviceId:"fixture",load:async()=>{throw Error("network")},failureHint:"Check service"});
  await panel.refresh();
  assert.equal(nodes["#agentServiceState"].textContent,"读取失败");
  assert.equal(nodes["#agentRuntime"].children[0].children[1].textContent,"Check service");
});

test("only enabled fields reach the instance update callback and reset requires confirmation",async()=>{
  const {nodes,document}=fixture(["#lifecycleUpdated","#lifecycleDiskOverview","#lifecycleRules"]);
  const fields=[{dataset:{key:"days"},type:"number",value:"7",disabled:false},
    {dataset:{key:"fixed"},type:"number",value:"99",disabled:true}];
  const classes=new Set(), calls=[];
  const card={dataset:{id:"fixture"},classList:{contains:k=>classes.has(k),add:k=>classes.add(k),remove:k=>classes.delete(k)},
    querySelectorAll(){return fields},setAttribute(){},removeAttribute(){}};
  const empty={items:[]};
  let approved=false;
  const panel=attachLifecycle(document,{load:async()=>empty,update:async(id,patch)=>{calls.push([id,patch]);return empty},
    reset:async id=>{calls.push(["reset",id]);return empty},confirmReset:()=>approved});
  const click=nodes["#lifecycleRules"].listeners.get("click");
  const event=key=>({target:{closest:s=>s===".lifecycle-card"?card:s===key?{}:null}});
  click(event("[data-save]"));
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls,[["fixture",{days:7}]]);
  assert.equal(fields[1].disabled,true);
  click(event("[data-reset]"));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.length,1);
  approved=true;click(event("[data-reset]"));
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls[1],["reset","fixture"]);
  panel.dispose();
});
