import { reject } from "./core.js";
import { now } from "./database.js";

const SAFE_APP_ID = /^[a-z0-9][a-z0-9_-]{0,31}$/;

function launchUrl(value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash ? url.href : null;
  } catch { return null; }
}

export function parseAccessCatalog(raw = process.env.SUPER_AGENT_ACCESS_CATALOG_JSON) {
  const text = String(raw || "").trim();
  if (!text) return Object.freeze([]);
  try {
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed)) return Object.freeze([]);
    const out = [];
    const seen = new Set();
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const id = String(item.id || "").trim().toLowerCase();
      if (!SAFE_APP_ID.test(id) || seen.has(id)) continue;
      seen.add(id);
      if (["requiresFamily", "familyDefault"].some(k => k in item && typeof item[k] !== "boolean")) continue;
      const url = launchUrl(item.launchUrl);
      out.push(Object.freeze({
        id,
        label: String(item.label || id).trim().slice(0, 80),
        desc: String(item.desc || "").trim().slice(0, 200),
        familyDefault: item.familyDefault === true,
        requiresFamily: item.requiresFamily === true,
        ...(url ? { launchUrl: url } : {}),
        ...(["oidc","ticket","native"].includes(item.mode) ? { mode: item.mode } : {}),
        ...(["general","custom","foundation"].includes(item.moduleClass) ? { moduleClass: item.moduleClass } : {}),
        ...(["official","incubating"].includes(item.stage) ? { stage: item.stage } : {}),
      }));
    }
    return Object.freeze(out);
  } catch {
    return Object.freeze([]);
  }
}

export function getAccessCatalog() {
  return parseAccessCatalog(process.env.SUPER_AGENT_ACCESS_CATALOG_JSON);
}

export function getAccessCatalogMap() {
  return new Map(getAccessCatalog().map((item) => [item.id, item]));
}

export const ACCESS_CATALOG = getAccessCatalog();

export function normalizeAppId(raw) {
  const app = String(raw || "").trim().toLowerCase();
  return getAccessCatalogMap().has(app) ? app : "";
}

export function listGrantedApps(authority, accountKey) {
  if (!accountKey || typeof authority?.get !== "function") return [];
  try {
    const person = authority.get("SELECT account_key, role, is_guest, is_family, disabled FROM people WHERE account_key=?", accountKey);
    const catalog = getAccessCatalogMap();
    return [...catalog.keys()].filter(id => isAppGranted(authority, person, id, catalog));
  } catch { return []; }
}

export function isAppGranted(authority, person, appId, catalog = getAccessCatalogMap()) {
  if (!person || person.disabled || person.is_guest) return false;
  const spec = catalog.get(appId);
  if (!spec || (spec.requiresFamily && !person.is_family)) return false;
  if (person.role === "admin") return true;
  try {
    const row = authority.get("SELECT status FROM app_access_grants WHERE account_key=? AND app_id=?", person.account_key, appId);
    return row ? row.status === "approved" : spec.familyDefault && Boolean(person.is_family);
  } catch {
    // A missing row may inherit a default. An unavailable store may not.
    return false;
  }
}

export function submitAccessRequest(authority, c, person, rawAppId, rawReason) {
  const appId = normalizeAppId(rawAppId);
  if (!appId) reject("未知的站点或项目标识", 400);
  const spec = getAccessCatalogMap().get(appId);
  if (spec.requiresFamily && !person.is_family) reject("需要先确认家庭身份", 403);
  if (isAppGranted(authority, person, appId)) {
    return { already_granted: true, app_id: appId, app_label: spec.label };
  }
  const existing = authority.get(
    "SELECT * FROM app_access_requests WHERE account_key=? AND app_id=? AND status='pending' ORDER BY id DESC LIMIT 1",
    person.account_key,
    appId,
  );
  if (existing) {
    return { request: existing, duplicate: true };
  }
  const reason = String(rawReason || "").trim().slice(0, 300);
  const stamp = now();
  let created;
  authority.atomic(() => {
    const res = authority.run(
      `INSERT INTO app_access_requests(account_key,user_id,app_id,app_label,reason,status,created_at)
       VALUES(?,?,?,?,?,'pending',?)`,
      person.account_key,
      person.id,
      appId,
      spec.label,
      reason,
      stamp,
    );
    created = authority.get("SELECT * FROM app_access_requests WHERE id=?", Number(res.lastInsertRowid));
    authority.audit(person.id, "access.request", `${appId}:${created.id}`);
  });
  // Notify admins via site mail (best-effort; never blocks request)
  try {
    const admins = c.all("SELECT id FROM people WHERE role='admin' AND disabled=0 AND is_guest=0");
    for (const adm of admins) {
      c.run(
        `INSERT INTO letters(recipient,sender_name,subject,body,reward,delivery,created_at)
         VALUES(?,?,?,?,0,'none',?)`,
        adm.id,
        "全站审批中心",
        `新的项目访问申请：${person.username} 申请开通「${spec.label}」`,
        `申请人：${person.username}（登录账号：${person.login_name || person.username}）\n申请项目：${spec.label} (${appId})\n申请说明：${reason || "（未填写说明）"}\n请前往「账号与项目审批」面板处理。`,
        stamp,
      );
    }
  } catch {
    // Non-fatal notification failure
  }
  return { request: created, duplicate: false };
}

