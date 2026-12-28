import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { id, reject, text } from "./core.js";
import { now } from "./database.js";
import { getAccessCatalogMap, isAppGranted, normalizeAppId } from "./access.js";

const ASCII_PRINTABLE_RE = /^[\x20-\x7E]+$/;
const CONTROL_CHAR_RE = /[\x00-\x1F\x7F]/;
const LOGIN_ALIAS_RE = /^[\p{L}\p{N}_.-]{2,24}$/u;
const VALID_POLICIES = new Set(["auto", "ascii_only", "unicode_cn"]);
const VALID_ROLE_LEVELS = new Set(["admin", "family_admin", "editor", "member", "viewer"]);
const VALID_ALIAS_TYPES = new Set(["login", "nickname", "former"]);
const VALID_CRED_KINDS = new Set(["secondary", "app_password", "temp_reset"]);
const TEMP_PW_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*";

export function normalizePassword(raw) {
  return typeof raw === "string" ? raw.normalize("NFC") : "";
}

export function resolvePasswordPolicy(account) {
  if (!account) return "unicode_cn";
  if (account.role === "admin") return "ascii_only";
  const explicit = String(account.password_policy || "auto").trim().toLowerCase();
  if (explicit === "ascii_only") return "ascii_only";
  if (explicit === "unicode_cn") return "unicode_cn";
  return "unicode_cn";
}

export function validatePasswordForPolicy(raw, policy = "unicode_cn") {
  if (typeof raw !== "string") {
    reject("密码格式无效");
  }
  const normalized = normalizePassword(raw);
  if (normalized.length < 8) {
    reject("密码至少需要 8 个字符");
  }
  const bytes = Buffer.byteLength(normalized, "utf8");
  if (bytes > 72) {
    reject("密码 UTF-8 编码不能超过 72 字节（纯汉字最多 24 字）");
  }
  if (CONTROL_CHAR_RE.test(normalized)) {
    reject("密码不能包含控制字符或换行符");
  }
  const effective = policy === "ascii_only" ? "ascii_only" : "unicode_cn";
  if (effective === "ascii_only" && !ASCII_PRINTABLE_RE.test(normalized)) {
    reject("当前账号策略要求密码仅使用英文、数字或常见 ASCII 符号");
  }
  return { normalized, policy: effective, bytes };
}

export function validateLoginAlias(raw) {
  const clean = typeof raw === "string" ? raw.trim().normalize("NFC") : "";
  if (!LOGIN_ALIAS_RE.test(clean)) {
    reject("登录账号或别名需为 2–24 位汉字、字母、数字、下划线、点或短横线");
  }
  return clean;
}

export function generateTempAsciiPassword(length = 14) {
  const len = Math.max(10, Math.min(24, Number(length) || 14));
  const bytes = randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i += 1) {
    out += TEMP_PW_ALPHABET[bytes[i] % TEMP_PW_ALPHABET.length];
  }
  return out;
}

export function parseScopeJson(raw) {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 32);
  }
  try {
    const parsed = JSON.parse(String(raw || "[]"));
    if (Array.isArray(parsed)) {
      return parsed.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 32);
    }
  } catch {
    // ignore invalid json
  }
  return [];
}

export function normalizeRoleLevel(raw, fallback = "member") {
  const clean = String(raw || "").trim().toLowerCase();
  return VALID_ROLE_LEVELS.has(clean) ? clean : fallback;
}

