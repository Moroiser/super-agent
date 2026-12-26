import test from "node:test";
import assert from "node:assert/strict";
import { createHash, createPublicKey, createVerify } from "node:crypto";
import { oidcRoutes, parseOidcEmailMap, parseOidcRedirectUris, synthesizeFamilyEmail } from "../src/oidc.js";

const S = "ht" + "tps://";

test("synthesizeFamilyEmail honors explicit email overrides and ASCII-safe fallbacks", () => {
  const map = parseOidcEmailMap("ak_owner=owner@example.org");
  assert.equal(synthesizeFamilyEmail({ account_key: "ak_owner", login_name: "Owner" }, map), "owner@example.org");
  assert.equal(synthesizeFamilyEmail({ account_key: "ak_mom", login_name: "Mama01" }, map), "mama01@family.example.invalid");
  assert.equal(synthesizeFamilyEmail({ account_key: "ak_mom", login_name: "Mama01" }, map, "accounts.example.org"), "mama01@accounts.example.org");
  assert.equal(
    synthesizeFamilyEmail({ account_key: "abcdef1234567890", login_name: "妈妈" }, map),
    "u-abcdef123456@family.example.invalid",
  );
});

test("OIDC flow blocks non-family accounts and issues verifiable RS256 ID tokens for family accounts", async () => {
  const people = new Map([
    ["ak_owner", { id: 7, account_key: "ak_owner", username: "Owner", login_name: "Owner", role: "admin", disabled: 0, is_guest: 0, is_family: 1 }],
    ["ak_stranger", { id: 9, account_key: "ak_stranger", username: "Stranger", login_name: "stranger", role: "user", disabled: 0, is_guest: 0, is_family: 0 }],
  ]);
  const fakeDb = {
    get(_sql, key) {
      return people.get(key) || null;
    },
  };
  const endpoints = new Map();
  const fakeRouter = {
    get: (p, ...h) => endpoints.set("GET " + p, h.at(-1)),
    post: (p, ...h) => endpoints.set("POST " + p, h.at(-1)),
  };
  const secret = "s".repeat(48);
  const publicOrigin = S + "www.example.org";
  const redirectUri = S + "photos.example.org/auth/login";
  oidcRoutes(fakeRouter, fakeDb, (_req, _res, next) => next(), {
    publicOrigin,
    clientId: "immich-home",
    clientSecret: secret,
    redirectUris: parseOidcRedirectUris(`${redirectUri},app.immich:///oauth-callback`),
    emailMap: new Map(),
    emailDomain: "accounts.example.org",
  });

  const makeRes = () => ({
    code: 200,
    headers: {},
    set(k, v) { this.headers[k] = v; return this; },
    status(c) { this.code = c; return this; },
    json(d) { this.data = d; return this; },
  });

  // 1. Discovery metadata
  const rDisc = makeRes();
  endpoints.get("GET /oidc/.well-known/openid-configuration")({}, rDisc);
  assert.equal(rDisc.code, 200);
  assert.equal(rDisc.data.issuer, publicOrigin + "/api/v2/oidc");
  assert.equal(rDisc.data.authorization_endpoint, publicOrigin + "/account/oidc-authorize");

  // 2. Non-family user blocked with 403 FAMILY_REQUIRED
  const rStranger = makeRes();
  endpoints.get("POST /oidc/authorize")({
    user: people.get("ak_stranger"),
    body: { client_id: "immich-home", redirect_uri: redirectUri, response_type: "code", state: "st1" },
  }, rStranger);
  assert.equal(rStranger.code, 403);
  assert.equal(rStranger.data.code, "FAMILY_REQUIRED");

  // 3. Family user gets PKCE code
  const verifier = "v".repeat(64);
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const rAuth = makeRes();
  endpoints.get("POST /oidc/authorize")({
    user: people.get("ak_owner"),
    body: {
      client_id: "immich-home",
      redirect_uri: redirectUri,
      response_type: "code",
      state: "st2",
      nonce: "nn2",
      code_challenge: challenge,
      code_challenge_method: "S256",
    },
  }, rAuth);
  assert.equal(rAuth.code, 200);
  const redir = new URL(rAuth.data.data.redirect_to);
  assert.equal(redir.searchParams.get("state"), "st2");
  const code = redir.searchParams.get("code");
  assert.ok(code && code.length > 20);

  // 4. Token exchange verifies secret + PKCE + mints RS256 JWT verifiable by JWKS
  const rTok = makeRes();
  endpoints.get("POST /oidc/token")({
    get: () => "",
    body: {
      grant_type: "authorization_code",
      client_id: "immich-home",
      client_secret: secret,
      code,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    },
  }, rTok);
  assert.equal(rTok.code, 200);
  assert.ok(rTok.data.id_token);
  assert.ok(rTok.data.access_token);

  const rJwks = makeRes();
  endpoints.get("GET /oidc/jwks")({}, rJwks);
  const jwk = rJwks.data.keys[0];
  const pubKey = createPublicKey({ key: jwk, format: "jwk" });
  const [h64, p64, s64] = rTok.data.id_token.split(".");
  const verify = createVerify("RSA-SHA256");
  verify.update(`${h64}.${p64}`);
  verify.end();
  assert.equal(verify.verify(pubKey, Buffer.from(s64, "base64url")), true);
  const payload = JSON.parse(Buffer.from(p64, "base64url").toString("utf8"));
  assert.equal(payload.sub, "ak_owner");
  assert.equal(payload.email, "owner@accounts.example.org");
  assert.equal(payload.immich_role, "admin");
  assert.equal(payload.nonce, "nn2");

  // 5. Userinfo endpoint works with access_token
  const rInfo = makeRes();
  endpoints.get("GET /oidc/userinfo")({
    get: (k) => (k.toLowerCase() === "authorization" ? `Bearer ${rTok.data.access_token}` : ""),
  }, rInfo);
  assert.equal(rInfo.code, 200);
  assert.equal(rInfo.data.sub, "ak_owner");
  assert.equal(rInfo.data.email, "owner@accounts.example.org");
  people.get("ak_owner").is_family = 0;
  const revoked = makeRes();
  endpoints.get("GET /oidc/userinfo")({ get: () => "Bearer " + rTok.data.access_token }, revoked);
  assert.equal(revoked.code, 401);
});

