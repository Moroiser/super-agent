import { PRODUCT_EVENT_NAMESPACE } from "../../../shared/identity.js";
import { instance } from "../config/instance.js";
export const SESSION_KEY = "super_agent_session_v2";
export const NAVIGATION_EVENT = PRODUCT_EVENT_NAMESPACE + "navigation";
// Compatibility: browser sessions issued before the brand rename remain valid.
export const LEGACY_SESSION_KEY = "super_agent_session_legacy_v2";
export const ANCIENT_SESSION_KEY = "super_agent_session_legacy_v1";
export const COMPAT_SESSION_KEYS = Object.freeze([...new Set([LEGACY_SESSION_KEY, ANCIENT_SESSION_KEY, ...(instance.legacySessionKeys || [])])]);
export function readSession() {
  try {
    let raw = localStorage.getItem(SESSION_KEY);
    if (!raw) {
      for (const oldKey of COMPAT_SESSION_KEYS) {
        raw = localStorage.getItem(oldKey);
        if (raw) {
          // Retain existing authenticated sessions while adopting the new name.
          localStorage.setItem(SESSION_KEY, raw);
          break;
        }
      }
    }
    if (raw) for (const oldKey of COMPAT_SESSION_KEYS) localStorage.removeItem(oldKey);
    return JSON.parse(raw || "null");
  } catch {
    return null;
  }
}
async function idempotencyFingerprint(sessionId, path, body) {
  if (!globalThis.crypto?.subtle?.digest)
    throw new Error("当前浏览器不支持安全的交易请求标识，无法提交此操作");
  const payload = JSON.stringify({ sessionId: sessionId ?? null, path, body: body || {} });
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function api(path, { method = "GET", body, signal } = {}) {
  if (path.startsWith("/api/") && !path.startsWith("/api/v2/"))
    path = "/api/v2/" + path.slice(5);
  const session = readSession(),
    token = session?.token;
  const headers = {};
  if (token) headers.Authorization = "Bearer " + token;
  const financial =
    method === "POST" && /\/gift$|\/mail\/claim-all$|\/admin\/mail$/.test(path);
  let pendingKey = null;
  if (financial) {
    const fingerprint = await idempotencyFingerprint(session?.id, path, body);
    pendingKey = SESSION_KEY + ".pending." + fingerprint;
    const legacySuffix = ".pending." + session?.id + ":" + path + ":" + JSON.stringify(body || {});
    const legacyKeys = [SESSION_KEY, ...COMPAT_SESSION_KEYS].map((name) => name + legacySuffix);
    let key = localStorage.getItem(pendingKey);
    for (const prior of legacyKeys) key ||= localStorage.getItem(prior);
    if (!key) key = globalThis.crypto.randomUUID();
    localStorage.setItem(pendingKey, key);
    for (const prior of legacyKeys) localStorage.removeItem(prior);
    headers["Idempotency-Key"] = key;
  }
  if (body && !(body instanceof FormData))
    headers["Content-Type"] = "application/json";
  const response = await fetch(path, {
    method,
    headers,
    body:
      body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    signal: signal || AbortSignal.timeout(20000),
  });
  const payload = await response
    .json()
    .catch(() => ({ error: "服务没有返回可读取的数据" }));
  if (financial && response.status < 500) localStorage.removeItem(pendingKey);
  if (!response.ok || payload.success === false) {
    const e = new Error(
      typeof payload.error === "string"
        ? payload.error
        : payload.error?.message || "请求失败，请稍后重试",
    );
    e.status = response.status;
    throw e;
  }
  return payload;
}
export function trackInteraction(action, { surface, entityType = null, entityId = null, metadata = {} } = {}) {
  if (!readSession()?.token) return;
  api("/api/interactions", {
    method: "POST",
    body: {
      action,
      surface,
      entity_type: entityType,
      entity_id: entityId == null ? null : String(entityId),
      metadata,
    },
  }).catch(() => {});
}
export const num = (v) =>
  v == null
    ? "—"
    : Number(v).toLocaleString("zh-CN", { maximumSignificantDigits: 7 });
export function formatInterval(milliseconds) {
  const seconds = Number(milliseconds) / 1000;
  if (!Number.isFinite(seconds) || seconds <= 0) return "已调度";
  const minutes = seconds / 60;
  if (minutes >= 1440) return "每 " + num(minutes / 1440) + " 天";
  if (minutes >= 60) return "每 " + num(minutes / 60) + " 小时";
  if (minutes >= 1) return "每 " + num(minutes) + " 分钟";
  return "每 " + num(seconds) + " 秒";
}
export const date = (v) => {
  if (!v) return "";
  const raw = String(v).trim();
  const dateOnly = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) return `${dateOnly[1]}/${dateOnly[2]}/${dateOnly[3]}`;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  const hasClock = /(?:T|\s)\d{1,2}:\d{2}/.test(raw);
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(hasClock ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}),
  }).format(parsed);
};
export function mediaUrl(url) {
  if (typeof url !== "string") return "";
  try {
    const p = new URL(url, location.origin);
    return ["https:", "http:"].includes(p.protocol) ? p.href : "";
  } catch {
    return "";
  }
}
export function route(path, { replace = false } = {}) {
  const next = new URL(path, location.origin);
  if (next.pathname === "/") next.pathname = "/community";
  history[replace ? "replaceState" : "pushState"]({}, "", next.pathname + next.search);
  window.dispatchEvent(new Event(NAVIGATION_EVENT));
}
export function download(name, text) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