export function isLoginIdentifierTaken(authority, rawAlias, excludeAccountKey = null) {
  const clean = String(rawAlias || "").trim().normalize("NFC");
  if (!clean) return false;
  const pRow = excludeAccountKey
    ? authority.get(
        "SELECT id FROM people WHERE (lower(login_name)=lower(?) OR lower(username)=lower(?)) AND (account_key IS NULL OR account_key<>?)",
        clean,
        clean,
        excludeAccountKey,
      )
    : authority.get(
        "SELECT id FROM people WHERE lower(login_name)=lower(?) OR lower(username)=lower(?)",
        clean,
        clean,
      );
  if (pRow) return true;
  try {
    const aRow = excludeAccountKey
      ? authority.get(
          "SELECT id FROM account_aliases WHERE lower(alias)=lower(?) AND account_key<>?",
          clean,
          excludeAccountKey,
        )
      : authority.get("SELECT id FROM account_aliases WHERE lower(alias)=lower(?)", clean);
    return Boolean(aRow);
  } catch {
    return false;
  }
}

export function findAccountByIdentifier(authority, rawIdentifier) {
  const name = String(rawIdentifier || "").trim().normalize("NFC").slice(0, 50);
  if (!name) return { account: null, matched_via: null };
  let account = authority.get(
    "SELECT * FROM people WHERE login_name=? AND is_guest=0",
    name,
  );
  if (account) return { account, matched_via: "login_name" };

  const ciRows = authority.all(
    "SELECT * FROM people WHERE lower(login_name)=lower(?) AND is_guest=0 LIMIT 2",
    name,
  );
  if (ciRows.length === 1) return { account: ciRows[0], matched_via: "login_name" };

  try {
    const aliasRow = authority.get(
      `SELECT p.*
       FROM account_aliases a
       JOIN people p ON p.account_key = a.account_key
       WHERE lower(a.alias)=lower(?) AND a.can_login=1 AND a.disabled=0 AND p.is_guest=0
       LIMIT 1`,
      name,
    );
    if (aliasRow) return { account: aliasRow, matched_via: "alias" };
  } catch {
    // older schema fallback
  }
  return { account: null, matched_via: null };
}

export async function verifyAccountPassword(authority, account, rawPassword, fakeHash) {
  const pw = normalizePassword(rawPassword);
  if (!pw || Buffer.byteLength(pw, "utf8") > 72) {
    await bcrypt.compare("invalid", fakeHash);
    return { valid: false, credentialId: null, kind: null };
  }
  const primaryOk = await bcrypt.compare(pw, account?.password_hash || fakeHash);
  if (primaryOk && account && !account.disabled) {
    return { valid: true, credentialId: null, kind: "primary" };
  }
  if (!account || account.disabled || !account.account_key) {
    return { valid: false, credentialId: null, kind: null };
  }
  let extras = [];
  try {
    extras = authority.all(
      `SELECT id, kind, password_hash, expires_at
       FROM account_credentials
       WHERE account_key=? AND disabled=0
       ORDER BY id ASC`,
      account.account_key,
    );
  } catch {
    extras = [];
  }
  const currentIso = now();
  for (const cred of extras) {
    if (cred.expires_at && cred.expires_at <= currentIso) continue;
    if (await bcrypt.compare(pw, cred.password_hash)) {
      try {
        authority.run("UPDATE account_credentials SET last_used_at=? WHERE id=?", currentIso, cred.id);
      } catch {
        // non-fatal
      }
      return { valid: true, credentialId: Number(cred.id), kind: cred.kind };
    }
  }
  return { valid: false, credentialId: null, kind: null };
}

export function listAccountAliases(authority, accountKey) {
  if (!accountKey) return [];
  try {
    return authority
      .all(
        `SELECT id, alias, alias_type, can_login, disabled, created_at
         FROM account_aliases
         WHERE account_key=?
         ORDER BY disabled ASC, id ASC`,
        accountKey,
      )
      .map((r) => ({
        id: Number(r.id),
        alias: r.alias,
        alias_type: r.alias_type,
        can_login: Boolean(r.can_login),
        disabled: Boolean(r.disabled),
        created_at: r.created_at,
      }));
  } catch {
    return [];
  }
}

