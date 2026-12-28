import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createApp } from "../src/app.js";
import { openDatabase } from "../src/database.js";

test("SSO change-credentials, /me/credentials, and cross-site access approval loop work end-to-end", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "sa-access-"));
  mkdirSync(join(dir, "uploads"), { recursive: true });
  const db = openDatabase(join(dir, "community.sqlite"));
  const ssoSecret = "a".repeat(48);
  const prevSecret = process.env.SUPER_AGENT_APP_SSO_SECRET;
  const prevTargets = process.env.SUPER_AGENT_SSO_TARGETS;
  const prevCatalog = process.env.SUPER_AGENT_ACCESS_CATALOG_JSON;
  process.env.SUPER_AGENT_APP_SSO_SECRET = ssoSecret;
  process.env.SUPER_AGENT_SSO_TARGETS = "family-space=https://family.example.test";
  process.env.SUPER_AGENT_ACCESS_CATALOG_JSON = JSON.stringify([
    { id: "family-space", label: "Example Family Space", desc: "Private family space", familyDefault: true },
    { id: "workspace", label: "Example Workspace", desc: "Collaborative workbench", familyDefault: false },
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
    const h = { ...headers };
    if (body !== undefined) h["Content-Type"] = "application/json";
    const res = await fetch(base + path, {
      method,
      headers: h,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, json: await res.json() };
  };

  // Register admin & brother
  assert.equal((await req("/register", "POST", { username: "admin_owner", password: "AdminPass123!" })).status, 201);
  assert.equal((await req("/register", "POST", { username: "brother_w", password: "BrotherPass1!" })).status, 201);
  db.prepare("UPDATE people SET role='admin' WHERE username='admin_owner'").run();

  const admLogin = await req("/login", "POST", { username: "admin_owner", password: "AdminPass123!" });
  const broLogin = await req("/login", "POST", { username: "brother_w", password: "BrotherPass1!" });
  const admAuth = { Authorization: `Bearer ${admLogin.json.token}` };
  const broAuth = { Authorization: `Bearer ${broLogin.json.token}` };
  const ssoHdr = { "X-App-Sso-Secret": ssoSecret };

  const broRow = db.prepare("SELECT account_key FROM people WHERE username='brother_w'").get();
  assert.ok(broRow?.account_key);

  // 1. SSO change-credentials: wrong password rejected 403
  const badPw = await req("/sso/change-credentials", "POST", {
    app: "family-space",
    account_key: broRow.account_key,
    current_password: "WrongPassword!",
    new_password: "NewBrother99!",
  }, ssoHdr);
  assert.equal(badPw.status, 403);

  // 2. SSO change-credentials: duplicate login_name rejected 409
  const dupLogin = await req("/sso/change-credentials", "POST", {
    app: "family-space",
    account_key: broRow.account_key,
    current_password: "BrotherPass1!",
    new_login_name: "admin_owner",
  }, ssoHdr);
  assert.equal(dupLogin.status, 409);

  // 3. SSO change-credentials: valid login_name + password change succeeds across sites
  const okCreds = await req("/sso/change-credentials", "POST", {
    app: "family-space",
    account_key: broRow.account_key,
    current_password: "BrotherPass1!",
    new_login_name: "member_demo_new",
    new_password: "NewBrother99!",
  }, ssoHdr);
  assert.equal(okCreds.status, 200);
  assert.equal(okCreds.json.data.login_name, "member_demo_new");
  assert.equal(okCreds.json.data.password_changed, true);

  // Old password rejected, new login_name + password works via /sso/verify-password & /login
  assert.equal((await req("/sso/verify-password", "POST", { app: "family-space", username: "member_demo_new", password: "BrotherPass1!" }, ssoHdr)).status, 401);
  const verOk = await req("/sso/verify-password", "POST", { app: "family-space", username: "member_demo_new", password: "NewBrother99!" }, ssoHdr);
  assert.equal(verOk.status, 403, "valid credentials alone do not open an unapproved app");

  const broRelogin = await req("/login", "POST", { username: "member_demo_new", password: "NewBrother99!" });
  assert.equal(broRelogin.status, 200);
  const broAuth2 = { Authorization: `Bearer ${broRelogin.json.token}` };

  // 4. Cross-site access request from sub-site SSO bridge (home) & from main site (customize)
  const reqHome = await req("/sso/access-request", "POST", {
    app: "family-space",
    account_key: broRow.account_key,
    target_app_id: "family-space",
    reason: "Member requesting family space access",
  }, ssoHdr);
  assert.equal(reqHome.status, 200);
  assert.equal(reqHome.json.data.request.status, "pending");

  const reqCust = await req("/access/requests", "POST", { app_id: "workspace", reason: "申请开通协作工作台" }, broAuth2);
  assert.equal(reqCust.status, 201);

  // Admin sees both pending requests + received notification letters
  const admOv = await req("/admin/access/overview", "GET", undefined, admAuth);
  assert.equal(admOv.status, 200);
  assert.equal(admOv.json.data.requests.filter((r) => r.status === "pending").length, 2);
  const admMail = await req("/mail", "GET", undefined, admAuth);
  assert.ok(admMail.json.data.messages.some((m) => m.subject.includes("Example Family Space")));

  // Admin approves home, rejects customize
  const appRes = await req(`/admin/access/requests/${reqHome.json.data.request.id}/review`, "POST", {
    decision: "approved",
    review_note: "Approved for family space",
  }, admAuth);
  assert.equal(appRes.status, 200);

  const rejRes = await req(`/admin/access/requests/${reqCust.json.data.request.id}/review`, "POST", {
    decision: "rejected",
    review_note: "暂未开放外部访问",
  }, admAuth);
  assert.equal(rejRes.status, 200);

  // SSO account-status immediately reflects app_granted: true & granted_apps includes home
  const stAfter = await req("/sso/account-status", "POST", { app: "family-space", account_key: broRow.account_key }, ssoHdr);
  assert.equal(stAfter.status, 200);
  assert.equal(stAfter.json.data.app_granted, true);
  assert.ok(stAfter.json.data.granted_apps.includes("family-space"));
  assert.equal(stAfter.json.data.isFamily, false, "project approval must not grant family membership");

  // Applicant received approval & rejection mail
  const broMail = await req("/mail", "GET", undefined, broAuth2);
  assert.ok(broMail.json.data.messages.some((m) => m.subject.includes("已获批准")));

  const authorized = await req("/sso/verify-password", "POST", { app: "family-space", username: "member_demo_new", password: "NewBrother99!" }, ssoHdr);
  assert.equal(authorized.status, 200);
  const issued = await req("/sso/ticket", "POST", { app: "family-space" }, broAuth2);
  assert.equal(issued.status, 200);
  const body = { account_key: broRow.account_key, app_id: "family-space", status: "approved" };
  assert.equal((await req("/admin/access/grants", "PUT", { ...body, expected_updated_at: null }, admAuth)).status, 409);
  assert.equal((await req("/admin/access/grants", "PUT", { ...body, role_level: "editor" }, admAuth)).status, 200);
  const overview = await req("/admin/access/overview", "GET", undefined, admAuth);
  assert.equal(overview.json.data.users.find(u => u.account_key === body.account_key).effective["family-space"], true);
  // Admin direct revoke flips app_granted back to false
  const rev = await req("/admin/access/grants", "PUT", {
    account_key: broRow.account_key,
    app_id: "family-space",
    status: "revoked",
  }, admAuth);
  assert.equal(rev.status, 200);
  assert.equal(rev.json.data.role_level, "editor");
  assert.equal((await req("/sso/redeem", "POST", { app: "family-space", ticket: issued.json.data.ticket }, ssoHdr)).status, 403);
  assert.equal((await req("/sso/ticket", "POST", { app: "family-space" }, broAuth2)).status, 403);
  const stRev = await req("/sso/account-status", "POST", { app: "family-space", account_key: broRow.account_key }, ssoHdr);
  assert.equal(stRev.json.data.app_granted, false);
  assert.equal(stRev.json.data.active, false);
  // Zero-request revoke -> re-grant must strictly advance app_grant_epoch so pre-revocation client cookies cannot revive
  const beforeEpoch = authorized.json.data.app_grant_epoch;
  assert.match(String(beforeEpoch), /^\d+:\d+$/);
  const regrant = await req("/admin/access/grants", "PUT", {
    account_key: broRow.account_key,
    app_id: "family-space",
    status: "approved",
  }, admAuth);
  assert.equal(regrant.status, 200);
  const stRe = await req("/sso/account-status", "POST", { app: "family-space", account_key: broRow.account_key }, ssoHdr);
  assert.equal(stRe.json.data.active, true);
  assert.notEqual(stRe.json.data.app_grant_epoch, beforeEpoch);
  // Revoke back cleanly
  await req("/admin/access/grants", "PUT", { account_key: broRow.account_key, app_id: "family-space", status: "revoked" }, admAuth);
});
