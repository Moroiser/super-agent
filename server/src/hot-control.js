import { readFileSync } from "node:fs";
import { digest, reject } from "./core.js";
import { now } from "./database.js";
import { enabledVerticals, verticalById, hotOriginsFromEnv } from "../../shared/verticals.js";
import { extractDiscoveryCandidates, isBackwardHomepageCandidate, isStableDiscoveredSource, normalizeDiscoveryUrl } from "./source-discovery.js";
import { fetchPublicText } from "./public-fetch.js";

function envSuffix(fieldId) {
  return String(fieldId || "").toUpperCase().replace(/[^A-Z0-9]+/g, "_");
}

function stripTrailingSlash(value) {
  return String(value || "").replace(/\/+$/, "");
}

export function hotTargetsFromVerticals({
  fieldIds,
  publicOrigin,
  env = process.env,
} = {}) {
  return enabledVerticals(fieldIds, hotOriginsFromEnv(env)).flatMap((vertical) => {
    const news = vertical.modules.find((item) => item.id === "news" && item.externalUrl);
    const admin = vertical.modules.find((item) => item.id === "admin" && item.externalUrl);
    if (!news || !admin) return [];
    const suffix = envSuffix(vertical.id);
    const baseKey = `SUPER_AGENT_HOT_${suffix}_BASE_URL`;
    const passwordKey = `SUPER_AGENT_HOT_${suffix}_ADMIN_PASSWORD`;
    const envFileKey = `SUPER_AGENT_HOT_${suffix}_ADMIN_ENV_FILE`;
    const baseUrl = stripTrailingSlash(
      env[baseKey] || news.externalUrl,
    );
    return [{
      id: vertical.id,
      label: vertical.label,
      baseUrl,
      adminUrl: admin.externalUrl,
      credentialConfigured: Boolean(env[passwordKey] || env[envFileKey]),
    }];
  });
}

// Shared native session cookies may only be issued under the operator's explicit
// existing cookie domain. Never guess a registrable domain from a hostname.
export function nativeHotCookieScope(adminUrl, publicOrigin, cookieDomain) {
  try {
    const portal = new URL(publicOrigin);
    const target = new URL(adminUrl, portal.origin);
    if (portal.protocol !== "https:" || target.protocol !== "https:") return null;
    if (portal.origin === target.origin) return {path: "/"};
    const domain = String(cookieDomain || "").trim().toLowerCase().replace(/^\./, "");
    if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(domain)) return null;
    const belongs = hostname => hostname === domain || hostname.endsWith("." + domain);
    if (!belongs(portal.hostname) || !belongs(target.hostname)) return null;
    return {path: "/", domain: "." + domain};
  } catch { return null; }
}

function readEnvValue(path, key, readFile = readFileSync) {
  const body = readFile(path, "utf8");
  for (const raw of String(body).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const index = line.indexOf("=");
    if (line.slice(0, index).trim() !== key) continue;
    let value = line.slice(index + 1).trim();
    if (value.length >= 2 && value[0] === value.at(-1) && ['"', "'"].includes(value[0]))
      value = value.slice(1, -1);
    return value;
  }
  return "";
}

export function hotAdminPassword(fieldId, {
  env = process.env,
  readFile = readFileSync,
} = {}) {
  const suffix = envSuffix(fieldId);
  const direct = String(env[`SUPER_AGENT_HOT_${suffix}_ADMIN_PASSWORD`] || "");
  if (direct) return direct;
  const envFile = String(env[`SUPER_AGENT_HOT_${suffix}_ADMIN_ENV_FILE`] || "");
  return envFile ? readEnvValue(envFile, "ADMIN_PASSWORD", readFile) : "";
}

export const DEFAULT_RESEARCH_SOURCE_ID = "research-backfill";
export const MAX_EXTERNAL_INGEST_ITEMS = 50;
const INGEST_PLACEHOLDER_RX = /^(|changeme|change-me|placeholder|xxx+|todo|test|dev|your[-_]?token.*)$/i;

function validIngestToken(value) {
  const token = String(value || "").trim();
  return token.length >= 16 && !INGEST_PLACEHOLDER_RX.test(token) ? token : "";
}

export function hotIngestToken(fieldId, {
  env = process.env,
  readFile = readFileSync,
} = {}) {
  const suffix = envSuffix(fieldId);
  const direct = validIngestToken(env["SUPER_AGENT_HOT_" + suffix + "_INGEST_TOKEN"]);
  if (direct) return direct;
  for (const key of [
    "SUPER_AGENT_HOT_" + suffix + "_INGEST_ENV_FILE",
    "SUPER_AGENT_HOT_" + suffix + "_ADMIN_ENV_FILE",
    "SUPER_AGENT_HOT_" + suffix + "_LOGIN_ENV_FILE",
  ]) {
    const envFile = String(env[key] || "").trim();
    if (!envFile) continue;
    try {
      const token = validIngestToken(readEnvValue(envFile, "INGEST_TOKEN", readFile));
      if (token) return token;
    } catch {
      // Missing or unreadable env file falls through to the next candidate.
    }
  }
  return "";
}

function isDisallowedIngestHost(hostname) {
  const host = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal"))
    return true;
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
  if (host === "::1" || host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd")) return true;
  return false;
}

export class AihotIngestClient {
  constructor({ baseUrl, token, fetchImpl = fetch }) {
    this.baseUrl = stripTrailingSlash(baseUrl);
    this.token = validIngestToken(token);
    this.fetchImpl = fetchImpl;
  }

  url(path) {
    return this.baseUrl + (path.startsWith("/") ? path : "/" + path);
  }

  async ingestItems({
    sourceId = DEFAULT_RESEARCH_SOURCE_ID,
    sourceName,
    items = [],
  } = {}) {
    if (!this.token) throw new Error("AIHot 外部注入 INGEST_TOKEN 未配置");
    const cleanSourceId = String(sourceId || "").trim().slice(0, 120);
    if (!cleanSourceId) throw new Error("外部注入缺少 sourceId");
    if (!Array.isArray(items) || !items.length) throw new Error("外部注入缺少 items");
    if (items.length > MAX_EXTERNAL_INGEST_ITEMS)
      throw new Error("单次外部注入最多 " + MAX_EXTERNAL_INGEST_ITEMS + " 条");
    const response = await this.fetchImpl(this.url("/api/ingest/items"), {
      method: "POST",
      headers: {
        Authorization: "Bearer " + this.token,
        Accept: "application/json",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sourceId: cleanSourceId,
        ...(sourceName ? { sourceName: String(sourceName).trim().slice(0, 200) } : {}),
        items,
      }),
    });
    const payload = await responseJson(response);
    if (!response.ok) {
      const detail = payload?.error || payload?.detail || ("HTTP " + response.status);
      throw new Error("AIHot 外部注入失败：" + detail);
    }
    return {
      ok: true,
      created: Math.max(0, Number(payload?.created) || 0),
    };
  }
}

