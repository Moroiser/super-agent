import bcrypt from "bcryptjs";
import { hotTargetsFromVerticals, nativeHotCookieScope } from "./hot-control.js";
import { randomBytes } from "node:crypto";
import { digest, id, publicUser, reject, text } from "./core.js";
import { now } from "./database.js";
import {
  findAccountByIdentifier,
  isLoginIdentifierTaken,
  resolvePasswordPolicy,
  validateLoginAlias,
  validatePasswordForPolicy,
  verifyAccountPassword,
} from "./identity-policy.js";
import { instanceConfig } from "./instance-config.js";
import { GUEST_COOKIE, guestCookie, issueGuest, refreshGuest, requireGuestOrigin } from "./guest-identity.js";

// A native HOT cookie belongs to the application, not to a second Super Agent
// account. Clear it on account changes as well as on explicit portal logout.
function clearHotBrowserSessions(res, {publicOrigin = instanceConfig.publicOrigin, env = process.env} = {}) {
  const base = {httpOnly: true, secure: true, sameSite: "lax"};
  res.clearCookie("aihot_admin", {path: "/", ...base});
  const domains = new Set(hotTargetsFromVerticals({publicOrigin, env}).map(target =>
    nativeHotCookieScope(target.adminUrl, publicOrigin, env.SUPER_AGENT_COOKIE_DOMAIN)?.domain).filter(Boolean));
  for (const domain of domains) res.clearCookie("aihot_admin", {path: "/", domain, ...base});
}

