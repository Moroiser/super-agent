import { isAppGranted, listGrantedApps, submitAccessRequest, getAccessCatalog } from "./access.js";
import { now } from "./database.js";
import {
  findAccountByIdentifier,
  getAppRoleGrant,
  isLoginIdentifierTaken,
  listAccountAliases,
  resolvePasswordPolicy,
  validateLoginAlias,
  validatePasswordForPolicy,
  verifyAccountPassword,
} from "./identity-policy.js";
import bcrypt from "bcryptjs";
import { instanceConfig } from "./instance-config.js";
import { randomBytes, timingSafeEqual } from "node:crypto";

const OWNER_APP = "server-console";
const SHA256_RE = /^[a-f0-9]{64}$/;
const STATE_RE = /^[A-Za-z0-9_-]{43}$/;
const TTL = 45_000;
const LIMIT = 512;
const APP_ID_RE = /^[a-z][a-z0-9-]{0,31}$/;
const TICKET_RE = /^[A-Za-z0-9_-]{35,96}$/;
const FAKE_HASH = bcrypt.hashSync(randomBytes(24).toString("hex"), 12);

export function parseSsoTargets(raw = process.env.SUPER_AGENT_SSO_TARGETS || "", { allowHttpLocal = false } = {}) {
  const targets = new Map();
  for (const part of String(raw || "").split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const app = trimmed.slice(0, eq).trim().toLowerCase();
    const rawUrl = trimmed.slice(eq + 1).trim();
    if (!APP_ID_RE.test(app) || !rawUrl) continue;
    try {
      const parsed = new URL(rawUrl);
      const isHttps = parsed.protocol === "https:";
      const isLocalHttp = allowHttpLocal && parsed.protocol === "http:" && ["127.0.0.1", "localhost"].includes(parsed.hostname);
      if ((!isHttps && !isLocalHttp) || parsed.username || parsed.password) continue;
      targets.set(app, parsed.origin);
    } catch {
      // Ignore malformed entries rather than weakening origin validation.
    }
  }
  return targets;
}

export function createAppSsoTicketStore({
  clock = Date.now,
  random = () => randomBytes(32).toString("base64url"),
} = {}) {
  const tickets = new Map();
  function prune() {
    const now = clock();
    for (const [token, entry] of tickets) {
      if (entry.expires <= now) tickets.delete(token);
    }
    while (tickets.size >= LIMIT) {
      tickets.delete(tickets.keys().next().value);
    }
  }
  return {
    issue(user, app, proof = null) {
      prune();
      const token = random();
      tickets.set(token, {
        id: user.id,
        account_key: user.account_key,
        username: user.username,
        app,
        proof,
        expires: clock() + TTL,
      });
      return token;
    },
    consume(token, expectedApp, state) {
      if (typeof token !== "string" || !TICKET_RE.test(token)) return null;
      const record = tickets.get(token);
      tickets.delete(token);
      if (!record || record.expires <= clock()) return null;
      if (!expectedApp || record.app !== expectedApp) return null;
      if (record.proof && !verifySecret(state, record.proof.state)) return null;
      return {
        id: record.id,
        account_key: record.account_key,
        username: record.username,
        app: record.app,
        proof: record.proof,
      };
    },
  };
}