export function listAccountCredentialsMeta(authority, accountKey) {
  if (!accountKey) return [];
  try {
    return authority
      .all(
        `SELECT id, label, kind, charset_policy, disabled, expires_at, last_used_at, created_at
         FROM account_credentials
         WHERE account_key=?
         ORDER BY disabled ASC, id DESC`,
        accountKey,
      )
      .map((r) => ({
        id: Number(r.id),
        label: r.label,
        kind: r.kind,
        charset_policy: r.charset_policy,
        disabled: Boolean(r.disabled),
        expires_at: r.expires_at || null,
        last_used_at: r.last_used_at || null,
        created_at: r.created_at,
      }));
  } catch {
    return [];
  }
}

export function getAppRoleGrant(authority, person, appId) {
  const authEpoch = Number(person?.auth_epoch ?? 1) || 1;
  if (!person || person.disabled || person.is_guest) {
    return { granted: false, role_level: "none", scopes: [], grant_version: 0, grant_epoch: `${authEpoch}:0` };
  }
  let row = null;
  try {
    row = authority.get(
      "SELECT status, role_level, scope_json, grant_version FROM app_access_grants WHERE account_key=? AND app_id=?",
      person.account_key,
      appId,
    );
  } catch {
    row = null;
  }
  const grantVersion = Number(row?.grant_version ?? 0) || 0;
  const grantEpoch = `${authEpoch}:${grantVersion}`;
  const granted = isAppGranted(authority, person, appId);
  if (!granted) {
    return { granted: false, role_level: "none", scopes: [], grant_version: grantVersion, grant_epoch: grantEpoch };
  }
  if (person.role === "admin") {
    return { granted: true, role_level: "admin", scopes: ["*"], grant_version: grantVersion, grant_epoch: grantEpoch };
  }
  if (row && row.status === "approved") {
    return {
      granted: true,
      role_level: normalizeRoleLevel(row.role_level, "member"),
      scopes: parseScopeJson(row.scope_json),
      grant_version: grantVersion,
      grant_epoch: grantEpoch,
    };
  }
  return { granted: true, role_level: "member", scopes: [], grant_version: grantVersion, grant_epoch: grantEpoch };
}

export function listAppRoleMap(authority, person) {
  if (!person || !person.account_key) return {};
  const map = {};
  try {
    const rows = authority.all(
      "SELECT app_id, status, role_level, scope_json, note, updated_at FROM app_access_grants WHERE account_key=?",
      person.account_key,
    );
    for (const r of rows) {
      map[r.app_id] = {
        status: r.status,
        role_level: normalizeRoleLevel(r.role_level, "member"),
        scopes: parseScopeJson(r.scope_json),
        note: r.note || "",
        updated_at: r.updated_at || null,
      };
    }
  } catch {
    // ignore
  }
  return map;
}