export function authRoutes(router, c, presence, accountAuthority = null, hotOptions = {}) {
  const { get, all, run, atomic, audit } = c;
  const authority = accountAuthority || c;
  function localPersona(account) {
    if (!accountAuthority) return account;
    const existing = get("SELECT * FROM people WHERE account_key=?",account.account_key);
    if (existing) return existing;
    return atomic(() => {
      let nickname = account.login_name;
      if (get("SELECT id FROM people WHERE username=?",nickname))
        nickname = "成员-"+randomBytes(6).toString("hex");
      const {lastInsertRowid: uid} = run("INSERT INTO people(username,account_key,password_hash,created_at) VALUES(?,?,'!',?)",nickname,account.account_key,now());
      run("INSERT INTO wallets(user_id,balance) VALUES(?,0)",uid);
      c.transfer(Number(uid),100,"welcome","welcome:"+uid);
      return c.person(Number(uid));
    });
  }
  const sessionUser = (user) => {
    const profile = publicUser(user);
    const isFamily = accountAuthority && user?.account_key
      ? Boolean(accountAuthority.get("SELECT is_family FROM people WHERE account_key=? AND is_guest=0", user.account_key)?.is_family)
      : Boolean(profile.isFamily);
    return {
      ...profile,
      isFamily,
      agentConsoleUrl: profile.isAdmin ? instanceConfig.agentConsoleUrl : null,
      ownerConsoleUrl: profile.isAdmin ? instanceConfig.ownerConsoleUrl : null,
      familyHomeUrl: isFamily ? instanceConfig.familyHomeUrl : null,
      familyPhotosUrl: isFamily ? instanceConfig.familyPhotosUrl : null,
    };
  };
  const fakeHash = bcrypt.hashSync(randomBytes(24).toString("hex"), 12);
  const password = (p) => {
    if (typeof p !== "string" || p.length < 8 || Buffer.byteLength(p) > 72)
      reject("密码至少 8 个字符，最多 72 字节");
    return p;
  };
  const username = (s) => {
    const name = text(s, 24);
    if (!/^[\p{L}\p{N}_-]{4,24}$/u.test(name))
      reject("用户名需为 4–24 位字母、汉字、数字、下划线或短横线");
    return name;
  };
  router.use((req, res, next) => {
    req.user = null;
    const bearer = req.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    const cookie = bearer ? null : guestCookie(req);
    const token = bearer || cookie;
    if (token) {
      const hash = digest(token);
      const row = get("SELECT p.*,s.token_hash FROM sessions s JOIN people p ON p.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND p.disabled=0", hash, now());
      if (row && accountAuthority && !row.is_guest) {
        const account = authority.get("SELECT disabled,password_hash FROM people WHERE account_key=?",row.account_key);
        const stamp = get("SELECT stamp FROM community_session_stamps WHERE token_hash=?",hash);
        if (!account || account.disabled || stamp?.stamp !== digest(account.password_hash)) return next();
      }
      if (row && (bearer ? !row.is_guest : Boolean(row.is_guest))) {
        req.user = row;
        req.sessionHash = hash;
        req.sessionToken = token;
        if (row.is_guest) refreshGuest(c, req, res, row, token);
      }
    }
    if (req.user?.is_guest && !["GET","HEAD","OPTIONS"].includes(req.method)) requireGuestOrigin(req);
    next();
  });
  const guestAuth = (req, res, next) => {
    if (!req.user) return res.status(401).json({success:false,error:"请先打开游客会话"});
    next();
  };
  const auth = (req, res, next) => {
    if (!req.user || req.user.is_guest)
      return res.status(401).json({ success: false, error: "请注册或登录后继续" });
    next();
  };
  router.post("/guest/session", (req,res) => issueGuest(c,req,res));
  const admin = (req, res, next) => {
    if (!req.user || req.user.is_guest)
      return res.status(401).json({ success: false, error: "请登录后继续" });
    if (req.user.role !== "admin")
      return res.status(403).json({ success: false, error: "需要管理员权限" });
    next();
  };
  router.post("/register", async (req, res) => {
    const name = username(req.body.username),
      hash = await bcrypt.hash(password(req.body.password), 12);
    const accountId = authority.atomic(() => {
      if (authority.get("SELECT id FROM people WHERE username=? OR login_name=?", name,name))
        reject("用户名已被使用", 409);
      let uid;
      if (!accountAuthority && req.user?.is_guest) {
        uid = req.user.id;
        authority.run("UPDATE people SET username=?,password_hash=?,is_guest=0,last_active_at=NULL WHERE id=? AND is_guest=1", name, hash, uid);
        // Promotion preserves the user ID and science records, but anonymous
        // cookies must never turn into valid registered-account Bearer tokens.
        // Revocation also releases native leases via their session FK.
        authority.run("DELETE FROM sessions WHERE user_id=?", uid);
      } else {
        const result = authority.run("INSERT INTO people(username,password_hash,created_at) VALUES(?,?,?)", name, hash, now());
        uid = Number(result.lastInsertRowid);
      }
      authority.run("INSERT INTO wallets(user_id,balance) VALUES(?,0)", uid);
      authority.transfer(uid, 100, "welcome", "welcome:" + uid);
      authority.audit(uid, "account.register", uid);
      return uid;
    });
    const userId = localPersona(authority.person(accountId)).id;
    if (req.user?.is_guest) res.clearCookie(GUEST_COOKIE, {path:"/",httpOnly:true,secure:true,sameSite:"lax"});
    res.status(201).json({ success: true, id: userId });
  });
  router.post("/login", async (req, res) => {
    const name = text(req.body.username, 50),
      pw = req.body.password;
    if (typeof pw !== "string" || !pw || Buffer.byteLength(pw) > 72)
      reject("用户名或密码不正确", 401);
    const { account } = findAccountByIdentifier(authority, name);
    const authCheck = await verifyAccountPassword(authority, account, pw, fakeHash);
    if (!authCheck.valid || !account || account.disabled)
      reject("用户名或密码不正确，或账号已停用", 401);
    const user = localPersona(account);
    if (user.disabled) reject("账号已停用",401);
    const token = randomBytes(32).toString("hex");
    run(
      "INSERT INTO sessions VALUES(?,?,?,?,?)",
      digest(token),
      user.id,
      (req.get("user-agent") || "网页").slice(0, 180),
      new Date(Date.now() + 14 * 86400_000).toISOString(),
      now(),
    );
    if (accountAuthority) run("INSERT INTO community_session_stamps VALUES(?,?)",digest(token),digest(account.password_hash));
    const profile = sessionUser(user);
    clearHotBrowserSessions(res, hotOptions);
    res.set("Cache-Control", "no-store").json({
      success: true,
      user: profile,
      isAdmin: profile.isAdmin,
      token,
    });
  });
  router.get("/verify", auth, (req, res) => {
    const profile = sessionUser(req.user);
    res.set("Cache-Control", "no-store").json({
      success: true,
      user: profile,
      isAdmin: profile.isAdmin,
    });
  });
  router.post("/logout", auth, (req, res) => {
    run("DELETE FROM sessions WHERE token_hash=?", req.sessionHash);
    presence.delete(req.user.id);
    clearHotBrowserSessions(res, hotOptions);
    res.json({ success: true });
  });
  router.get("/me/sessions", auth, (req, res) =>
    res.json({
      success: true,
      data: all(
        "SELECT token_hash,device,created_at,expires_at FROM sessions WHERE user_id=? AND expires_at>?",
        req.user.id,
        now(),
      ).map((s, i) => ({
        id: s.token_hash.slice(0, 16),
        device: s.device,
        created_at: s.created_at,
        expires_at: s.expires_at,
        current: s.token_hash === req.sessionHash,
      })),
    }),
  );
  router.delete("/me/sessions/:prefix", auth, (req, res) => {
    if (!/^[a-f0-9]{16}$/.test(req.params.prefix)) reject("无效会话");
    run(
      "DELETE FROM sessions WHERE user_id=? AND substr(token_hash,1,16)=?",
      req.user.id,
      req.params.prefix,
    );
    res.json({ success: true });
  });
  router.put("/me/password", auth, async (req, res) => {
    const account = authority.get("SELECT * FROM people WHERE account_key=?",req.user.account_key);
    if (!account || typeof req.body.current_password !== "string" ||
        !(await bcrypt.compare(req.body.current_password,account.password_hash))) reject("当前密码不正确",403);
    const checkedPw = validatePasswordForPolicy(req.body.new_password, resolvePasswordPolicy(account));
    const hash = await bcrypt.hash(checkedPw.normalized, 12);
    authority.atomic(() => {
      if (!authority.run("UPDATE people SET password_hash=?, password_changed_at=?, must_change_password=0 WHERE id=? AND password_hash=?", hash, now(), account.id, account.password_hash).changes)
        reject("密码已更新，请重新登录", 409);
      authority.run("DELETE FROM sessions WHERE user_id=? AND token_hash<>?",account.id,req.sessionHash);
      authority.audit(account.id,"account.password",account.id);
    });
    if (accountAuthority) run("UPDATE community_session_stamps SET stamp=? WHERE token_hash=?",digest(hash),req.sessionHash);
    res.json({ success: true });
  });
  router.put("/me/credentials", auth, async (req, res) => {
    const account = authority.get("SELECT * FROM people WHERE account_key=?", req.user.account_key);
    if (!account || typeof req.body?.current_password !== "string" ||
        !(await bcrypt.compare(req.body.current_password, account.password_hash))) {
      reject("当前密码不正确", 403);
    }
    const rawLogin = typeof req.body?.new_login_name === "string" ? req.body.new_login_name.trim() : "";
    const rawPw = typeof req.body?.new_password === "string" ? req.body.new_password : "";
    if (!rawLogin && !rawPw) reject("请填写新登录账号或新密码");
    let nextLogin = account.login_name || account.username;
    if (rawLogin) {
      const cleanLogin = validateLoginAlias(rawLogin);
      if (isLoginIdentifierTaken(authority, cleanLogin, account.account_key)) reject("该登录账号已被使用", 409);
      nextLogin = cleanLogin;
    }
    const nextHash = rawPw
      ? await bcrypt.hash(validatePasswordForPolicy(rawPw, resolvePasswordPolicy(account)).normalized, 12)
      : account.password_hash;
    const changedAt = rawPw ? now() : (account.password_changed_at || null);
    const mustChange = rawPw ? 0 : Number(account.must_change_password || 0);
    authority.atomic(() => {
      if (!authority.run(
        "UPDATE people SET login_name=?, password_hash=?, password_changed_at=?, must_change_password=? WHERE id=? AND password_hash=?",
        nextLogin,
        nextHash,
        changedAt,
        mustChange,
        account.id,
        account.password_hash,
      ).changes) {
        reject("账号安全状态已变更，请重新登录", 409);
      }
      if (rawPw) {
        authority.run("DELETE FROM sessions WHERE user_id=? AND token_hash<>?", account.id, req.sessionHash);
      }
      authority.audit(account.id, "account.credentials", `${rawLogin ? "login" : ""}${rawLogin && rawPw ? "+" : ""}${rawPw ? "password" : ""}`);
    });
    if (rawPw && accountAuthority) {
      run("UPDATE community_session_stamps SET stamp=? WHERE token_hash=?", digest(nextHash), req.sessionHash);
    }
    res.json({ success: true, data: { login_name: nextLogin, password_changed: Boolean(rawPw) } });
  });
  router.put("/me/profile", auth, (req, res) => {
    const name = text(req.body.username,24);
    if (!/^[\p{L}\p{N}_· -]+$/u.test(name)) reject("昵称支持文字、数字、空格和短横线");
    if (
      get("SELECT id FROM people WHERE username=? AND id<>?", name, req.user.id)
    )
      reject("用户名已被使用", 409);
    run("UPDATE people SET username=? WHERE id=?", name, req.user.id);
    res.json({ success: true, user: publicUser(c.person(req.user.id)) });
  });
  router.get("/presence/preferences", auth, (req, res) =>
    res.json({ success: true, data: { status: req.user.presence } }),
  );
  router.put("/presence/preferences", auth, (req, res) => {
    const status = req.body.status;
    if (!["online", "busy", "hidden"].includes(status)) reject("无效状态");
    run("UPDATE people SET presence=? WHERE id=?", status, req.user.id);
    res.json({ success: true });
  });
  router.post("/presence/heartbeat", auth, (req, res) => {
    presence.set(req.user.id, Date.now());
    res.json({ success: true });
  });
  return { auth, guestAuth, admin };
}