async function responseJson(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { detail: text.slice(0, 300) };
  }
}

export class AihotAdminClient {
  constructor({ baseUrl, password, fetchImpl = fetch }) {
    this.baseUrl = stripTrailingSlash(baseUrl);
    this.password = String(password || "");
    this.fetchImpl = fetchImpl;
    this.cookie = "";
    this.csrf = "";
  }

  url(path) {
    return this.baseUrl + (path.startsWith("/") ? path : `/${path}`);
  }

  async authenticate() {
    if (!this.password) throw new Error("AIHot 管理员凭据未配置");
    const body = new URLSearchParams({ password: this.password, return: "/admin" });
    const login = await this.fetchImpl(this.url("/api/auth/password"), {
      method: "POST",
      redirect: "manual",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
    });
    if (![302, 303].includes(login.status))
      throw new Error(`AIHot 管理员登录失败（HTTP ${login.status}）`);
    const setCookie = login.headers.get("set-cookie") || "";
    this.cookie = setCookie.split(";")[0]?.trim() || "";
    if (!this.cookie) throw new Error("AIHot 登录未返回会话 Cookie");
    const me = await this.fetchImpl(this.url("/api/admin/me"), {
      headers: { Cookie: this.cookie, Accept: "application/json" },
    });
    if (!me.ok) throw new Error(`AIHot 管理员会话确认失败（HTTP ${me.status}）`);
    const principal = await responseJson(me);
    this.csrf = String(principal?.csrf || "");
    if (!this.csrf) throw new Error("AIHot 管理员会话缺少 CSRF token");
  }