export async function changePrimaryCredentials(
  authority,
  account,
  {
    currentPassword,
    newLoginName = "",
    newPassword = "",
    keepSessionHash = null,
    auditAction = "account.credentials",
    auditTarget = null,
    fakeHash = null,
    allowTempReset = true,
  } = {},
) {
  if (!account || account.disabled) {
    reject("当前密码不正确，或账号已停用", 403);
  }
  if (typeof currentPassword !== "string" || !currentPassword) {
    reject("当前密码不正确", 403);
  }
  const fallbackHash = fakeHash || account.password_hash;
  const authCheck = await verifyAccountPassword(authority, account, currentPassword, fallbackHash);
  const allowedKind = authCheck.kind === "primary" || (allowTempReset && authCheck.kind === "temp_reset");
  if (!authCheck.valid || !allowedKind) {
    reject("当前密码不正确", 403);
  }
  const rawLogin = typeof newLoginName === "string" ? newLoginName.trim() : "";
  const rawPw = typeof newPassword === "string" ? newPassword : "";
  if (!rawLogin && !rawPw) {
    reject("请填写新登录账号或新密码", 400);
  }
  let nextLogin = account.login_name || account.username;
  if (rawLogin) {
    const cleanLogin = validateLoginAlias(rawLogin);
    if (isLoginIdentifierTaken(authority, cleanLogin, account.account_key)) {
      reject("该登录账号已被使用", 409);
    }
    nextLogin = cleanLogin;
  }
  const nextHash = rawPw
    ? await bcrypt.hash(validatePasswordForPolicy(rawPw, resolvePasswordPolicy(account)).normalized, 12)
    : account.password_hash;
  const changedAt = rawPw ? now() : (account.password_changed_at || null);
  const mustChange = rawPw ? 0 : Number(account.must_change_password || 0);
  authority.atomic(() => {
    if (
      !authority.run(
        "UPDATE people SET login_name=?, password_hash=?, password_changed_at=?, must_change_password=?, auth_epoch=auth_epoch+1 WHERE id=? AND password_hash=?",
        nextLogin,
        nextHash,
        changedAt,
        mustChange,
        account.id,
        account.password_hash,
      ).changes
    ) {
      reject("账号安全状态已变更，请重新登录", 409);
    }
    if (rawPw) {
      if (keepSessionHash) {
        authority.run("DELETE FROM sessions WHERE user_id=? AND token_hash<>?", account.id, keepSessionHash);
      } else {
        authority.run("DELETE FROM sessions WHERE user_id=?", account.id);
      }
      try {
        authority.run(
          "DELETE FROM account_credentials WHERE account_key=? AND kind='temp_reset'",
          account.account_key,
        );
      } catch {
        // older schema fallback
      }
    }
    const detail = auditTarget ?? `${rawLogin ? "login" : ""}${rawLogin && rawPw ? "+" : ""}${rawPw ? "password" : ""}`;
    authority.audit(account.id, auditAction, detail);
  });
  return {
    account_key: account.account_key,
    login_name: nextLogin,
    username: account.username,
    password_changed: Boolean(rawPw),
    next_hash: nextHash,
    verified_via: authCheck.kind,
  };
}

export function buildOidcRoleClaims(authority, person, appId) {
  const groups = new Set();
  if (person?.role === "admin") groups.add("site_admin");
  if (person?.is_family) groups.add("family");
  let appRoleLevel = person?.role === "admin" ? "admin" : (person?.is_family ? "member" : "user");
  const grant = appId && person?.account_key ? listAppRoleMap(authority, person)[appId] : null;
  if (grant?.status === "approved" && ["family_admin", "admin"].includes(grant.role_level)) {
    groups.add("family_admin");
    if (appRoleLevel !== "admin") appRoleLevel = "family_admin";
  }
  return {
    groups: [...groups],
    app_role_level: appRoleLevel,
  };
}