export function accessRoutes(router, c, auth, admin, { accountAuthority = null, logoutApp = null } = {}) {
  const authority = accountAuthority || c;

  router.get("/access/overview", auth, (req, res) => {
    const account = authority.get(
      "SELECT id, account_key, username, login_name, role, is_family, disabled, is_guest FROM people WHERE account_key=?",
      req.user.account_key,
    );
    if (!account) reject("账号不存在", 404);
    const grants = authority.all(
      "SELECT app_id, status, role_level, note, granted_at, updated_at FROM app_access_grants WHERE account_key=?",
      account.account_key,
    );
    const grantByApp = new Map(grants.map((g) => [g.app_id, g]));
    const requests = authority.all(
      "SELECT id, app_id, app_label, reason, status, review_note, created_at, reviewed_at FROM app_access_requests WHERE account_key=? ORDER BY id DESC LIMIT 50",
      account.account_key,
    );
    const pendingByApp = new Map();
    for (const r of requests) {
      if (r.status === "pending" && !pendingByApp.has(r.app_id)) pendingByApp.set(r.app_id, r);
    }
    const items = getAccessCatalog().map((spec) => {
      const granted = isAppGranted(authority, account, spec.id);
      const grant = grantByApp.get(spec.id) || null;
      const pending = pendingByApp.get(spec.id) || null;
      return {
        ...spec,
        launchUrl: granted ? spec.launchUrl : undefined,
        status: granted ? "approved" : pending ? "pending" : grant?.status === "revoked" ? "revoked" : "none",
        role_level: grant?.role_level || (account.role === "admin" ? "admin" : "member"),
        pending_request_id: pending?.id || null,
        updated_at: grant?.updated_at || pending?.created_at || null,
      };
    });
    res.json({
      success: true,
      data: {
        account_key: account.account_key,
        login_name: account.login_name || account.username,
        items,
        requests,
      },
    });
  });

  router.post("/access/requests", auth, (req, res) => {
    const account = authority.get(
      "SELECT id, account_key, username, login_name, role, is_family, disabled, is_guest FROM people WHERE account_key=?",
      req.user.account_key,
    );
    if (!account) reject("账号不存在", 404);
    const out = submitAccessRequest(authority, c, account, req.body?.app_id, req.body?.reason);
    res.status(out.duplicate || out.already_granted ? 200 : 201).json({ success: true, data: out });
  });

  router.get("/admin/access/overview", admin, (req, res) => {
    const requests = authority.all(
      `SELECT r.id, r.account_key, r.user_id, r.app_id, r.app_label, r.reason, r.status,
              r.review_note, r.created_at, r.reviewed_at,
              p.username, p.login_name, p.is_family, p.role
         FROM app_access_requests r
         JOIN people p ON p.id = r.user_id
        ORDER BY CASE r.status WHEN 'pending' THEN 0 ELSE 1 END, r.id DESC
        LIMIT 200`,
    );
    const grants = authority.all(
      `SELECT g.account_key, g.app_id, g.status, g.role_level, g.note, g.granted_at, g.updated_at,
              p.id AS user_id, p.username, p.login_name
         FROM app_access_grants g
         JOIN people p ON p.account_key = g.account_key
        ORDER BY p.id, g.app_id`,
    );
    const users = authority.all(
      `SELECT id, account_key, username, login_name, role, is_family, disabled, created_at
         FROM people
        WHERE is_guest = 0
        ORDER BY id ASC
        LIMIT 300`,
    );
    const catalog = getAccessCatalog();
    const specs = new Map(catalog.map(spec => [spec.id, spec]));
    const statusByUser = new Map(grants.map(g => [JSON.stringify([g.account_key, g.app_id]), g]));
    const lookup = { get: (_sql, user, app) => statusByUser.get(JSON.stringify([user, app])) };
    res.json({
      success: true,
      data: {
        catalog,
        logoutApp,
        requests,
        grants,
        users: users.map(user => ({
          ...user,
          effective: Object.fromEntries(catalog.map(spec => [spec.id, isAppGranted(lookup, user, spec.id, specs)])),
        })),
      },
    });
  });

  router.post("/admin/access/requests/:id/review", admin, (req, res) => {
    const reqId = Number(req.params.id);
    if (!Number.isSafeInteger(reqId) || reqId <= 0) reject("无效审批单编号");
    const decision = String(req.body?.decision || "").trim().toLowerCase();
    if (!["approved", "rejected"].includes(decision)) reject("审批决定必须为 approved 或 rejected");
    const reviewNote = String(req.body?.review_note || "").trim().slice(0, 300);
    const stamp = now();
    let targetReq;
    let applicant;
    authority.atomic(() => {
      targetReq = authority.get("SELECT * FROM app_access_requests WHERE id=?", reqId);
      if (!targetReq) reject("审批单不存在", 404);
      if (targetReq.status !== "pending") reject("该申请已处理，无需重复审批", 409);
      applicant = authority.get("SELECT * FROM people WHERE id=?", targetReq.user_id);
      authority.run(
        "UPDATE app_access_requests SET status=?, reviewer_id=?, review_note=?, reviewed_at=? WHERE id=?",
        decision,
        req.user.id,
        reviewNote,
        stamp,
        reqId,
      );
      if (decision === "approved") {
        const spec = getAccessCatalogMap().get(targetReq.app_id);
        if (!spec || !applicant || applicant.disabled || applicant.is_guest || applicant.account_key !== targetReq.account_key ||
            (spec.requiresFamily && !applicant.is_family)) reject("成员或项目资格已变化，请刷新", 409);
        authority.run(
          `INSERT INTO app_access_grants(account_key,app_id,status,role_level,note,granted_by,granted_at,updated_at)
           VALUES(?,?,'approved','member',?,?,?,?)
           ON CONFLICT(account_key,app_id) DO UPDATE SET status='approved', note=excluded.note, granted_by=excluded.granted_by, updated_at=excluded.updated_at, grant_version=app_access_grants.grant_version+1`,
          targetReq.account_key,
          targetReq.app_id,
          reviewNote,
          req.user.id,
          stamp,
          stamp,
        );
      }
      authority.audit(req.user.id, `access.${decision}`, `${targetReq.app_id}:${targetReq.user_id}`);
    });
    // Notify applicant via site mail (best-effort)
    try {
      const localUser = c.get("SELECT id FROM people WHERE account_key=?", targetReq.account_key);
      if (localUser) {
        const verdict = decision === "approved" ? "已获批准" : "未通过审批";
        c.run(
          `INSERT INTO letters(recipient,sender_name,subject,body,reward,delivery,created_at)
           VALUES(?,?,?,?,0,'none',?)`,
          localUser.id,
          "全站审批中心",
          `项目访问申请${verdict}：${targetReq.app_label}`,
          `您申请的「${targetReq.app_label}」访问权限${verdict}。${reviewNote ? `\n审批备注：${reviewNote}` : ""}`,
          stamp,
        );
      }
    } catch {
      // Non-fatal
    }
    res.json({ success: true, data: { id: reqId, status: decision } });
  });

  router.put("/admin/access/grants", admin, (req, res) => {
    const accountKey = String(req.body?.account_key || "").trim();
    const appId = normalizeAppId(req.body?.app_id);
    const status = String(req.body?.status || "").trim().toLowerCase();
    let roleLevel = req.body?.role_level;
    if (roleLevel !== undefined && !["member", "viewer", "editor", "admin"].includes(roleLevel))
      reject("无效项目角色", 400);
    const note = String(req.body?.note || "").trim().slice(0, 200);
    if (!accountKey || !appId || !["approved", "revoked"].includes(status)) {
      reject("参数无效：需要 account_key、有效 app_id 及 status (approved/revoked)");
    }
    const person = authority.get(
      "SELECT id, account_key, username, is_family, role, disabled FROM people WHERE account_key=? AND is_guest=0",
      accountKey,
    );
    if (!person) reject("账号不存在", 404);
    const stamp = now();
    authority.atomic(() => {
      if (status === "approved" && (person.disabled || (getAccessCatalogMap().get(appId).requiresFamily && !person.is_family)))
        reject("成员不具备项目资格", 409);
      const prior = authority.get("SELECT status, role_level, updated_at FROM app_access_grants WHERE account_key=? AND app_id=?", accountKey, appId);
      if (Object.hasOwn(req.body, "expected_updated_at") && (prior?.updated_at ?? null) !== req.body.expected_updated_at)
        reject("授权已变化，请刷新", 409);
      roleLevel = status === "revoked" ? prior?.role_level ?? "member" : roleLevel ?? prior?.role_level ?? "member";
      authority.run(
        `INSERT INTO app_access_grants(account_key,app_id,status,role_level,note,granted_by,granted_at,updated_at)
         VALUES(?,?,?,?,?,?,?,?)
         ON CONFLICT(account_key,app_id) DO UPDATE SET status=excluded.status, role_level=excluded.role_level, note=excluded.note, granted_by=excluded.granted_by, updated_at=excluded.updated_at, grant_version=app_access_grants.grant_version+1`,
        accountKey,
        appId,
        status,
        roleLevel,
        note,
        req.user.id,
        stamp,
        stamp,
      );
      if (status === "approved") {
        authority.run(
          "UPDATE app_access_requests SET status='approved', reviewer_id=?, review_note=?, reviewed_at=? WHERE account_key=? AND app_id=? AND status='pending'",
          req.user.id,
          note || "管理员直接授权",
          stamp,
          accountKey,
          appId,
        );
      }
      authority.audit(req.user.id, `access.grant.${status}`, `${appId}:${person.id}`);
    });
    res.json({ success: true, data: { account_key: accountKey, app_id: appId, status, role_level: roleLevel } });
  });
}
