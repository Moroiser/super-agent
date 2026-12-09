import test from "node:test";
import assert from "node:assert/strict";
import {readSession, SESSION_KEY, LEGACY_SESSION_KEY, api} from "../src/lib/api.js";
function store(seed={}) {
  const values=new Map(Object.entries(seed));
  return {
    getItem:k=>values.get(k)??null,
    setItem:(k,v)=>values.set(k,String(v)),
    removeItem:k=>values.delete(k),
    keys:()=>[...values.keys()],
  };
}
test("existing login survives rename without requiring reauthentication",()=>{
  const old=JSON.stringify({id:13,token:"test-token"});
  globalThis.localStorage=store({[LEGACY_SESSION_KEY]:old});
  assert.equal(readSession().id,13);
  assert.equal(localStorage.getItem(SESSION_KEY),old);
  assert.equal(localStorage.getItem(LEGACY_SESSION_KEY),null);
});
test("already migrated session always wins over legacy key",()=>{
  globalThis.localStorage=store({
    [SESSION_KEY]:JSON.stringify({id:77,token:"new"}),
    [LEGACY_SESSION_KEY]:JSON.stringify({id:4,token:"old"})
  });
  assert.equal(readSession().id,77);
});
test("pending money-affecting requests keep the original idempotency key",async()=>{
  const session={id:3,token:"test"};
  const path="/api/v2/gift",value={gift:1};
  const oldKey=LEGACY_SESSION_KEY+".pending.3:"+path+":"+JSON.stringify(value);
  globalThis.localStorage=store({
    [SESSION_KEY]:JSON.stringify(session),
    [oldKey]:"same-original-request"
  });
  globalThis.fetch=async(_url,init)=>{
    assert.equal(init.headers["Idempotency-Key"],"same-original-request");
    return {ok:true,status:200,json:async()=>({success:true})};
  };
  await api(path,{method:"POST",body:value});
  assert.equal(localStorage.getItem(oldKey),null);
});

test("new idempotency storage keys never expose the request body or route", async () => {
  const session = { id: 3, token: "test" };
  const path = "/api/v2/admin/mail";
  const body = { title: "private subject", content: "private message body" };
  globalThis.localStorage = store({ [SESSION_KEY]: JSON.stringify(session) });
  const keys = [];
  globalThis.fetch = async (_url, init) => {
    keys.push(init.headers["Idempotency-Key"]);
    return { ok: false, status: 500, json: async () => ({ success: false, error: "temporary failure" }) };
  };
  await assert.rejects(api(path, { method: "POST", body }));
  const pending = localStorage.keys().filter((key) => key.startsWith(SESSION_KEY + ".pending."));
  assert.equal(pending.length, 1);
  assert.doesNotMatch(pending[0], /private subject|private message body|admin\/mail/);
  await assert.rejects(api(path, { method: "POST", body }));
  assert.equal(keys[0], keys[1]);
});
