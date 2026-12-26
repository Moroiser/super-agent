import test from "node:test";
import assert from "node:assert/strict";
import { createPublicKey, verify } from "node:crypto";
import { nativeRoutes } from "../src/native-projects.js";
import { listGrantedApps, parseAccessCatalog } from "../src/access.js";
import { oidcRoutes } from "../src/oidc.js";

const origin = "https:" + "//client.example";
function setup(t) {
  const old = process.env.SUPER_AGENT_ACCESS_CATALOG_JSON;
  process.env.SUPER_AGENT_ACCESS_CATALOG_JSON = JSON.stringify([{ id: "gallery", requiresFamily: true, familyDefault: true }]);
  t.after(() => {
    if (old === undefined) delete process.env.SUPER_AGENT_ACCESS_CATALOG_JSON;
    else process.env.SUPER_AGENT_ACCESS_CATALOG_JSON = old;
  });
  const handlers = {};
  const router = {
    get: (path, ...args) => { handlers[path] = args.at(-1); },
    post: (path, ...args) => { handlers[path] = args.at(-1); },
  };
  const person = { id: 3, account_key: "member", is_family: 1, role: "user" };
  const grant = { status: "revoked", updated_at: "stamp" };
  const db = { get: sql => sql.includes("app_access_grants") ? grant : person, run() {}, audit() {} };
  const res = { status(n) { this.code = n; return this; }, json(obj) { this.value = obj; },
    set() { return this; }, sendStatus(n) { this.code = n; } };
  return { handlers, router, db, person, grant, res };
}

test("catalog drops untrusted launch schemes and embedded credentials", () => {
  for (const url of ["javascript:void(0)", "https:"+"//me@client.example",origin+"/?k=private"]) {
    assert.equal(parseAccessCatalog(JSON.stringify([{id:"demo",launchUrl:url}]))[0].launchUrl,undefined);
  }
});

test("revoked native applications deny seats, renewal and existing proxy sessions", t => {
  const { handlers, router, db, person, grant, res } = setup(t);
  nativeRoutes(router, db, null, null, false, db, { demo: { accessId:"gallery" } });
  const req = { params: {project:"demo"}, user:person, get:()=> (process.env.SUPER_AGENT_COOKIE_PREFIX || "super_agent")+"_tool="+"a".repeat(64) };
  for (const action of ["session","heartbeat"]) {
    assert.throws(()=>handlers["/native/:project/"+action](req,res), {status:403});
  }
  handlers["/native/:project/authorize"](req,res);
  assert.equal(res.code,403);
  assert.deepEqual(listGrantedApps(db,person.account_key),[]);
  grant.status = "approved";
  assert.deepEqual(listGrantedApps(db,person.account_key),["gallery"]);
  person.is_family=0;
  assert.deepEqual(listGrantedApps(db,person.account_key),[]);
});

test("back-channel logout requires current withdrawal, verifies signed recipient and reports upstream failure",async t=>{
  const { handlers, router, db, grant, res } = setup(t);
  let attempts=0;
  const config={clientId:"example", clientSecret:"x".repeat(40), publicOrigin:origin, accessAppId:"gallery",
    admin:()=>{}, redirectUris:new Set([origin+"/cb"]), logoutUrl:origin+"/logout",send:async (url,opts)=>{
      attempts++;
      assert.equal(url,origin+"/logout");
      assert.equal(opts.redirect,"error");
      const [header,body,sig]=opts.body.get("logout_token").split(".");
      const claims=JSON.parse(Buffer.from(body,"base64url"));
      assert.equal(claims.sub,"member");
      assert.equal(claims.aud,"example");
      assert.equal(claims.nonce,undefined);
      assert.ok(Object.keys(claims.events)[0].endsWith("/backchannel-logout"));
      const jwks={...res};
      handlers["/oidc/jwks"]({},jwks);
      const pub=createPublicKey({key:jwks.value.keys[0],format:"jwk"});
      assert.ok(verify("RSA-SHA256", Buffer.from(header+"."+body),pub,Buffer.from(sig,"base64url")));
      return {status:attempts===1?204:503};
    }};
  assert.throws(()=>oidcRoutes(router,db,null,{...config,logoutUrl:"https:"+"//unrelated.example/logout"}), /binding/);
  assert.equal(oidcRoutes(router,db,null,config),"gallery");
  const post=handlers["/admin/access/logout"];
  const req={user:{id:2},body:{account_key:"member",app_id:"gallery",expected_updated_at:"stale"}};
  await post(req,res);assert.equal(res.code,409);
  req.body.expected_updated_at="stamp";
  grant.status="approved";await post(req,res);assert.equal(attempts,0);
  grant.status="revoked";await post(req,res);assert.equal(res.value.data.accepted,true);
  await post(req,res);assert.equal(res.code,502);assert.equal(attempts,2);
});

test("malformed eligibility cannot silently become open access", () => {
  for (const key of ["familyDefault", "requiresFamily"]) {
    assert.deepEqual(parseAccessCatalog(JSON.stringify([{ id: "demo", [key]: "true" }])), []);
  }
});