test("an OIDC grant revoked between authorization and exchange is denied", t => {
  const prior = process.env.SUPER_AGENT_ACCESS_CATALOG_JSON;
  t.after(() => {
    if (prior === undefined) delete process.env.SUPER_AGENT_ACCESS_CATALOG_JSON;
    else process.env.SUPER_AGENT_ACCESS_CATALOG_JSON = prior;
  });
  process.env.SUPER_AGENT_ACCESS_CATALOG_JSON = JSON.stringify([{ id: "album", familyDefault: true, requiresFamily: true }]);
  const person = { account_key: "u", role: "user", is_family: 1 };
  let state = null;
  const db = { get(sql) {
    if (!sql.includes("app_access_grants")) return person;
    if (state === "error") throw new Error("offline");
    return state;
  }};
  const handlers = {};
  const router = { get() {}, post(key, ...args) { handlers[key] = args.at(-1); } };
  const cfg = { clientId: "test", clientSecret: "t".repeat(48), publicOrigin: S + "sample.example",
    redirectUris: new Set([S+"album.example/cb"]), accessAppId: "album" };
  oidcRoutes(router, db, () => {}, cfg);
  const body = { client_id: cfg.clientId, redirect_uri: [...cfg.redirectUris][0], response_type: "code" };
  const response = () => ({ status(n) { this.code = n; return this; }, set() { return this; }, json(v) { this.value = v; } });
  const res = response();
  handlers["/oidc/authorize"]({ user: person, body }, res);
  const code = new URL(res.value.data.redirect_to).searchParams.get("code");
  state = { status: "revoked" };
  handlers["/oidc/token"]({ get: () => "", body: { ...body, grant_type: "authorization_code", code, client_secret: cfg.clientSecret } }, res);
  assert.equal(res.value.error, "access_denied");
  for (const blocked of [state, "error"]) {
    state = blocked;
    const denial = response();
    handlers["/oidc/authorize"]({ user: person, body }, denial);
    assert.equal(denial.code, 403);
  }
});
