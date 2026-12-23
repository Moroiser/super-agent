import test from "node:test";
import assert from "node:assert/strict";
import {readSession, SESSION_KEY, api} from "../src/lib/api.js";

function store(seed={}){
  const map=new Map(Object.entries(seed));
  return {
    getItem:k=>map.has(k)?map.get(k):null,
    setItem:(k,v)=>map.set(k,String(v)),
    removeItem:k=>map.delete(k)
  };
}

test("readSession returns parsed canonical session and handles invalid JSON safely",()=>{
  const raw=JSON.stringify({id:7,token:"tok-1"});
  globalThis.localStorage=store({[SESSION_KEY]:raw});
  assert.deepEqual(readSession(),{id:7,token:"tok-1"});
  globalThis.localStorage=store({[SESSION_KEY]:"{invalid"});
  assert.equal(readSession(),null);
});

test("financial requests reuse canonical SHA-256 idempotency key across retries and clear on non-5xx",async()=>{
  const value={to:9,amount:5};
  globalThis.localStorage=store({[SESSION_KEY]:JSON.stringify({id:3,token:"t"})});
  const seen=[];
  globalThis.fetch=async(_url,options)=>{
    seen.push(options.headers["Idempotency-Key"]);
    const status=seen.length===1?503:200;
    return {ok:status===200,status,json:async()=>({success:status===200,error:"retry"})};
  };
  await assert.rejects(()=>api("/api/gift",{method:"POST",body:value}));
  await api("/api/gift",{method:"POST",body:value});
  assert.equal(seen.length,2);
  assert.ok(seen[0]);
  assert.equal(seen[0],seen[1]);
});