  async request(path, { method = "GET", body } = {}, retry = true) {
    if (!this.cookie || !this.csrf) await this.authenticate();
    const write = !["GET", "HEAD"].includes(method);
    const response = await this.fetchImpl(this.url(path), {
      method,
      headers: {
        Cookie: this.cookie,
        Accept: "application/json",
        ...(write ? { "content-type": "application/json", "x-csrf-token": this.csrf } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (response.status === 401 && retry) {
      this.cookie = "";
      this.csrf = "";
      await this.authenticate();
      return this.request(path, { method, body }, false);
    }
    const payload = await responseJson(response);
    if (!response.ok) {
      const detail = payload?.detail || payload?.error || `HTTP ${response.status}`;
      throw new Error(`AIHot 请求失败：${detail}`);
    }
    return payload;
  }

  previewSource(payload) {
    return this.request("/api/admin/sources/preview", { method: "POST", body: payload });
  }

  createSource(payload) {
    return this.request("/api/admin/sources", { method: "POST", body: payload });
  }

  listSources(page = 1) {
    return this.request(`/api/admin/sources?page=${Math.max(1, Number(page) || 1)}`);
  }

  sourceDetail(id) {
    return this.request(`/api/admin/sources/${encodeURIComponent(id)}`);
  }
}

export function createHotControlService({
  fieldIds,
  publicOrigin,
  env = process.env,
  readFile = readFileSync,
  fetchImpl = fetch,
} = {}) {
  const targets = hotTargetsFromVerticals({ fieldIds, publicOrigin, env });
  const byId = new Map(targets.map((target) => [target.id, target]));
  const clients = new Map();
  const ingestClients = new Map();

  function target(fieldId) {
    const item = byId.get(String(fieldId || ""));
    if (!item) reject("此领域没有挂载 AIHot 实例", 404);
    return item;
  }

  function client(fieldId) {
    const item = target(fieldId);
    if (clients.has(item.id)) return clients.get(item.id);
    const password = hotAdminPassword(item.id, { env, readFile });
    if (!password) reject("此 Hot 尚未配置后台同步凭据", 409);
    const value = new AihotAdminClient({ baseUrl: item.baseUrl, password, fetchImpl });
    clients.set(item.id, value);
    return value;
  }

  function ingestConfigured(fieldId) {
    const item = byId.get(String(fieldId || ""));
    if (!item) return false;
    return Boolean(hotIngestToken(item.id, { env, readFile }));
  }

  function ingestClient(fieldId) {
    const item = target(fieldId);
    if (ingestClients.has(item.id)) return ingestClients.get(item.id);
    const token = hotIngestToken(item.id, { env, readFile });
    if (!token) reject("此 HOT 尚未配置外部注入凭据（INGEST_TOKEN）", 409);
    const value = new AihotIngestClient({ baseUrl: item.baseUrl, token, fetchImpl });
    ingestClients.set(item.id, value);
    return value;
  }

  return Object.freeze({
    // The browser and the source flywheel must never share a native admin session.
    async browserSession(fieldId) {
      const item = target(fieldId);
      const password = hotAdminPassword(item.id, { env, readFile })
        || (env["SUPER_AGENT_HOT_" + envSuffix(item.id) + "_LOGIN_ENV_FILE"]
          ? readEnvValue(env["SUPER_AGENT_HOT_" + envSuffix(item.id) + "_LOGIN_ENV_FILE"], "ADMIN_PASSWORD", readFile)
          : "");
      if (!password) reject("此 HOT 尚未配置免登录凭据", 409);
      const value = new AihotAdminClient({ baseUrl: item.baseUrl, password, fetchImpl });
      await value.authenticate();
      const match = /^aihot_admin=([A-Za-z0-9_-]{43})$/.exec(value.cookie);
      if (!match) reject("原生后台没有返回有效的管理员会话", 502);
      return { token: match[1], path: item.adminUrl };
    },
    browserCookieScope(fieldId) {
      return nativeHotCookieScope(target(fieldId).adminUrl, publicOrigin, env.SUPER_AGENT_COOKIE_DOMAIN);
    },
    targets: Object.freeze(targets),
    target,
    client,
    ingestConfigured,
    ingestClient,
    async remoteOverview(fieldId) {
      const item = target(fieldId);
      const remote = await client(fieldId).listSources(1);
      return { target: item, totals: remote?.totals || { total: 0, enabled: 0, failing: 0, degraded: 0 } };
    },
    async runFlywheel(c, fieldId, options = {}) {
      const vertical = verticalById(fieldId);
      const terms = vertical?.sourceDiscovery?.terms || [];
      const autoSyncTerms = vertical?.sourceDiscovery?.autoSyncTerms || [];
      const excludeTerms = vertical?.sourceDiscovery?.excludeTerms || [];
      const excludeUrls = vertical?.sourceDiscovery?.excludeUrls || [];
      return runHotSourceFlywheel(c, fieldId, client(fieldId), { terms, autoSyncTerms, excludeTerms, excludeUrls, ...options });
    },
    async ingestResearchItems(c, fieldId, options = {}) {
      const item = target(fieldId);
      const vertical = verticalById(fieldId);
      const excludeUrls = vertical?.sourceDiscovery?.excludeUrls || [];
      const dryRun = Boolean(options.dryRun);
      const clientOrNull = dryRun ? null : ingestClient(fieldId);
      return ingestHotResearchItems(c, fieldId, clientOrNull, {
        sourceId: options.sourceId || DEFAULT_RESEARCH_SOURCE_ID,
        sourceName: options.sourceName || (item.label + " 外部定向研究补漏"),
        excludeUrls,
        ...options,
        dryRun,
      });
    },
  });
}

function payloadIdentity(payload) {
  const kind = String(payload?.kind || "");
  const config = payload?.config && typeof payload.config === "object" ? payload.config : {};
  if (kind === "x_search") {
    const match = /from:([A-Za-z0-9_]{1,15})/.exec(String(config.query || ""));
    return match ? `x:${match[1].toLowerCase()}` : `x-query:${digest(String(config.query || ""))}`;
  }
  if (kind === "mp_account") {
    const account = String(config.ghid || config.wxid || "").trim().toLowerCase();
    return account ? `mp:${account}` : null;
  }
  const raw = config.feedUrl ?? config.url ?? config.listUrl ?? config.endpoint ?? null;
  if (raw) return normalizeDiscoveryUrl(String(raw)) || String(raw).trim();
  return payload?.id ? `${kind || "source"}:${String(payload.id)}` : null;
}


function normalizedUrlIdentity(raw) {
  const normalized = normalizeDiscoveryUrl(String(raw || ""));
  if (!normalized) return String(raw || "").trim();
  try {
    const url = new URL(normalized);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const port = url.port ? ":" + url.port : "";
    return host + port + url.pathname + url.search;
  } catch {
    return normalized;
  }
}

function reconciliationIdentity(payload) {
  const config = payload?.config && typeof payload.config === "object" ? payload.config : {};
  const raw = config.feedUrl ?? config.url ?? config.listUrl ?? config.endpoint ?? null;
  return raw ? normalizedUrlIdentity(raw) : payloadIdentity(payload);
}

function excludedReviewedUrl(url, excludeUrls = []) {
  const identity = normalizedUrlIdentity(url);
  return Boolean(identity) && excludeUrls.some((value) => normalizedUrlIdentity(value) === identity);
}

function cleanPayload(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) reject("候选信源缺少 AIHot source payload");
  const payload = structuredClone(value);
  if (!String(payload.id || "").trim() || !String(payload.name || "").trim() || !String(payload.kind || "").trim())
    reject("候选信源必须包含 id、name、kind");
  if (!["rss", "web_list"].includes(payload.kind))
    reject("飞轮当前只接管公开 RSS 与网页列表信源；其它 AIHot 信源类型继续由 Hot 后台管理");
  if (!payload.config || typeof payload.config !== "object" || Array.isArray(payload.config))
    reject("候选信源 config 必须为对象");
  return payload;
}

function sourcePayloadId(fieldId, candidate) {
  const normalized = normalizeDiscoveryUrl(candidate.url) || String(candidate.url || "");
  let stem = "source";
  try {
    const url = new URL(normalized);
    stem = `${url.hostname}-${url.pathname}`;
  } catch {}
  stem = stem
    .toLowerCase()
    .replace(/^www\./, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 52) || "source";
  const prefix = String(fieldId).toLowerCase().replace(/[^a-z0-9]+/g, "-") || "hot";
  return `${prefix}-${stem}-${digest(normalized).slice(0, 10)}`.slice(0, 79);
}

export function discoveredCandidatePayload(fieldId, candidate) {
  const url = normalizeDiscoveryUrl(candidate?.url);
  if (!url) return null;
  const rss = candidate.acquisition_type === "rss_atom";
  return {
    id: sourcePayloadId(fieldId, candidate),
    name: String(candidate.label || new URL(url).hostname).trim().slice(0, 200),
    kind: rss ? "rss" : "web_list",
    config: rss ? { feedUrl: url } : { url, parseMode: "html" },
    tier: "T2",
    participation_mode: "editorial",
    interval_minutes: 60,
    first_party: false,
    tags: ["discovered", String(fieldId)],
    site_fulltext: false,
    syndicate_fulltext: false,
  };
}

function sourceSeedUrl(source) {
  const config = source?.config || {};
  if (source?.kind === "web_list") return normalizeDiscoveryUrl(config.url);
  if (source?.kind === "rss") return normalizeDiscoveryUrl(config.feedUrl);
  return null;
}

function excludedDiscoveryCandidate(candidate, excludeTerms = []) {
  if (!excludeTerms.length) return false;
  let haystack = String(candidate?.label || "");
  try {
    const url = new URL(String(candidate?.url || ""));
    let path = url.pathname;
    try { path = decodeURIComponent(path); } catch {}
    haystack += " " + path + " " + url.search;
  } catch {
    haystack += " " + String(candidate?.url || "");
  }
  const normalized = haystack.toLocaleLowerCase("en");
  return excludeTerms.some((term) => {
    const value = String(term || "").trim().toLocaleLowerCase("en");
    return value && normalized.includes(value);
  });
}

function candidateSuppression(fieldId, payload, provenance = []) {
  if (!payload) return "候选缺少可验证的公开来源";
  const rawUrl = payload.kind === "rss" ? payload?.config?.feedUrl : payload?.config?.url;
  const url = normalizeDiscoveryUrl(rawUrl);
  if (!url) return "候选缺少可验证的公开来源 URL";
  const name = String(payload.name || "");
  const discovery = verticalById(fieldId)?.sourceDiscovery || {};
  const excludeTerms = discovery.excludeTerms || [];
  const excludeUrls = discovery.excludeUrls || [];
  if (excludedReviewedUrl(url, excludeUrls)) return "命中当前领域精确排除 URL";
  if (excludedDiscoveryCandidate({ url, label: name }, excludeTerms)) return "命中当前领域排除规则";
  if (payload.kind === "rss") return null;
  if (provenance.some((edge) => isBackwardHomepageCandidate(url, edge?.evidence_url)))
    return "由已验证子栏目反向发现的站点首页";
  if (!isStableDiscoveredSource(url, name)) return "当前规则判定为详情页或非稳定栏目";
  return null;
}

function htmlAdapterFailure(payload, message) {
  if (payload?.kind !== "web_list") return null;
  const text = String(message || "");
  if (!/no items matched \(html\)/i.test(text)) return null;
  return "AIHot 未识别出列表条目；需精确列表选择器或正式 Feed";
}

const ADAPTER_TEMPLATE_KEYS = Object.freeze([
  "parseMode", "itemSelector", "linkSelector", "titleSelector", "summarySelector",
  "publishedAtSelector", "publishedAtRegex", "publishedAtUtcOffset", "sortByPublishedAt",
]);

function payloadHost(payload) {
  const config = payload?.config && typeof payload.config === "object" ? payload.config : {};
  const raw = config.url ?? config.listUrl ?? config.feedUrl ?? config.endpoint ?? null;
  const normalized = normalizeDiscoveryUrl(raw);
  if (!normalized) return null;
  try { return new URL(normalized).hostname.toLowerCase().replace(/^www\./, ""); }
  catch { return null; }
}

function adapterTemplateConfig(payload) {
  if (payload?.kind !== "web_list") return null;
  const config = payload?.config && typeof payload.config === "object" ? payload.config : {};
  const picked = {};
  for (const key of ADAPTER_TEMPLATE_KEYS) {
    const value = config[key];
    if (value === undefined || value === null || value === "") continue;
    picked[key] = structuredClone(value);
  }
  if (!["itemSelector", "linkSelector", "titleSelector"].some((key) => String(picked[key] || "").trim())) return null;
  return picked;
}

function datedPreviewCount(preview) {
  return (Array.isArray(preview?.items) ? preview.items : []).filter((item) => {
    const value = String(item?.publishedAt || "").trim();
    return value && Number.isFinite(Date.parse(value));
  }).length;
}

function strongAdapterPreview(preview) {
  const count = Math.max(0, Number(preview?.count || 0));
  const dated = datedPreviewCount(preview);
  if (count < 2 || dated < Math.min(count, 3)) return false;
  return dated / count >= 0.5;
}

function adapterSignature(config) {
  return digest(JSON.stringify(config || {}));
}

function previewAdmission(payload, preview) {
  const count = Math.max(0, Number(preview?.count || 0));
  if (count < 1) return { ready: false, needsAdapter: false, reason: "AIHot Preview 未返回可采集条目" };
  if (payload?.kind !== "web_list") return { ready: true, needsAdapter: false, reason: null };

  const config = payload?.config || {};
  const hasExplicitListAdapter = [
    "itemSelector", "titleSelector", "linkSelector", "dateSelector", "summarySelector",
  ].some((key) => String(config[key] || "").trim());
  if (hasExplicitListAdapter) return { ready: true, needsAdapter: false, reason: null };

  const items = Array.isArray(preview?.items) ? preview.items : [];
  const dated = items.filter((item) => {
    const value = String(item?.publishedAt || "").trim();
    return value && Number.isFinite(Date.parse(value));
  }).length;
  const required = count >= 2 ? 2 : 1;
  if (dated >= required) return { ready: true, needsAdapter: false, reason: null };
  return {
    ready: false,
    needsAdapter: true,
    reason: "AIHot Preview 有 " + count + " 条链接，但仅识别 " + dated + " 条发布时间；需精确列表选择器或正式 Feed",
  };
}

export async function discoverHotSourceCandidates(c, fieldId, client, {
  fetchImpl = fetch,
  resolveImpl,
  terms = [],
  excludeTerms = [],
  excludeUrls = [],
  maxSources = 6,
  maxCandidates = 12,
} = {}) {
  const listing = await client.listSources(1);
  const allRows = (listing?.rows || []).filter((row) => row.enabled !== false);
  const sourceLimit = Math.max(1, Math.min(Number(maxSources) || 6, 20));
  const completedRuns = Number(
    c.get(
      "SELECT COUNT(*) AS n FROM flywheel_runs WHERE worker_id=? AND status='completed'",
      `hot-source:${fieldId}`,
    )?.n || 0,
  );
  const sourceOffset = allRows.length ? (completedRuns * sourceLimit) % allRows.length : 0;
  const rows = Array.from(
    { length: Math.min(sourceLimit, allRows.length) },
    (_, index) => allRows[(sourceOffset + index) % allRows.length],
  );
  let scanned = 0;
  let discovered = 0;
  let failed = 0;
  const seen = new Set();

  for (const row of rows) {
    if (discovered >= maxCandidates) break;
    try {
      const detail = await client.sourceDetail(row.id);
      const source = detail?.source;
      const seedUrl = sourceSeedUrl(source);
      if (!seedUrl || seen.has(seedUrl)) continue;
      seen.add(seedUrl);
      const fetched = await fetchPublicText(seedUrl, {
        fetchImpl,
        ...(resolveImpl ? { resolveImpl } : {}),
      });
      scanned += 1;
      const candidates = extractDiscoveryCandidates(fetched.body, fetched.url, {
        terms,
        limit: Math.max(1, maxCandidates - discovered),
      });
      const parentIdentity = payloadIdentity({ kind: source.kind, config: source.config, id: source.id });
      for (const candidate of candidates) {
        if (discovered >= maxCandidates) break;
        if (excludedReviewedUrl(candidate.url, excludeUrls)) continue;
        if (excludedDiscoveryCandidate(candidate, excludeTerms)) continue;
        const payload = discoveredCandidatePayload(fieldId, candidate);
        if (!payload || payloadIdentity(payload) === parentIdentity) continue;
        registerHotSourceCandidate(c, {
          fieldId,
          payload,
          provenance: {
            parentSourceId: source.id,
            providerId: "site_navigation",
            mechanism: "rule",
            evidenceUrl: fetched.url,
            evidence: candidate.evidence || "从 AIHot 已验证信源页面发现稳定栏目/Feed",
            discoveryScore: candidate.score,
            metadata: {
              matched_terms: candidate.matched_terms || [],
              matched_hints: candidate.matched_hints || [],
            },
          },
        });
        discovered += 1;
      }
    } catch {
      failed += 1;
    }
  }
  return { scanned, discovered, failed, sourcePool: allRows.length, sourceOffset };
}


async function remoteSourceRows(client) {
  const rows = [];
  let page = 1;
  let total = null;
  while (page <= 20) {
    const result = await client.listSources(page);
    const batch = Array.isArray(result?.rows) ? result.rows : [];
    rows.push(...batch);
    if (total === null) total = Math.max(0, Number(result?.totals?.total ?? rows.length));
    if (!batch.length || rows.length >= total) break;
    page += 1;
  }
  return rows;
}

export async function reconcileHotSourceCandidates(c, fieldId, client) {
  const id = String(fieldId || "").trim();
  const candidates = c.all(
    "SELECT id,payload FROM hot_source_candidates WHERE field_id=? AND status<>'synced' ORDER BY id",
    id,
  );
  if (!candidates.length) return { checked: 0, reconciled: 0, failed: 0 };

  const identities = new Map();
  let checked = 0;
  let failed = 0;
  for (const row of await remoteSourceRows(client)) {
    try {
      const detail = await client.sourceDetail(row.id);
      const source = detail?.source;
      const identity = reconciliationIdentity(source);
      checked += 1;
      if (identity && !identities.has(identity)) identities.set(identity, String(source?.id || row.id));
    } catch {
      failed += 1;
    }
  }

  let reconciled = 0;
  const stamp = now();
  c.atomic(() => {
    for (const candidate of candidates) {
      const remoteId = identities.get(reconciliationIdentity(JSON.parse(candidate.payload)));
      if (!remoteId) continue;
      c.run(
        `UPDATE hot_source_candidates
           SET status='synced',synced_source_id=?,synced_at=?,last_error=NULL,updated_at=? WHERE id=?`,
        remoteId, stamp, stamp, candidate.id,
      );
      c.run(
        `INSERT INTO hot_source_sync_runs(candidate_id,field_id,status,remote_source_id,result,created_at)
         VALUES(?,?, 'duplicate',?,?,?)`,
        candidate.id,
        id,
        remoteId,
        JSON.stringify({ reconciled: true, source_id: remoteId }),
        stamp,
      );
      reconciled += 1;
    }
  });
  return { checked, reconciled, failed };
}

export async function probeHotSourceAdapters(c, fieldId, client, { maxCandidates = 3 } = {}) {
  const snapshot = hotControlSnapshot(c, fieldId);
  const targets = snapshot.rows.filter((row) => row.needsAdapter && row.payload?.kind === "web_list");
  if (!targets.length) return { examined: 0, adapted: 0, failed: 0 };

  const templatesByHost = new Map();
  for (const row of snapshot.rows) {
    if (row.status !== "synced" || row.payload?.kind !== "web_list" || !strongAdapterPreview(row.preview)) continue;
    const host = payloadHost(row.payload);
    const config = adapterTemplateConfig(row.payload);
    if (!host || !config) continue;
    const signature = adapterSignature(config);
    const hostTemplates = templatesByHost.get(host) || new Map();
    const group = hostTemplates.get(signature) || { config, rows: [] };
    group.rows.push(row);
    hostTemplates.set(signature, group);
    templatesByHost.set(host, hostTemplates);
  }

  let examined = 0;
  let adapted = 0;
  let failed = 0;
  for (const target of targets) {
    if (examined >= Math.max(0, Math.min(Number(maxCandidates) || 3, 10))) break;
    const host = payloadHost(target.payload);
    const attempted = new Set(
      target.provenance
        .filter((edge) => edge.provider_id === "adapter_template_probe")
        .map((edge) => String(edge.metadata?.adapter_signature || ""))
        .filter(Boolean),
    );
    const groups = [...(templatesByHost.get(host)?.values() || [])]
      .filter((group) => group.rows.length >= 2 && !attempted.has(adapterSignature(group.config)))
      .sort((a, b) => b.rows.length - a.rows.length);
    if (!groups.length) continue;
    examined += 1;
    let success = false;
    for (const group of groups.slice(0, 3)) {
      const payload = structuredClone(target.payload);
      payload.config = { ...(payload.config || {}), ...structuredClone(group.config) };
      const template = group.rows[0];
      const signature = adapterSignature(group.config);
      try {
        const preview = await client.previewSource(payload);
        if (!strongAdapterPreview(preview)) {
          recordCandidateProvenance(c, target.id, {
            parentSourceId: template.remoteSourceId || template.payload?.id || null,
            providerId: "adapter_template_probe", mechanism: "rule",
            evidenceUrl: template.payload?.config?.url || null, evidence: "同站已验证列表适配模板探测",
            metadata: { template_candidate_id: template.id, adapter_signature: signature, outcome: "rejected" },
          });
          continue;
        }
        registerHotSourceCandidate(c, {
          fieldId,
          payload,
          provenance: {
            parentSourceId: template.remoteSourceId || template.payload?.id || null,
            providerId: "adapter_template",
            mechanism: "rule",
            evidenceUrl: template.payload?.config?.url || null,
            evidence: "复用同站已验证列表适配模板，并通过 AIHot Preview",
            metadata: { template_candidate_id: template.id, adapter_signature: signature },
          },
        });
        const stamp = now();
        c.run(
          `UPDATE hot_source_candidates
             SET status='ready',preview_result=?,previewed_at=?,last_error=NULL,updated_at=? WHERE id=?`,
          JSON.stringify(preview || {}), stamp, stamp, target.id,
        );
        adapted += 1;
        success = true;
        break;
      } catch {
        recordCandidateProvenance(c, target.id, {
          parentSourceId: template.remoteSourceId || template.payload?.id || null,
          providerId: "adapter_template_probe", mechanism: "rule",
          evidenceUrl: template.payload?.config?.url || null, evidence: "同站已验证列表适配模板探测",
          metadata: { template_candidate_id: template.id, adapter_signature: signature, outcome: "error" },
        });
        // A template probe is advisory; operational source health remains owned by AIHot.
      }
    }
    if (!success) failed += 1;
  }
  return { examined, adapted, failed };
}

export async function runHotSourceFlywheel(c, fieldId, client, options = {}) {
  const discovery = await discoverHotSourceCandidates(c, fieldId, client, options);
  const reconciliation = await reconcileHotSourceCandidates(c, fieldId, client);
  const adapterProbe = await probeHotSourceAdapters(c, fieldId, client, { maxCandidates: options.maxAdapterProbes ?? 3 });
  const maxAutoSync = Math.max(0, Math.min(Number(options.maxAutoSync) || 3, 10));
  const autoSyncTerms = new Set(
    (options.autoSyncTerms || [])
      .map((term) => String(term).trim().toLocaleLowerCase("en"))
      .filter(Boolean),
  );
  let previewed = 0;
  let synced = 0;
  let review = 0;
  const candidates = hotControlSnapshot(c, fieldId).rows.filter(
    (row) => row.status === "candidate" && !row.suppressed && !row.needsAdapter,
  );
  for (const candidate of candidates) {
    const matchedAutoSyncTerm = candidate.provenance.some((edge) =>
      (edge.metadata?.matched_terms || []).some((term) =>
        autoSyncTerms.has(String(term).trim().toLocaleLowerCase("en")),
      ),
    );
    const strongRss =
      candidate.payload.kind === "rss" &&
      autoSyncTerms.size > 0 &&
      matchedAutoSyncTerm &&
      candidate.provenance.some(
        (edge) => edge.provider_id === "site_navigation" && Number(edge.discovery_score || 0) >= 90,
      );
    if (!strongRss) {
      review += 1;
      continue;
    }
    const checked = await previewHotSourceCandidate(c, candidate.id, client);
    previewed += 1;
    if (checked.status !== "ready" || Number(checked.preview?.count || 0) < 3) {
      review += 1;
      continue;
    }
    if (synced >= maxAutoSync) {
      review += 1;
      continue;
    }
    const promoted = await syncHotSourceCandidate(c, candidate.id, client);
    if (promoted.status === "synced") synced += 1;
    else review += 1;
  }
  return {
    ...discovery, ...reconciliation,
    adapterExamined: adapterProbe.examined, adapted: adapterProbe.adapted, adapterFailed: adapterProbe.failed,
    previewed, synced, review,
  };
}

export function normalizeExternalResearchItems(items = [], {
  backfill = true,
  query = null,
  provider = "flywheel_research",
  excludeUrls = [],
  submittedAt = now(),
} = {}) {
  if (!Array.isArray(items)) reject("外部研究注入 items 必须为数组");
  const cleanProvider = String(provider || "flywheel_research").trim().slice(0, 80) || "flywheel_research";
  const cleanQuery = query == null ? null : String(query).trim().slice(0, 240) || null;
  const seen = new Set();
  const accepted = [];
  let skipped = 0;

  for (const rawItem of items) {
    if (!rawItem || typeof rawItem !== "object" || Array.isArray(rawItem)) {
      skipped += 1;
      continue;
    }
    const title = String(rawItem.title || "").replace(/\s+/g, " ").trim().slice(0, 300);
    const rawUrl = String(rawItem.url || "").trim();
    const normalized = normalizeDiscoveryUrl(rawUrl);
    if (!title || !normalized) {
      skipped += 1;
      continue;
    }
    let parsedUrl;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      skipped += 1;
      continue;
    }
    if (!["http:", "https:"].includes(parsedUrl.protocol) || isDisallowedIngestHost(parsedUrl.hostname)) {
      skipped += 1;
      continue;
    }
    const identity = normalizedUrlIdentity(rawUrl);
    if (!identity || seen.has(identity) || excludedReviewedUrl(rawUrl, excludeUrls)) {
      skipped += 1;
      continue;
    }
    seen.add(identity);
    const publishedAt = typeof rawItem.publishedAt === "string" && rawItem.publishedAt.trim()
      ? rawItem.publishedAt.trim().slice(0, 64)
      : undefined;
    const author = typeof rawItem.author === "string" && rawItem.author.trim()
      ? rawItem.author.trim().slice(0, 200)
      : undefined;
    const baseRaw = rawItem.raw && typeof rawItem.raw === "object" && !Array.isArray(rawItem.raw)
      ? structuredClone(rawItem.raw)
      : {};
    const baseAihot = baseRaw._aihot && typeof baseRaw._aihot === "object" && !Array.isArray(baseRaw._aihot)
      ? baseRaw._aihot
      : {};
    const itemBackfill = baseAihot.backfill !== undefined ? Boolean(baseAihot.backfill) : Boolean(backfill);
    const raw = {
      ...baseRaw,
      _aihot: { ...baseAihot, backfill: itemBackfill },
      research: {
        provider: cleanProvider,
        ...(cleanQuery ? { query: cleanQuery } : {}),
        submittedAt,
      },
    };
    accepted.push({
      title,
      url: rawUrl,
      ...(publishedAt ? { publishedAt } : {}),
      ...(author ? { author } : {}),
      raw,
    });
  }
  return { accepted, skipped };
}

export async function ingestHotResearchItems(c, fieldId, ingestClient, {
  sourceId = DEFAULT_RESEARCH_SOURCE_ID,
  sourceName = null,
  items = [],
  backfill = true,
  query = null,
  provider = "flywheel_research",
  dryRun = false,
  excludeUrls = [],
} = {}) {
  const id = String(fieldId || "").trim();
  if (!id) reject("缺少领域 ID");
  const cleanSourceId = String(sourceId || DEFAULT_RESEARCH_SOURCE_ID).trim().slice(0, 120) || DEFAULT_RESEARCH_SOURCE_ID;
  const cleanProvider = String(provider || "flywheel_research").trim().slice(0, 80) || "flywheel_research";
  const cleanQuery = query == null ? null : String(query).trim().slice(0, 240) || null;
  const startedMs = Date.now();
  const startedAt = now();
  const { accepted, skipped } = normalizeExternalResearchItems(items, {
    backfill,
    query: cleanQuery,
    provider: cleanProvider,
    excludeUrls,
    submittedAt: startedAt,
  });
  const summary = {
    fieldId: id,
    sourceId: cleanSourceId,
    provider: cleanProvider,
    query: cleanQuery,
    backfill: Boolean(backfill),
    dryRun: Boolean(dryRun),
    submitted: accepted.length,
    skipped,
    created: 0,
    batches: 0,
  };
  if (dryRun || !accepted.length) {
    return dryRun ? { ...summary, items: accepted } : summary;
  }
  const workerId = "hot-research:" + id;
  try {
    for (let offset = 0; offset < accepted.length; offset += MAX_EXTERNAL_INGEST_ITEMS) {
      const batch = accepted.slice(offset, offset + MAX_EXTERNAL_INGEST_ITEMS);
      const res = await ingestClient.ingestItems({
        sourceId: cleanSourceId,
        ...(sourceName ? { sourceName } : {}),
        items: batch,
      });
      summary.created += Math.max(0, Number(res?.created) || 0);
      summary.batches += 1;
    }
    c.run(
      "INSERT INTO flywheel_runs(worker_id,status,started_at,finished_at,duration_ms,result,error,consecutive_failures) VALUES(?, 'completed', ?, ?, ?, ?, NULL, 0)",
      workerId, startedAt, now(), Math.max(0, Date.now() - startedMs), JSON.stringify(summary),
    );
    return summary;
  } catch (error) {
    const message = String(error?.message || error || "research ingest failed").slice(0, 320);
    c.run(
      "INSERT INTO flywheel_runs(worker_id,status,started_at,finished_at,duration_ms,result,error,consecutive_failures) VALUES(?, 'failed', ?, ?, ?, ?, ?, 1)",
      workerId, startedAt, now(), Math.max(0, Date.now() - startedMs), JSON.stringify(summary), message,
    );
    throw error;
  }
}

export function recentHotResearchRuns(c, fieldId, limit = 10) {
  const id = String(fieldId || "").trim();
  const capped = Math.max(1, Math.min(Number(limit) || 10, 50));
  return c.all(
    "SELECT id,worker_id,status,started_at,finished_at,duration_ms,result,error,consecutive_failures FROM flywheel_runs WHERE worker_id=? ORDER BY id DESC LIMIT ?",
    "hot-research:" + id,
    capped,
  ).map((row) => ({
    ...row,
    result: row.result ? JSON.parse(row.result) : null,
  }));
}

function provenanceKey(candidateId, provenance) {
  return digest([
    candidateId,
    provenance?.providerId || "unknown",
    provenance?.mechanism || "unknown",
    provenance?.evidenceUrl || "",
    provenance?.evidence || "",
  ].join("\n"));
}

function recordCandidateProvenance(c, candidateId, provenance = {}, stamp = now()) {
  const key = provenanceKey(candidateId, provenance);
  const prior = c.get("SELECT id FROM hot_source_provenance WHERE provenance_key=?", key);
  if (prior) {
    c.run(
      "UPDATE hot_source_provenance SET last_seen_at=?,observed_count=observed_count+1,metadata=? WHERE id=?",
      stamp, JSON.stringify(provenance.metadata || {}), prior.id,
    );
    return prior.id;
  }
  const result = c.run(
    `INSERT INTO hot_source_provenance(
      candidate_id,provenance_key,parent_source_id,evidence_url,provider_id,mechanism,evidence,
      discovery_score,metadata,first_seen_at,last_seen_at,observed_count
    ) VALUES(?,?,?,?,?,?,?,?,?,?,?,1)`,
    candidateId, key, provenance.parentSourceId || null, provenance.evidenceUrl || null,
    provenance.providerId || "unknown", provenance.mechanism || "manual", provenance.evidence || "",
    Number.isFinite(Number(provenance.discoveryScore)) ? Number(provenance.discoveryScore) : null,
    JSON.stringify(provenance.metadata || {}), stamp, stamp,
  );
  return result.lastInsertRowid;
}

function parseCandidate(c, row) {
  if (!row) return null;
  const provenance = c.all(
    `SELECT provider_id,mechanism,parent_source_id,evidence_url,evidence,discovery_score,metadata,first_seen_at,last_seen_at,observed_count
       FROM hot_source_provenance WHERE candidate_id=? ORDER BY id`,
    row.id,
  ).map((item) => ({
    ...item,
    metadata: JSON.parse(item.metadata || "{}"),
  }));
  return {
    id: row.id,
    fieldId: row.field_id,
    sourceIdentity: row.source_identity,
    payload: JSON.parse(row.payload),
    status: row.status,
    preview: row.preview_result ? JSON.parse(row.preview_result) : null,
    previewedAt: row.previewed_at,
    remoteSourceId: row.synced_source_id,
    syncedAt: row.synced_at,
    lastError: row.last_error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    provenance,
  };
}

export function registerHotSourceCandidate(c, input = {}) {
  const fieldId = String(input.fieldId || "").trim();
  if (!fieldId) reject("缺少领域 ID");
  const payload = cleanPayload(input.payload);
  const identity = payloadIdentity(payload);
  if (!identity) reject("无法确定候选信源身份");
  const stamp = now();
  const row = c.atomic(() => {
    let current = c.get(
      "SELECT * FROM hot_source_candidates WHERE field_id=? AND source_identity=?",
      fieldId,
      identity,
    );
    if (!current) {
      const result = c.run(
        `INSERT INTO hot_source_candidates(field_id,source_identity,payload,status,created_at,updated_at)
         VALUES(?,?,?,?,?,?)`,
        fieldId,
        identity,
        JSON.stringify(payload),
        "candidate",
        stamp,
        stamp,
      );
      current = c.get("SELECT * FROM hot_source_candidates WHERE id=?", result.lastInsertRowid);
    } else if (current.status !== "synced") {
      c.run(
        "UPDATE hot_source_candidates SET payload=?,updated_at=? WHERE id=?",
        JSON.stringify(payload),
        stamp,
        current.id,
      );
      current = c.get("SELECT * FROM hot_source_candidates WHERE id=?", current.id);
    }

    recordCandidateProvenance(c, current.id, input.provenance || {}, stamp);
    return c.get("SELECT * FROM hot_source_candidates WHERE id=?", current.id);
  });
  return parseCandidate(c, row);
}

function candidateRow(c, candidateId) {
  const id = Number(candidateId);
  if (!Number.isSafeInteger(id) || id < 1) reject("无效候选信源编号");
  const row = c.get("SELECT * FROM hot_source_candidates WHERE id=?", id);
  if (!row) reject("候选信源不存在", 404);
  return row;
}

export async function previewHotSourceCandidate(c, candidateId, client) {
  const row = candidateRow(c, candidateId);
  if (row.status === "synced") return parseCandidate(c, row);
  const parsed = parseCandidate(c, row);
  const payload = parsed.payload;
  const suppressionReason = candidateSuppression(row.field_id, payload, parsed.provenance);
  if (suppressionReason) reject("候选信源已忽略：" + suppressionReason, 409);
  const stamp = now();
  try {
    const preview = await client.previewSource(payload);
    const admission = previewAdmission(payload, preview);
    const status = admission.ready ? "ready" : "candidate";
    const lastError = admission.ready ? null : admission.reason;
    c.run(
      `UPDATE hot_source_candidates
         SET status=?,preview_result=?,previewed_at=?,last_error=?,updated_at=? WHERE id=?`,
      status,
      JSON.stringify(preview || {}),
      stamp,
      lastError,
      stamp,
      row.id,
    );
  } catch (error) {
    const message = String(error?.message || error).slice(0, 500);
    const adapterReason = htmlAdapterFailure(payload, message);
    c.run(
      "UPDATE hot_source_candidates SET status=?,last_error=?,updated_at=? WHERE id=?",
      adapterReason ? "candidate" : "failed",
      adapterReason || message,
      stamp,
      row.id,
    );
  }
  return parseCandidate(c, c.get("SELECT * FROM hot_source_candidates WHERE id=?", row.id));
}

export async function syncHotSourceCandidate(c, candidateId, client) {
  const row = candidateRow(c, candidateId);
  if (row.status === "synced") return parseCandidate(c, row);
  if (row.status !== "ready") reject("候选信源必须先通过 AIHot preview 验证", 409);
  const parsed = parseCandidate(c, row);
  const payload = parsed.payload;
  const suppressionReason = candidateSuppression(row.field_id, payload, parsed.provenance);
  if (suppressionReason) reject("候选信源已忽略：" + suppressionReason, 409);
  const preview = row.preview_result ? JSON.parse(row.preview_result) : null;
  const admission = previewAdmission(payload, preview);
  if (!admission.ready) reject("候选信源尚未达到准入质量：" + admission.reason, 409);
  const stamp = now();
  try {
    const result = await client.createSource(payload);
    const remoteId = result?.created ? result.source?.id : result?.duplicate?.id;
    if (!remoteId) throw new Error("AIHot 未返回新建或重复信源 ID");
    c.atomic(() => {
      c.run(
        `UPDATE hot_source_candidates
           SET status='synced',synced_source_id=?,synced_at=?,last_error=NULL,updated_at=? WHERE id=?`,
        String(remoteId),
        stamp,
        stamp,
        row.id,
      );
      c.run(
        `INSERT INTO hot_source_sync_runs(candidate_id,field_id,status,remote_source_id,result,created_at)
         VALUES(?,?,?,?,?,?)`,
        row.id,
        row.field_id,
        result.created ? "created" : "duplicate",
        String(remoteId),
        JSON.stringify(result),
        stamp,
      );
    });
  } catch (error) {
    const message = String(error?.message || error).slice(0, 500);
    c.atomic(() => {
      c.run(
        "UPDATE hot_source_candidates SET status='failed',last_error=?,updated_at=? WHERE id=?",
        message,
        stamp,
        row.id,
      );
      c.run(
        `INSERT INTO hot_source_sync_runs(candidate_id,field_id,status,remote_source_id,result,created_at)
         VALUES(?,?, 'failed',NULL,?,?)`,
        row.id,
        row.field_id,
        JSON.stringify({ error: message }),
        stamp,
      );
    });
  }
  return parseCandidate(c, c.get("SELECT * FROM hot_source_candidates WHERE id=?", row.id));
}

export function hotControlSnapshot(c, fieldId) {
  const id = String(fieldId || "").trim();
  const rawRows = c.all(
    "SELECT * FROM hot_source_candidates WHERE field_id=? ORDER BY updated_at DESC,id DESC LIMIT 200",
    id,
  );
  const rows = rawRows.map((row) => {
    const parsed = parseCandidate(c, row);
    const suppressionReason = ["candidate", "ready", "failed"].includes(row.status) ? candidateSuppression(id, parsed.payload, parsed.provenance) : null;
    const admission = ["candidate", "ready"].includes(row.status) && parsed.preview
      ? previewAdmission(parsed.payload, parsed.preview)
      : { ready: false, needsAdapter: false, reason: null };
    const failureAdapterReason = row.status === "failed" ? htmlAdapterFailure(parsed.payload, parsed.lastError) : null;
    const needsAdapter = !suppressionReason && (admission.needsAdapter || Boolean(failureAdapterReason));
    return {
      ...parsed,
      suppressed: Boolean(suppressionReason),
      suppressionReason,
      needsAdapter,
      adapterReason: needsAdapter ? (admission.reason || failureAdapterReason) : null,
    };
  });
  const counts = { candidates: 0, suppressed: 0, needsAdapter: 0, ready: 0, synced: 0, failed: 0 };
  for (const row of rows) {
    if (row.suppressed) counts.suppressed += 1;
    else if (row.needsAdapter) counts.needsAdapter += 1;
    else if (row.status === "candidate") counts.candidates += 1;
    else if (row.status === "ready") counts.ready += 1;
    else if (row.status === "synced") counts.synced += 1;
    else if (row.status === "failed") counts.failed += 1;
  }
  return { fieldId: id, counts, rows };
}