export function identityRoutes(router, c, auth, admin, { accountAuthority = null, selfOnly = false } = {}) {
  const authority = accountAuthority || c;

  const formatIdentityRecord = (person) => ({
    id: Number(person.id),
    account_key: person.account_key,
    login_name: person.login_name || person.username,
    username: person.username,
    role: person.role,
    is_admin: person.role === "admin",
    is_family: Boolean(person.is_family),
    disabled: Boolean(person.disabled),
    password_policy: person.password_policy || "auto",
    effective_password_policy: resolvePasswordPolicy(person),
    password_changed_at: person.password_changed_at || null,
    must_change_password: Boolean(person.must_change_password),
    created_at: person.created_at,
    aliases: listAccountAliases(authority, person.account_key),
    credentials: listAccountCredentialsMeta(authority, person.account_key),
    app_roles: listAppRoleMap(authority, person),
  });

  // --- Self-Service Identity & Multi-Credential Endpoints ---
  router.get("/me/identity", auth, (req, res) => {
    const person = authority.get(
      "SELECT * FROM people WHERE account_key=? AND is_guest=0",
      req.user.account_key,
    );
    if (!person) reject("账号不存在", 404);
    res.set("Cache-Control", "no-store").json({
      success: true,
      data: formatIdentityRecord(person),
    });
  });

  router.post("/me/aliases", auth, (req, res) => {
    const person = authority.get(
      "SELECT * FROM people WHERE account_key=? AND is_guest=0",
      req.user.account_key,
    );
    if (!person) reject("账号不存在", 404);
    const alias = validateLoginAlias(req.body?.alias);
    const aliasType = VALID_ALIAS_TYPES.has(String(req.body?.alias_type || "login"))
      ? String(req.body?.alias_type || "login")
      : "login";
    const canLogin = req.body?.can_login === undefined ? 1 : Number(Boolean(req.body.can_login));
    if (isLoginIdentifierTaken(authority, alias, null)) {
      reject("该登录别名已被占用，请更换", 409);
    }
    const createdAt = now();
    const resIns = authority.run(
      `INSERT INTO account_aliases(account_key, alias, alias_type, can_login, disabled, created_by, created_at)
       VALUES(?,?,?,?,0,?,?)`,
      person.account_key,
      alias,
      aliasType,
      canLogin,
      person.id,
      createdAt,
    );
    authority.audit(person.id, "account.alias.add", person.id, { alias, alias_type: aliasType, can_login: Boolean(canLogin) });
    res.status(201).json({
      success: true,
      data: {
        id: Number(resIns.lastInsertRowid),
        alias,
        alias_type: aliasType,
        can_login: Boolean(canLogin),
        disabled: false,
        created_at: createdAt,
      },
    });
  });

  router.delete("/me/aliases/:aliasId", auth, (req, res) => {
    const aliasId = id(req.params.aliasId);
    const row = authority.get(
      "SELECT id, alias FROM account_aliases WHERE id=? AND account_key=?",
      aliasId,
      req.user.account_key,
    );
    if (!row) reject("别名不存在", 404);
    authority.run("DELETE FROM account_aliases WHERE id=?", aliasId);
    authority.audit(req.user.id, "account.alias.remove", req.user.id, { alias: row.alias });
    res.json({ success: true });
  });

  router.post("/me/credentials-extra", auth, async (req, res) => {
    const person = authority.get(
      "SELECT * FROM people WHERE account_key=? AND is_guest=0",
      req.user.account_key,
    );
    if (!person) reject("账号不存在", 404);
    const currentPw = normalizePassword(req.body?.current_password || "");
    if (!currentPw || !(await bcrypt.compare(currentPw, person.password_hash))) {
      reject("当前主密码不正确", 403);
    }
    const label = text(req.body?.label || "备用密码", 48);
    const kind = req.body?.kind === "app_password" ? "app_password" : "secondary";
    const basePolicy = resolvePasswordPolicy(person);
    const reqPolicy = req.body?.charset_policy === "ascii_only" ? "ascii_only" : basePolicy;
    const effectivePolicy = basePolicy === "ascii_only" || kind === "app_password" ? "ascii_only" : reqPolicy;
    const checked = validatePasswordForPolicy(req.body?.password, effectivePolicy);
    const hash = await bcrypt.hash(checked.normalized, 12);
    const createdAt = now();
    const resIns = authority.run(
      `INSERT INTO account_credentials(account_key, label, kind, charset_policy, password_hash, disabled, created_by, created_at)
       VALUES(?,?,?,?,?,0,?,?)`,
      person.account_key,
      label,
      kind,
      effectivePolicy,
      hash,
      person.id,
      createdAt,
    );
    authority.audit(person.id, "account.credential.add", person.id, { label, kind, charset_policy: effectivePolicy });
    res.status(201).set("Cache-Control", "no-store").json({
      success: true,
      data: {
        id: Number(resIns.lastInsertRowid),
        label,
        kind,
        charset_policy: effectivePolicy,
        disabled: false,
        created_at: createdAt,
      },
    });
  });

  router.delete("/me/credentials-extra/:credId", auth, (req, res) => {
    const credId = id(req.params.credId);
    const row = authority.get(
      "SELECT id, label FROM account_credentials WHERE id=? AND account_key=?",
      credId,
      req.user.account_key,
    );
    if (!row) reject("凭证不存在", 404);
    authority.run("DELETE FROM account_credentials WHERE id=?", credId);
    authority.audit(req.user.id, "account.credential.revoke", req.user.id, { label: row.label });
    res.json({ success: true });
  });

  if (selfOnly) return;

  // --- Site Admin Identity, Alias, Multi-Credential & Scoped RBAC Console ---
  router.get("/admin/identities", admin, (_req, res) => {
    const rows = authority.all(
      "SELECT * FROM people WHERE is_guest=0 ORDER BY role DESC, is_family DESC, id ASC LIMIT 1000",
    );
    res.set("Cache-Control", "no-store").json({
      success: true,
      data: rows.map(formatIdentityRecord),
    });
  });

  router.patch("/admin/identities/:userId/policy", admin, (req, res) => {
    const targetId = id(req.params.userId);
    const target = authority.get("SELECT * FROM people WHERE id=? AND is_guest=0", targetId);
    if (!target) reject("用户不存在", 404);
    const nextRole = req.body?.role !== undefined ? String(req.body.role) : target.role;
    if (!["user", "admin"].includes(nextRole)) reject("无效角色");
    const nextPolicy = req.body?.password_policy !== undefined
      ? String(req.body.password_policy).trim().toLowerCase()
      : (target.password_policy || "auto");
    if (!VALID_POLICIES.has(nextPolicy)) reject("无效密码策略");
    const nextFamily = req.body?.is_family !== undefined ? Number(Boolean(req.body.is_family)) : Number(target.is_family || 0);
    const nextDisabled = req.body?.disabled !== undefined ? Number(Boolean(req.body.disabled)) : Number(target.disabled || 0);
    const nextMustChange = req.body?.must_change_password !== undefined
      ? Number(Boolean(req.body.must_change_password))
      : Number(target.must_change_password || 0);

    if (target.id === req.user.id && (nextRole !== target.role || nextDisabled !== Number(target.disabled || 0))) {
      reject("不能修改自己的全站管理角色或停用自己", 403);
    }
    if (
      target.role === "admin" &&
      !target.disabled &&
      (nextRole !== "admin" || nextDisabled) &&
      authority.get("SELECT COUNT(*) n FROM people WHERE role='admin' AND disabled=0 AND is_guest=0").n <= 1
    ) {
      reject("至少需要保留一名可用的全站管理员", 409);
    }

    authority.atomic(() => {
      authority.run(
        `UPDATE people
         SET role=?, is_family=?, disabled=?, password_policy=?, must_change_password=?, auth_epoch=auth_epoch+1
         WHERE id=?`,
        nextRole,
        nextFamily,
        nextDisabled,
        nextPolicy,
        nextMustChange,
        target.id,
      );
      if (nextDisabled) authority.run("DELETE FROM sessions WHERE user_id=?", target.id);
      authority.audit(req.user.id, "admin.identity.policy", target.id, {
        role: nextRole,
        is_family: Boolean(nextFamily),
        disabled: Boolean(nextDisabled),
        password_policy: nextPolicy,
        must_change_password: Boolean(nextMustChange),
      });
    });
    const updated = authority.get("SELECT * FROM people WHERE id=?", target.id);
    res.set("Cache-Control", "no-store").json({
      success: true,
      data: formatIdentityRecord(updated),
    });
  });

  router.post("/admin/identities/:userId/aliases", admin, (req, res) => {
    const targetId = id(req.params.userId);
    const target = authority.get("SELECT * FROM people WHERE id=? AND is_guest=0", targetId);
    if (!target) reject("用户不存在", 404);
    const alias = validateLoginAlias(req.body?.alias);
    const aliasType = VALID_ALIAS_TYPES.has(String(req.body?.alias_type || "login"))
      ? String(req.body?.alias_type || "login")
      : "login";
    const canLogin = req.body?.can_login === undefined ? 1 : Number(Boolean(req.body.can_login));
    if (isLoginIdentifierTaken(authority, alias, null)) {
      reject("该登录别名已被占用", 409);
    }
    const createdAt = now();
    const ins = authority.run(
      `INSERT INTO account_aliases(account_key, alias, alias_type, can_login, disabled, created_by, created_at)
       VALUES(?,?,?,?,0,?,?)`,
      target.account_key,
      alias,
      aliasType,
      canLogin,
      req.user.id,
      createdAt,
    );
    authority.audit(req.user.id, "admin.alias.add", target.id, { alias, alias_type: aliasType, can_login: Boolean(canLogin) });
    res.status(201).json({
      success: true,
      data: {
        id: Number(ins.lastInsertRowid),
        alias,
        alias_type: aliasType,
        can_login: Boolean(canLogin),
        disabled: false,
        created_at: createdAt,
      },
    });
  });

  router.delete("/admin/identities/:userId/aliases/:aliasId", admin, (req, res) => {
    const targetId = id(req.params.userId);
    const aliasId = id(req.params.aliasId);
    const target = authority.get("SELECT id, account_key FROM people WHERE id=? AND is_guest=0", targetId);
    if (!target) reject("用户不存在", 404);
    const row = authority.get(
      "SELECT id, alias FROM account_aliases WHERE id=? AND account_key=?",
      aliasId,
      target.account_key,
    );
    if (!row) reject("别名不存在", 404);
    authority.run("DELETE FROM account_aliases WHERE id=?", aliasId);
    authority.audit(req.user.id, "admin.alias.remove", target.id, { alias: row.alias });
    res.json({ success: true });
  });

  router.post("/admin/identities/:userId/credentials", admin, async (req, res) => {
    const targetId = id(req.params.userId);
    const target = authority.get("SELECT * FROM people WHERE id=? AND is_guest=0", targetId);
    if (!target) reject("用户不存在", 404);
    const kind = VALID_CRED_KINDS.has(String(req.body?.kind || "secondary"))
      ? String(req.body?.kind || "secondary")
      : "secondary";
    const label = text(req.body?.label || (kind === "temp_reset" ? "一次性重置密码" : "备用密码"), 48);
    const basePolicy = resolvePasswordPolicy(target);
    const reqPolicy = req.body?.charset_policy === "ascii_only" ? "ascii_only" : basePolicy;
    const effectivePolicy = basePolicy === "ascii_only" || kind === "app_password" ? "ascii_only" : reqPolicy;

    let rawPw = typeof req.body?.password === "string" ? req.body.password : "";
    let generatedOnce = null;
    if (!rawPw && Boolean(req.body?.auto_generate)) {
      rawPw = generateTempAsciiPassword(14);
      generatedOnce = rawPw;
    }
    const checked = validatePasswordForPolicy(rawPw, effectivePolicy);
    const hash = await bcrypt.hash(checked.normalized, 12);
    const createdAt = now();
    const expiresAt = typeof req.body?.expires_at === "string" && req.body.expires_at.trim()
      ? req.body.expires_at.trim().slice(0, 40)
      : (kind === "temp_reset" ? new Date(Date.now() + 72 * 3600_000).toISOString() : null);

    let credId = null;
    authority.atomic(() => {
      if (Boolean(req.body?.replace_primary)) {
        authority.run(
          "UPDATE people SET password_hash=?, password_changed_at=?, must_change_password=?, auth_epoch=auth_epoch+1 WHERE id=?",
          hash,
          createdAt,
          kind === "temp_reset" ? 1 : 0,
          target.id,
        );
        authority.run("DELETE FROM sessions WHERE user_id=?", target.id);
      } else {
        const ins = authority.run(
          `INSERT INTO account_credentials(account_key, label, kind, charset_policy, password_hash, disabled, expires_at, created_by, created_at)
           VALUES(?,?,?,?,?,0,?,?,?)`,
          target.account_key,
          label,
          kind,
          effectivePolicy,
          hash,
          expiresAt,
          req.user.id,
          createdAt,
        );
        credId = Number(ins.lastInsertRowid);
      }
      authority.audit(req.user.id, "admin.credential.issue", target.id, {
        kind,
        label,
        charset_policy: effectivePolicy,
        replace_primary: Boolean(req.body?.replace_primary),
      });
    });

    res.status(201).set("Cache-Control", "no-store").json({
      success: true,
      data: {
        id: credId,
        label,
        kind,
        charset_policy: effectivePolicy,
        expires_at: expiresAt,
        replace_primary: Boolean(req.body?.replace_primary),
        one_time_password: generatedOnce,
        created_at: createdAt,
      },
    });
  });

  router.delete("/admin/identities/:userId/credentials/:credId", admin, (req, res) => {
    const targetId = id(req.params.userId);
    const credId = id(req.params.credId);
    const target = authority.get("SELECT id, account_key FROM people WHERE id=? AND is_guest=0", targetId);
    if (!target) reject("用户不存在", 404);
    const row = authority.get(
      "SELECT id, label FROM account_credentials WHERE id=? AND account_key=?",
      credId,
      target.account_key,
    );
    if (!row) reject("凭证不存在", 404);
    authority.run("DELETE FROM account_credentials WHERE id=?", credId);
    authority.audit(req.user.id, "admin.credential.revoke", target.id, { label: row.label });
    res.json({ success: true });
  });

  router.put("/admin/identities/:userId/app-role", admin, (req, res) => {
    const targetId = id(req.params.userId);
    const target = authority.get("SELECT * FROM people WHERE id=? AND is_guest=0", targetId);
    if (!target) reject("用户不存在", 404);
    const rawApp = String(req.body?.app_id || "").trim().toLowerCase();
    const appId = normalizeAppId(rawApp);
    if (!appId) reject("无效的应用标识");
    const status = req.body?.status ?? "approved";
    if (!["revoked", "approved"].includes(status)) reject("无效授权状态");
    if (status === "approved" && (target.disabled || (getAccessCatalogMap().get(appId).requiresFamily && !target.is_family)))
      reject("成员不具备项目资格", 409);
    const roleLevel = normalizeRoleLevel(req.body?.role_level, "member");
    const scopes = parseScopeJson(req.body?.scopes);
    const note = text(req.body?.note || "", 160);
    const ts = now();

    authority.atomic(() => {
      authority.run(
        `INSERT INTO app_access_grants(account_key, app_id, status, role_level, scope_json, note, granted_by, granted_at, updated_at)
         VALUES(?,?,?,?,?,?,?,?,?)
         ON CONFLICT(account_key, app_id) DO UPDATE SET
           status=excluded.status,
           role_level=excluded.role_level,
           scope_json=excluded.scope_json,
           note=excluded.note,
           granted_by=excluded.granted_by,
           updated_at=excluded.updated_at,
           grant_version=app_access_grants.grant_version+1`,
        target.account_key,
        appId,
        status,
        roleLevel,
        JSON.stringify(scopes),
        note,
        req.user.id,
        ts,
        ts,
      );
      authority.audit(req.user.id, "admin.app_role.set", target.id, {
        app_id: appId,
        status,
        role_level: roleLevel,
        scopes,
      });
    });

    res.set("Cache-Control", "no-store").json({
      success: true,
      data: {
        account_key: target.account_key,
        app_id: appId,
        status,
        role_level: roleLevel,
        scopes,
        note,
        updated_at: ts,
      },
    });
  });
}