function verifySecret(provided, secret) {
  if (typeof provided !== "string" || !secret) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function appSsoRoutes(
  router,
  c,
  auth,
  {
    accountAuthority = null,
    secret = process.env.SUPER_AGENT_APP_SSO_SECRET || "",
    targets = parseSsoTargets(process.env.SUPER_AGENT_SSO_TARGETS || ""),
    tickets = createAppSsoTicketStore(),
    ownerSecret = process.env.SUPER_AGENT_OWNER_SSO_SECRET || "",
    ownerAccount = process.env.SUPER_AGENT_OWNER_SSO_ACCOUNT || "",
    ownerUrl = instanceConfig.ownerConsoleUrl,
    publicOrigin = instanceConfig.publicOrigin,
  } = {},
) {
  const activeTargets = new Map(secret.length >= 32 ? targets : []);
  activeTargets.delete(OWNER_APP);
  if (ownerSecret.length >= 32 && ownerAccount && ownerUrl)
    activeTargets.set(OWNER_APP, new URL(ownerUrl).origin);
  if (!activeTargets.size) return;
  const authority = accountAuthority || c;
  const publicHost = new URL(publicOrigin).host;
  const isOwnerBridge = (req) => activeTargets.has(OWNER_APP) &&
    req.get("host") === publicHost &&
    verifySecret(req.get("x-app-sso-secret"), ownerSecret);
  const ownerSessionActive = (accountKey, sessionHash) => {
    if (accountKey !== ownerAccount || typeof sessionHash !== "string" || !SHA256_RE.test(sessionHash)) return false;
    const person = authority.get("SELECT role, disabled, is_guest FROM people WHERE account_key=?", accountKey);
    return person?.role === "admin" && !person.disabled && !person.is_guest && Boolean(c.get(
      "SELECT 1 FROM sessions s JOIN people p ON p.id=s.user_id WHERE p.account_key=? AND p.disabled=0 AND s.token_hash=? AND s.expires_at>?",
      accountKey, sessionHash, new Date().toISOString(),
    ));
  };

  // Read-only identity check for an optional, fixed, owner-only status route.
  // Never forward portal credentials or mint an owner ticket on this route.
  router.get("/sso/owner-read", auth, (req, res) => {
    res.set("Cache-Control", "no-store");
    const bound = activeTargets.has(OWNER_APP) && req.get("host") === publicHost &&
      ownerSessionActive(req.user.account_key, req.sessionHash);
    res.sendStatus(bound ? 204 : 403);
  });

  router.get("/sso/target", (req, res) => {
    const app = String(req.query?.app || "").trim().toLowerCase();
    const origin = activeTargets.get(app);
    if (!origin) {
      return res.status(404).json({ success: false, error: "未授权的应用目标" });
    }
    res.set("Cache-Control", "no-store").json({
      success: true,
      data: { app, origin },
    });
  });

  router.post("/sso/ticket", auth, (req, res) => {
    const app = String(req.body?.app || "").trim().toLowerCase();
    const origin = activeTargets.get(app);
    if (!origin) {
      return res.status(404).json({ success: false, error: "未授权的应用目标" });
    }
    let proof = null;
    if (app === OWNER_APP) {
      const state = req.body?.state;
      if (req.get("host") !== publicHost || typeof state !== "string" || !STATE_RE.test(state) ||
          !ownerSessionActive(req.user.account_key, req.sessionHash))
        return res.status(403).json({ success: false, error: "该账号未绑定服务器所有者身份" });
      proof = { state, sessionHash: req.sessionHash };
    }
    const ticket = tickets.issue(req.user, app, proof);
    res.set("Cache-Control", "no-store").json({
      success: true,
      data: { app, origin, ticket, expires_in_seconds: 45 },
    });
  });

  router.post("/sso/redeem", (req, res) => {
    const app = String(req.body?.app || "").trim().toLowerCase();
    const authorized = app === OWNER_APP ? isOwnerBridge(req) : verifySecret(req.get("x-app-sso-secret"), secret);
    if (!authorized) {
      return res.status(403).json({ success: false, error: "bridge not authorized" });
    }
    if (!activeTargets.has(app)) {
      return res.status(404).json({ success: false, error: "unknown target app" });
    }
    const profile = tickets.consume(req.body?.ticket, app, req.body?.state);
    if (!profile) {
      return res.status(401).json({ success: false, error: "ticket expired or already redeemed" });
    }
    const person = authority.get(
      "SELECT * FROM people WHERE account_key=? AND is_guest=0",
      profile.account_key,
    );
    if (app === OWNER_APP && (!profile.proof || !ownerSessionActive(profile.account_key, profile.proof.sessionHash)))
      return res.status(401).json({ success: false, error: "owner session not available" });
    if (!person || person.disabled) {
      return res.status(401).json({ success: false, error: "account not available" });
    }
    const appGrant = getAppRoleGrant(authority, person, app);
    res.set("Cache-Control", "no-store").json({
      success: true,
      data: {
        id: person.id,
        account_key: person.account_key,
        username: person.username,
        login_name: person.login_name,
        isAdmin: person.role === "admin",
        isFamily: Boolean(person.is_family),
        app_granted: appGrant.granted,
        app_role_level: appGrant.role_level,
        app_scopes: appGrant.scopes,
        password_policy: resolvePasswordPolicy(person),
        must_change_password: Boolean(person.must_change_password),
        granted_apps: listGrantedApps(authority, person.account_key),
        ...(app === OWNER_APP ? { sessionHash: profile.proof.sessionHash } : {}),
      },
    });
  });

  router.post("/sso/owner-session", (req, res) => {
    if (!isOwnerBridge(req)) return res.sendStatus(403);
    res.set("Cache-Control", "no-store");
    return res.sendStatus(ownerSessionActive(req.body?.accountKey, req.body?.sessionHash) ? 204 : 401);
  });

  router.post("/sso/verify-password", async (req, res) => {
    if (!verifySecret(req.get("x-app-sso-secret"), secret)) {
      return res.status(403).json({ success: false, error: "bridge not authorized" });
    }
    const app = String(req.body?.app || "").trim().toLowerCase();
    if (app === OWNER_APP || !activeTargets.has(app)) {
      return res.status(404).json({ success: false, error: "unknown target app" });
    }
    const name = String(req.body?.username || "").trim().slice(0, 50);
    const pw = req.body?.password;
    if (!name || typeof pw !== "string" || !pw || Buffer.byteLength(pw) > 72) {
      return res.status(401).json({ success: false, error: "用户名或密码不正确" });
    }
    const { account, matched_via } = findAccountByIdentifier(authority, name);
    const authCheck = await verifyAccountPassword(authority, account, pw, FAKE_HASH);
    if (!authCheck.valid || !account || account.disabled) {
      return res.status(401).json({ success: false, error: "用户名或密码不正确，或账号已停用" });
    }
    const appGrant = getAppRoleGrant(authority, account, app);
    res.set("Cache-Control", "no-store").json({
      success: true,
      data: {
        id: account.id,
        account_key: account.account_key,
        username: account.username,
        login_name: account.login_name,
        isAdmin: account.role === "admin",
        isFamily: Boolean(account.is_family),
        app_granted: appGrant.granted,
        app_role_level: appGrant.role_level,
        app_scopes: appGrant.scopes,
        password_policy: resolvePasswordPolicy(account),
        must_change_password: Boolean(account.must_change_password),
        matched_via,
        credential_kind: authCheck.kind,
        granted_apps: listGrantedApps(authority, account.account_key),
      },
    });
  });

  router.post("/sso/account-status", (req, res) => {
    if (!verifySecret(req.get("x-app-sso-secret"), secret)) {
      return res.status(403).json({ success: false, error: "bridge not authorized" });
    }
    const app = String(req.body?.app || "").trim().toLowerCase();
    if (app === OWNER_APP || !activeTargets.has(app)) {
      return res.status(404).json({ success: false, error: "unknown target app" });
    }
    const accountKey = String(req.body?.account_key || "").trim();
    if (!accountKey) {
      return res.status(400).json({ success: false, error: "missing account_key" });
    }
    const person = authority.get(
      "SELECT * FROM people WHERE account_key=? AND is_guest=0",
      accountKey,
    );
    if (!person || person.disabled) {
      return res.set("Cache-Control", "no-store").json({
        success: true,
        data: { active: false, isAdmin: false, isFamily: false },
      });
    }
    const appGrant = getAppRoleGrant(authority, person, app);
    res.set("Cache-Control", "no-store").json({
      success: true,
      data: {
        active: true,
        id: person.id,
        account_key: person.account_key,
        username: person.username,
        login_name: person.login_name,
        isAdmin: person.role === "admin",
        isFamily: Boolean(person.is_family),
        app_granted: appGrant.granted,
        app_role_level: appGrant.role_level,
        app_scopes: appGrant.scopes,
        password_policy: resolvePasswordPolicy(person),
        must_change_password: Boolean(person.must_change_password),
        aliases: listAccountAliases(authority, person.account_key).filter((a) => !a.disabled && a.can_login).map((a) => a.alias),
        granted_apps: listGrantedApps(authority, person.account_key),
      },
    });
  });

  router.post("/sso/change-credentials", async (req, res) => {
    if (!verifySecret(req.get("x-app-sso-secret"), secret)) {
      return res.status(403).json({ success: false, error: "bridge not authorized" });
    }
    const app = String(req.body?.app || "").trim().toLowerCase();
    if (app === OWNER_APP || !activeTargets.has(app)) {
      return res.status(404).json({ success: false, error: "unknown target app" });
    }
    const accountKey = String(req.body?.account_key || "").trim();
    const currentPw = req.body?.current_password;
    const rawLogin = typeof req.body?.new_login_name === "string" ? req.body.new_login_name.trim() : "";
    const rawPw = typeof req.body?.new_password === "string" ? req.body.new_password : "";
    if (!accountKey || typeof currentPw !== "string" || !currentPw || Buffer.byteLength(currentPw) > 72) {
      return res.status(400).json({ success: false, error: "请输入当前密码以验证身份" });
    }
    if (!rawLogin && !rawPw) {
      return res.status(400).json({ success: false, error: "请填写新登录账号或新密码" });
    }
    const account = authority.get(
      "SELECT * FROM people WHERE account_key=? AND is_guest=0",
      accountKey,
    );
    const valid = await bcrypt.compare(currentPw, account?.password_hash || FAKE_HASH);
    if (!valid || !account || account.disabled) {
      return res.status(403).json({ success: false, error: "当前密码不正确，或账号已停用" });
    }
    let nextLogin = account.login_name || account.username;
    if (rawLogin) {
      let cleanLogin;
      try {
        cleanLogin = validateLoginAlias(rawLogin);
      } catch (err) {
        return res.status(err.status || 400).json({ success: false, error: err.message });
      }
      if (isLoginIdentifierTaken(authority, cleanLogin, account.account_key)) {
        return res.status(409).json({ success: false, error: "该登录账号已被使用，请换一个" });
      }
      nextLogin = cleanLogin;
    }
    let nextPwNorm = "";
    if (rawPw) {
      try {
        nextPwNorm = validatePasswordForPolicy(rawPw, resolvePasswordPolicy(account)).normalized;
      } catch (err) {
        return res.status(err.status || 400).json({ success: false, error: err.message });
      }
    }
    const nextHash = rawPw ? await bcrypt.hash(nextPwNorm, 12) : account.password_hash;
    const changedAt = rawPw ? now() : (account.password_changed_at || null);
    const mustChange = rawPw ? 0 : Number(account.must_change_password || 0);
    authority.atomic(() => {
      const ch = authority.run(
        "UPDATE people SET login_name=?, password_hash=?, password_changed_at=?, must_change_password=? WHERE id=? AND password_hash=?",
        nextLogin,
        nextHash,
        changedAt,
        mustChange,
        account.id,
        account.password_hash,
      ).changes;
      if (!ch) throw Object.assign(new Error("账号凭据已更新，请重试"), { status: 409 });
      if (rawPw) {
        authority.run("DELETE FROM sessions WHERE user_id=?", account.id);
      }
      authority.audit(account.id, "account.sso_credentials", `${app}:${rawLogin ? "login" : ""}${rawLogin && rawPw ? "+" : ""}${rawPw ? "password" : ""}`);
    });
    res.set("Cache-Control", "no-store").json({
      success: true,
      data: {
        account_key: account.account_key,
        login_name: nextLogin,
        username: account.username,
        password_changed: Boolean(rawPw),
      },
    });
  });

  router.post("/sso/access-overview", (req, res) => {
    if (!verifySecret(req.get("x-app-sso-secret"), secret)) {
      return res.status(403).json({ success: false, error: "bridge not authorized" });
    }
    const app = String(req.body?.app || "").trim().toLowerCase();
    if (app === OWNER_APP || !activeTargets.has(app)) {
      return res.status(404).json({ success: false, error: "unknown target app" });
    }
    const accountKey = String(req.body?.account_key || "").trim();
    const person = authority.get(
      "SELECT id, account_key, username, login_name, role, is_family, disabled, is_guest FROM people WHERE account_key=? AND is_guest=0",
      accountKey,
    );
    if (!person || person.disabled) {
      return res.status(404).json({ success: false, error: "账号不存在或已停用" });
    }
    const grants = authority.all(
      "SELECT app_id, status, role_level, updated_at FROM app_access_grants WHERE account_key=?",
      accountKey,
    );
    const grantByApp = new Map(grants.map((g) => [g.app_id, g]));
    const pendingRows = authority.all(
      "SELECT id, app_id, reason, created_at FROM app_access_requests WHERE account_key=? AND status='pending'",
      accountKey,
    );
    const pendingByApp = new Map(pendingRows.map((r) => [r.app_id, r]));
    const items = getAccessCatalog().map((spec) => {
      const granted = isAppGranted(authority, person, spec.id);
      const grant = grantByApp.get(spec.id);
      const pend = pendingByApp.get(spec.id);
      return {
        ...spec,
        status: granted ? "approved" : pend ? "pending" : grant?.status === "revoked" ? "revoked" : "none",
        pending_request_id: pend?.id || null,
      };
    });
    res.set("Cache-Control", "no-store").json({
      success: true,
      data: { login_name: person.login_name || person.username, items },
    });
  });

  router.post("/sso/access-request", (req, res) => {
    if (!verifySecret(req.get("x-app-sso-secret"), secret)) {
      return res.status(403).json({ success: false, error: "bridge not authorized" });
    }
    const app = String(req.body?.app || "").trim().toLowerCase();
    if (app === OWNER_APP || !activeTargets.has(app)) {
      return res.status(404).json({ success: false, error: "unknown target app" });
    }
    const accountKey = String(req.body?.account_key || "").trim();
    const person = authority.get(
      "SELECT id, account_key, username, login_name, role, is_family, disabled, is_guest FROM people WHERE account_key=? AND is_guest=0",
      accountKey,
    );
    if (!person || person.disabled) {
      return res.status(404).json({ success: false, error: "账号不存在或已停用" });
    }
    const out = submitAccessRequest(authority, c, person, req.body?.target_app_id, req.body?.reason);
    res.set("Cache-Control", "no-store").json({ success: true, data: out });
  });
}
