import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createApp } from "../src/app.js";
import { openDatabase } from "../src/database.js";

test("Identity policy (admin ASCII vs member Unicode), multi-aliases, multi-credentials, and scoped RBAC work end-to-end", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "sa-idpol-"));
  mkdirSync(join(dir, "uploads"), { recursive: true });
  const db = openDatabase(join(dir, "community.sqlite"));
  const ssoSecret = "b".repeat(48);
  const prevSecret = process.env.SUPER_AGENT_APP_SSO_SECRET;
  const prevTargets = process.env.SUPER_AGENT_SSO_TARGETS;
  const prevCatalog = process.env.SUPER_AGENT_ACCESS_CATALOG_JSON;
  process.env.SUPER_AGENT_APP_SSO_SECRET = ssoSecret;
  process.env.SUPER_AGENT_SSO_TARGETS = "family-space=https://family.example.test";
  process.env.SUPER_AGENT_ACCESS_CATALOG_JSON = JSON.stringify([
    { id: "family-space", label: "Example Family Space", desc: "Private family space", familyDefault: true },
  ]);
  const app = createApp(db, { testing: true, communityOnly: false, fieldIds: [], mediaRoot: join(dir, "uploads") });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  t.after(() => {
    if (prevSecret === undefined) delete process.env.SUPER_AGENT_APP_SSO_SECRET;
    else process.env.SUPER_AGENT_APP_SSO_SECRET = prevSecret;
    if (prevTargets === undefined) delete process.env.SUPER_AGENT_SSO_TARGETS;
    else process.env.SUPER_AGENT_SSO_TARGETS = prevTargets;
    if (prevCatalog === undefined) delete process.env.SUPER_AGENT_ACCESS_CATALOG_JSON;
    else process.env.SUPER_AGENT_ACCESS_CATALOG_JSON = prevCatalog;
    server.close();
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const base = `http://127.0.0.1:${server.address().port}/api/v2`;
  const req = async (path, method = "GET", body, headers = {}) => {
    const r = await fetch(`${base}${path}`, {
      method,
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const text = await r.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* non-json */ }
    return { status: r.status, json };
  };

  // 1. Register site admin + family member
  let r = await req("/register", "POST", { username: "siteadmin", password: "AdminPass!2026" });
  assert.equal(r.status, 201);
  const adminId = r.json.id;
  db.prepare("UPDATE people SET role='admin', is_family=1 WHERE id=?").run(adminId);

  r = await req("/register", "POST", { username: "member_beta", password: "MemberPass!2026" });
  assert.equal(r.status, 201);
  const memberId = r.json.id;

  const adminLogin = await req("/login", "POST", { username: "siteadmin", password: "AdminPass!2026" });
  assert.equal(adminLogin.status, 200);
  const adminH = { Authorization: `Bearer ${adminLogin.json.token}` };

  const memberLogin = await req("/login", "POST", { username: "member_beta", password: "MemberPass!2026" });
  assert.equal(memberLogin.status, 200);
  const memberH = { Authorization: `Bearer ${memberLogin.json.token}` };

  // 2. Admin password policy enforces ASCII only (rejects Chinese password, accepts ASCII)
  r = await req("/me/password", "PUT", {
    current_password: "AdminPass!2026",
    new_password: "管理员中文密码测试",
  }, adminH);
  assert.equal(r.status, 400);

  r = await req("/me/password", "PUT", {
    current_password: "AdminPass!2026",
    new_password: "AdminPass#2027",
  }, adminH);
  assert.equal(r.status, 200);

  // 3. Regular / family member allows Chinese Unicode password (and checks >72 UTF-8 bytes)
  r = await req("/me/password", "PUT", {
    current_password: "MemberPass!2026",
    new_password: "家".repeat(25), // 75 bytes > 72 bytes
  }, memberH);
  assert.equal(r.status, 400);

  r = await req("/me/password", "PUT", {
    current_password: "MemberPass!2026",
    new_password: "全家平安喜乐2026",
  }, memberH);
  assert.equal(r.status, 200);

  // Verify Chinese password login works
  const cnLogin = await req("/login", "POST", { username: "member_beta", password: "全家平安喜乐2026" });
  assert.equal(cnLogin.status, 200);
  const memberH2 = { Authorization: `Bearer ${cnLogin.json.token}` };

  // 4. Multi-alias login (both main /login and /sso/verify-password)
  r = await req(`/admin/identities/${memberId}/aliases`, "POST", {
    alias: "测试别名甲",
    alias_type: "login",
    can_login: true,
  }, adminH);
  assert.equal(r.status, 201);

  const aliasLogin = await req("/login", "POST", { username: "测试别名甲", password: "全家平安喜乐2026" });
  assert.equal(aliasLogin.status, 200);
  assert.equal(aliasLogin.json.user.id, memberId);

  // 5. Multi-credentials: secondary password + admin-issued one-time temp reset password
  r = await req("/me/credentials-extra", "POST", {
    current_password: "全家平安喜乐2026",
    label: "备用英文密码",
    kind: "app_password",
    password: "BackupAscii!2026",
  }, memberH2);
  assert.equal(r.status, 201);
  const extraCredId = r.json.data.id;

  // Login using alias + secondary password!
  const multiLogin = await req("/login", "POST", { username: "测试别名甲", password: "BackupAscii!2026" });
  assert.equal(multiLogin.status, 200);

  // Admin issues one-time auto-generated temp password (returned once, never stored plaintext)
  r = await req(`/admin/identities/${memberId}/credentials`, "POST", {
    kind: "temp_reset",
    label: "临时协助登录",
    auto_generate: true,
  }, adminH);
  assert.equal(r.status, 201);
  const tempPw = r.json.data.one_time_password;
  assert.ok(typeof tempPw === "string" && tempPw.length >= 10);

  const tempLogin = await req("/login", "POST", { username: "member_beta", password: tempPw });
  assert.equal(tempLogin.status, 200);

  // Revoke secondary password -> login with it fails
  r = await req(`/me/credentials-extra/${extraCredId}`, "DELETE", null, memberH2);
  assert.equal(r.status, 200);
  const revokedLogin = await req("/login", "POST", { username: "测试别名甲", password: "BackupAscii!2026" });
  assert.equal(revokedLogin.status, 401);

  // 6. Scoped RBAC: member_beta is NOT site admin, but IS family_admin for grp_alpha
  r = await req(`/admin/identities/${memberId}/policy`, "PATCH", {
    is_family: true,
  }, adminH);
  assert.equal(r.status, 200);

  r = await req(`/admin/identities/${memberId}/app-role`, "PUT", {
    app_id: "family-space",
    status: "approved",
    role_level: "family_admin",
    scopes: ["grp_alpha"],
    note: "Scoped family group admin",
  }, adminH);
  assert.equal(r.status, 200);

  // Verify SSO bridge returns exact scoped role_level and scopes
  const ssoVerify = await req("/sso/verify-password", "POST", {
    app: "family-space",
    username: "测试别名甲",
    password: "全家平安喜乐2026",
  }, { "X-App-Sso-Secret": ssoSecret });
  assert.equal(ssoVerify.status, 200);
  assert.equal(ssoVerify.json.data.isAdmin, false);
  assert.equal(ssoVerify.json.data.isFamily, true);
  assert.equal(ssoVerify.json.data.app_granted, true);
  assert.equal(ssoVerify.json.data.app_role_level, "family_admin");
  assert.deepEqual(ssoVerify.json.data.app_scopes, ["grp_alpha"]);
  assert.equal(ssoVerify.json.data.matched_via, "alias");
  assert.equal(ssoVerify.json.data.credential_kind, "primary");

  // 7. Admin identities overview never leaks password_hash
  const listRes = await req("/admin/identities", "GET", null, adminH);
  assert.equal(listRes.status, 200);
  const rawStr = JSON.stringify(listRes.json);
  assert.ok(!rawStr.includes("password_hash"));
  const memberRec = listRes.json.data.find((x) => x.id === memberId);
  assert.equal(memberRec.effective_password_policy, "unicode_cn");
  assert.equal(memberRec.app_roles["family-space"].role_level, "family_admin");
  assert.deepEqual(memberRec.app_roles["family-space"].scopes, ["grp_alpha"]);

  // 8. One-time temp_reset password can reset primary password and is auto-revoked afterward
  const tempToken = tempLogin.json.token;
  const tempH = { authorization: `Bearer ${tempToken}` };
  // Use NFD decomposed Unicode in new password ("café全家2026") -> NFC normalized on store
  const nfdPw = "cafe\u0301全家2026";
  const nfcPw = nfdPw.normalize("NFC");
  r = await req("/me/credentials", "PUT", {
    current_password: tempPw,
    new_password: nfdPw,
  }, tempH);
  assert.equal(r.status, 200);
  assert.equal(r.json.data.password_changed, true);

  // Old temp_reset password MUST be auto-revoked now
  const reusedTemp = await req("/login", "POST", { username: "member_beta", password: tempPw });
  assert.equal(reusedTemp.status, 401);

  // Login with NFC version of the NFD-set password succeeds
  const nfcLogin = await req("/login", "POST", { username: "member_beta", password: nfcPw });
  assert.equal(nfcLogin.status, 200);

  // Password change using NFD as current_password also succeeds (NFC normalized)
  const nfcH = { authorization: `Bearer ${nfcLogin.json.token}` };
  r = await req("/me/password", "PUT", {
    current_password: nfdPw,
    new_password: "全家平安喜乐2026",
  }, nfcH);
  assert.equal(r.status, 200);

  // 9. OIDC role claims reflect site_admin / family / family_admin
  const { buildOidcRoleClaims } = await import("../src/identity-policy.js");
  const authority = { get: (...a) => db.prepare(a[0]).get(...a.slice(1)), all: (...a) => db.prepare(a[0]).all(...a.slice(1)) };
  const memberRow = db.prepare("SELECT * FROM people WHERE id=?").get(memberId);
  const claims = buildOidcRoleClaims(authority, memberRow, "family-space");
  assert.ok(!buildOidcRoleClaims(authority, memberRow, "other").groups.includes("family_admin"));
  assert.ok(claims.groups.includes("family"));
  assert.ok(claims.groups.includes("family_admin"));
  assert.ok(!claims.groups.includes("site_admin"));
  assert.equal(claims.app_role_level, "family_admin");
});

test("communityOnly mode mounts self-service /me/identity without exposing /admin/identities", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "sa-comm-id-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const db = openDatabase(join(dir, "comm.db"));
  t.after(() => db.close());
  const app = createApp(db, { mediaRoot: dir, testing: true, communityOnly: true });
  const server = app.listen(0);
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}/api/v2`;
  const req = async (path, method = "GET", body, headers = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { "content-type": "application/json", ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, json: await res.json().catch(() => ({})) };
  };
  await req("/register", "POST", { username: "comm_member", password: "CommPass!2026" });
  const login = await req("/login", "POST", { username: "comm_member", password: "CommPass!2026" });
  assert.equal(login.status, 200);
  const h = { authorization: `Bearer ${login.json.token}` };
  const me = await req("/me/identity", "GET", null, h);
  assert.equal(me.status, 200);
  assert.equal(me.json.data.login_name, "comm_member");
  const adm = await req("/admin/identities", "GET", null, h);
  assert.equal(adm.status, 404);
});
