import { createHash } from "node:crypto";
import { now } from "./database.js";

export function reject(message, status = 400) {
  const e = new Error(message);
  e.status = status;
  throw e;
}
export function id(value) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1) reject("无效编号");
  return n;
}
export function text(value, max, required = true) {
  if (typeof value !== "string") reject("请输入文本");
  const s = value.trim();
  if ((required && !s) || s.length > max) reject("内容为空或超出长度限制");
  return s;
}
export const digest = (value) =>
  createHash("sha256").update(value).digest("hex");
export const publicUser = (u) => ({
  id: u.id,
  username: u.username,
  avatar: u.avatar,
  role: u.role,
  created_at: u.created_at,
  isAdmin: u.role === "admin" && !u.is_guest,
  isGuest: Boolean(u.is_guest),
  isFamily: Boolean(u.is_family) && !u.is_guest,
});
export const pair = (a, b) => (a < b ? [a, b] : [b, a]);

export function createCore(db) {
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const atomic = (fn) => db.transaction(fn).immediate();
  function person(userId) {
    const p = get("SELECT * FROM people WHERE id=? AND disabled=0", id(userId));
    if (!p) reject("用户不存在或账号已停用", 404);
    return p;
  }
  function blocked(a, b) {
    return !!get(
      "SELECT 1 FROM connections WHERE kind='block' AND ((source=? AND target=?) OR (source=? AND target=?))",
      a,
      b,
      b,
      a,
    );
  }
  function friends(a, b) {
    return (
      !blocked(a, b) &&
      all(
        "SELECT source FROM connections WHERE kind='follow' AND ((source=? AND target=?) OR (source=? AND target=?))",
        a,
        b,
        b,
        a,
      ).length === 2
    );
  }
  function transfer(userId, amount, kind, reference, counterparty = null) {
    if (!db.inTransaction)
      throw new Error("Ledger writes require a transaction");
    if (!Number.isSafeInteger(amount)) reject("积分必须为整数");
    const wallet = get("SELECT balance FROM wallets WHERE user_id=?", userId);
    if (!wallet) reject("账本缺失，请联系管理员", 409);
    const balance = wallet.balance + amount;
    if (
      !Number.isSafeInteger(balance) ||
      balance < 0 ||
      balance > 2_000_000_000
    )
      reject("积分余额不足或超出范围", 409);
    run(
      "INSERT INTO ledger(user_id,amount,balance_after,kind,reference,counterparty,created_at) VALUES(?,?,?,?,?,?,?)",
      userId,
      amount,
      balance,
      kind,
      reference,
      counterparty,
      now(),
    );
    run("UPDATE wallets SET balance=? WHERE user_id=?", balance, userId);
    return balance;
  }
  function once(req, fn) {
    const key = req.get("Idempotency-Key");
    if (!key || !/^[a-zA-Z0-9_-]{16,100}$/.test(key))
      reject("请求缺少操作编号，请刷新后重试");
    const fingerprint = digest(
      req.method + req.path + JSON.stringify(req.body || {}),
    );
    return atomic(() => {
      const prior = get(
        "SELECT * FROM actions WHERE user_id=? AND request_key=?",
        req.user.id,
        key,
      );
      if (prior) {
        if (prior.fingerprint !== fingerprint)
          reject("同一操作编号不能用于不同请求", 409);
        return JSON.parse(prior.response);
      }
      const result = fn(key);
      run(
        "INSERT INTO actions VALUES(?,?,?,?,?)",
        req.user.id,
        key,
        fingerprint,
        JSON.stringify(result),
        now(),
      );
      return result;
    });
  }
  function audit(actor, action, target, details = {}) {
    run(
      "INSERT INTO audit(actor,action,target,details,created_at) VALUES(?,?,?,?,?)",
      actor,
      action,
      String(target),
      JSON.stringify(details),
      now(),
    );
  }
  function interaction(userId, action, surface, entityType = null, entityId = null, metadata = {}) {
    run(
      "INSERT INTO interaction_events(user_id,action,surface,entity_type,entity_id,metadata,created_at) VALUES(?,?,?,?,?,?,?)",
      userId || null,
      String(action),
      String(surface),
      entityType == null ? null : String(entityType),
      entityId == null ? null : String(entityId),
      JSON.stringify(metadata || {}),
      now(),
    );
  }
  return {
    db,
    get,
    all,
    run,
    atomic,
    person,
    blocked,
    friends,
    transfer,
    once,
    audit,
    interaction,
  };
}
