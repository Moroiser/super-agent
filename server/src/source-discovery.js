import { load } from "cheerio";

export const DISCOVERY_PROVIDERS = Object.freeze([
  {
    id: "site_navigation",
    label: "官网导航 / RSS",
    mode: "automatic",
    description: "从已验证官网的导航、栏目链接和页面声明的 RSS / Atom 中发现候选来源。",
  },
  {
    id: "sitemap",
    label: "Sitemap 栏目发现",
    mode: "automatic",
    description: "读取官网 robots.txt / sitemap.xml，从重复 URL 路径中推断新闻、研究、招生等稳定栏目。",
  },
  {
    id: "academic_queries",
    label: "学术 API 查询画像",
    mode: "automatic",
    description: "把全局发现词映射为 Crossref、OpenAlex、PubMed 或 OSTI 的候选查询画像。",
  },
  {
    id: "ai_source_hint",
    label: "AI 引用 / 机构线索",
    mode: "automatic",
    description: "复用现有资讯语义分析，从正文语义中提取引用机构/数据源线索；不直接授予信任或猜测官网。",
  },
  {
    id: "manual_url",
    label: "人工 URL",
    mode: "manual",
    description: "管理员提交一个公开 URL，先进入 candidate，再走统一验证生命周期。",
  },
  {
    id: "public_wechat",
    label: "公开微信文章 URL",
    mode: "manual",
    description: "只登记已知的公开 mp.weixin.qq.com 文章链接，不做账号反向搜索或私人会话模拟。",
  },
]);

const CONTAINER_HINTS = [
  "news", "press", "media", "notice", "notices", "announcement", "announcements",
  "regulation", "regulatory", "policy", "research", "publication", "publications",
  "event", "events", "conference", "career", "careers", "jobs", "recruitment", "admission",
  "新闻", "资讯", "动态", "要闻", "通知", "公告", "政策", "法规", "监管",
  "科研", "研究", "学术", "论文", "会议", "招聘", "招生",
];

// 详情页属于 Resource，不属于 Source。信源发现优先寻找可持续产出多个资源的栏目 / Feed。
// 这些模式只拦截高置信详情页；不以 URL 长度等弱特征做猜测。
const DETAIL_PATH = /(?:\/site\/content\/\d+\.html$|\/t\d{8}_\d+\.html$|\/node\/\d+(?:\/|$)|\/\d{4}\/\d{1,2}(?:\/\d{1,2})?\/[^/]+\.html?$)/i;

const SECTION_HINTS = [
  "news",
  "press",
  "media",
  "notice",
  "notices",
  "announcement",
  "announcements",
  "regulation",
  "regulatory",
  "policy",
  "research",
  "publication",
  "publications",
  "event",
  "events",
  "conference",
  "career",
  "careers",
  "jobs",
  "recruitment",
  "admission",
  "nuclear",
  "radiation",
  "reactor",
  "fusion",
  "isotope",
  "新闻",
  "资讯",
  "通知",
  "公告",
  "政策",
  "法规",
  "监管",
  "科研",
  "研究",
  "学术",
  "论文",
  "会议",
  "招聘",
  "招生",
  "核",
  "辐射",
  "同位素",
  "反应堆",
  "聚变",
];

const BAD_PATH = /(?:^|\/)(?:login|signin|signup|register|account|search|tag|author|video|photo|gallery|comment|comments|privacy(?:-policy)?|terms(?:-and-conditions|-of-use)?|cookie(?:-policy)?|legal)(?:\/|$)/i;
const BAD_EXTENSION = /\.(?:pdf|docx?|xlsx?|pptx?|zip|rar|7z|exe|dmg|jpg|jpeg|png|gif|webp|svg|mp4|mp3)(?:$|\?)/i;
const CTA_LABEL = /^(?:read\s+more|find\s+out\s+more|learn\s+more|view\s+details?|more|详情|查看详情|了解更多|更多)$/i;
const LIST_FILE = /^(?:index|default|list|news|press|media|events?|publications?|notices?|announcements?)\.(?:s?html?|php|aspx?)$/i;
const HTML_FILE = /\.(?:s?html?|php|aspx?)$/i;
const DATE_DETAIL_PATH = /(?:^|\/)20\d{2}(?:[-_/](?:0?[1-9]|1[0-2]))(?:[-_/](?:0?[1-9]|[12]\d|3[01]))?(?:\/|$)/i;
const DETAIL_CONTAINER_PATH = /(?:^|\/)(?:content|article|articles|story|stories|post|posts|press-releases?|events?)\/[^/]+$/i;
const STRICT_DETAIL_CONTAINER_PATH = /(?:^|\/)(?:association-news|annual-reports)\/[^/]+$/i;
const FEED_TYPE = /^(?:application|text)\/(?:rss\+xml|atom\+xml)(?:\s*;|$)/i;
const TRACKING_KEYS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "from",
  "spm",
]);

const text = (value) =>
  String(value || "")
    .replace(/\s+/g, " ")
    .trim();

export function normalizeDiscoveryUrl(value, base = undefined) {
  try {
    const url = base ? new URL(value, base) : new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (TRACKING_KEYS.has(key.toLowerCase())) url.searchParams.delete(key);
    }
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
    return url.href;
  } catch {
    return null;
  }
}

function sameHost(url, pageUrl) {
  try {
    const normalizeHost = (value) => value.toLowerCase().replace(/^www\./, "");
    const a = new URL(url);
    const b = new URL(pageUrl);
    return normalizeHost(a.hostname) === normalizeHost(b.hostname);
  } catch {
    return false;
  }
}

function isHomepagePath(pathname) {
  return pathname === "/" || /^\/(?:index|default)\.(?:s?html?|php|aspx?)$/i.test(pathname);
}

export function isBackwardHomepageCandidate(candidateUrl, evidenceUrl) {
  const candidate = normalizeDiscoveryUrl(candidateUrl);
  const evidence = normalizeDiscoveryUrl(evidenceUrl);
  if (!candidate || !evidence || !sameHost(candidate, evidence)) return false;
  const candidatePath = new URL(candidate).pathname;
  const evidencePath = new URL(evidence).pathname;
  return isHomepagePath(candidatePath) && !isHomepagePath(evidencePath);
}

function inferredAcquisition(url, type = "") {
  const pathname = (() => {
    try {
      return new URL(url).pathname;
    } catch {
      return "";
    }
  })();
  const feedSegment = /(?:^|\/)(?:rss|atom|feeds?)(?:\/|$)/i;
  const feedFile = /(?:^|\/)[^/]*(?:rss|atom|feed)[^/]*\.(?:xml|rss|atom)$/i;
  if (FEED_TYPE.test(type) || feedSegment.test(pathname) || feedFile.test(pathname))
    return "rss_atom";
  return "html";
}

function matchedWords(haystack, words) {
  const lower = haystack.toLocaleLowerCase("en");
  return [...new Set((words || []).filter(Boolean).map((word) => String(word).trim()))]
    .filter((word) => word && lower.includes(word.toLocaleLowerCase("en")));
}

function fallbackLabel(url) {
  try {
    const parsed = new URL(url);
    const bits = parsed.pathname.split("/").filter(Boolean);
    return bits.at(-1) || parsed.hostname;
  } catch {
    return "候选栏目";
  }
}

function looksLikeDetailCandidate(url, label = "") {
  try {
    const parsed = new URL(url);
    let decodedPath = parsed.pathname;
    try { decodedPath = decodeURIComponent(parsed.pathname); } catch {}
    const parts = decodedPath.split("/").filter(Boolean);
    const leaf = parts.at(-1) || "";
    const cleanLabel = text(label);
    const stableLeaf = matchedWords(leaf, CONTAINER_HINTS).length > 0;
    const paginationKeys = new Set([
      "page", "paged", "p", "offset", "start", "pagenumber", "pageindex", "page_number", "page_index",
    ]);
    if ([...parsed.searchParams.keys()].some((key) => paginationKeys.has(key.toLowerCase()))) return true;
    const slugWords = leaf.split(/[-_]+/).filter(Boolean);

    if (BAD_PATH.test(decodedPath)) return true;
    if (DETAIL_PATH.test(decodedPath)) return true;
    if (/(?:^|\/)(?:show|view|detail|articles?|content|posts?|stories?|events?)\/\d+(?:\/|$)/i.test(decodedPath)) return true;
    if (CTA_LABEL.test(cleanLabel)) return true;
    if (DATE_DETAIL_PATH.test(decodedPath) && parts.length >= 2) return true;
    if (/(?:^|[_-])(?:content|article|detail|story|post)[_-]?[a-z0-9]{4,}/i.test(leaf)) return true;
    if (/(?:^|[_-])c[_-]?\d{6,}/i.test(leaf) || /[a-f0-9]{20,}/i.test(leaf)) return true;
    if (HTML_FILE.test(leaf) && !LIST_FILE.test(leaf)) return true;
    if (STRICT_DETAIL_CONTAINER_PATH.test(decodedPath)) return true;
    if (DETAIL_CONTAINER_PATH.test(decodedPath) && leaf.length > 18) return true;
    if (/^20\d{2}(?:[-_]|$)/.test(leaf) && leaf.length >= 16) return true;
    if (slugWords.length >= 7 && cleanLabel.length >= 36) return true;
    if (/20\d{2}/.test(leaf) && leaf.length > 18) return true;
    if (cleanLabel.length > 72 && !stableLeaf && !/^view\s+all\b/i.test(cleanLabel)) return true;
    return false;
  } catch {
    return true;
  }
}

export function isStableDiscoveredSource(url, label = "") {
  const normalized = normalizeDiscoveryUrl(url);
  if (!normalized) return false;
  if (inferredAcquisition(normalized) === "rss_atom") return true;
  return !looksLikeDetailCandidate(normalized, label);
}

export function inferManualDiscoveryCandidate(input = {}) {
  const url = normalizeDiscoveryUrl(input.url);
  if (!url) return null;
  const parsed = new URL(url);
  const supplied = text(input.label || input.name).slice(0, 90);
  const label = supplied || fallbackLabel(url);
  const isWechat =
    parsed.hostname.toLowerCase() === "mp.weixin.qq.com" &&
    /^\/s(?:\/|$)/i.test(parsed.pathname);
  if (isWechat)
    return {
      url,
      label,
      acquisition_type: "wechat_article",
      parser_profile: "wechat_article",
      provider_id: "public_wechat",
      evidence: "管理员提交已知公开微信文章 URL",
    };
  const acquisitionType = inferredAcquisition(url, input.type || "");
  return {
    url,
    label,
    acquisition_type: acquisitionType,
    parser_profile: acquisitionType === "rss_atom" ? "rss_atom" : "html_list",
    provider_id: "manual_url",
    evidence:
      acquisitionType === "rss_atom"
        ? "管理员提交公开 RSS / Atom URL"
        : "管理员提交公开网页 URL",
  };
}

export function academicProviderForTerm(value) {
  const term = text(value);
  if (!term) return null;
  const lower = term.toLocaleLowerCase("en");
  if (
    /(example-domain|research|technical)/i.test(
      lower,
    )
  )
    return "pubmed";
  if (
    /(fusion|plasma|accelerator|radioactive waste|decommission|聚变|等离子|加速器|放射性废物|退役)/i.test(
      lower,
    )
  )
    return "osti";
  if (
    /(nuclear data|nuclear material|reactor physics|radiation transport|fuel cycle|核数据|核材料|反应堆物理|辐射输运|燃料循环)/i.test(
      lower,
    )
  )
    return "crossref";
  if (
    /(nuclear|radiation|reactor|isotope|dosimetry|radiochem|核|辐射|反应堆|同位素|剂量|放射化学)/i.test(
      lower,
    )
  )
    return "openalex";
  return null;
}

export function extractRobotsSitemaps(body, pageUrl) {
  const base = normalizeDiscoveryUrl(pageUrl);
  if (!base) return [];
  const found = [];
  for (const line of String(body || "").split(/\r?\n/)) {
    const match = line.match(/^\s*Sitemap\s*:\s*(\S+)/i);
    if (!match) continue;
    const url = normalizeDiscoveryUrl(match[1], base);
    if (url && sameHost(url, base) && !found.includes(url)) found.push(url);
  }
  return found.slice(0, 8);
}

export function extractSitemapReferences(body, sitemapUrl) {
  const base = normalizeDiscoveryUrl(sitemapUrl);
  if (!base) return [];
  const $ = load(String(body || ""), { xmlMode: true });
  const rows = [];
  for (const node of $("sitemap > loc").toArray()) {
    const url = normalizeDiscoveryUrl($(node).text(), base);
    if (url && sameHost(url, base) && !rows.includes(url)) rows.push(url);
  }
  return rows.slice(0, 12);
}

function sitemapSectionUrl(value) {
  try {
    const url = new URL(value);
    const parts = url.pathname.split("/").filter(Boolean);
    if (!parts.length) return null;
    const last = parts.at(-1);
    const articleLike =
      /\.(?:s?html?|php|aspx?)$/i.test(last) ||
      /^\d{4,}$/.test(last) ||
      /[a-f0-9]{12,}/i.test(last) ||
      /^20\d{2}[-_/]?\d{0,4}/.test(last);
    if (articleLike) parts.pop();
    // 日期目录只是归档层级，不应把 /2026/09 当作稳定栏目；
    // 保留 /info/1023 这类 CMS 栏目 ID，只剥离明确年月。
    if (
      parts.length >= 2 &&
      /^(?:0?[1-9]|1[0-2])$/.test(parts.at(-1)) &&
      /^20\d{2}$/.test(parts.at(-2))
    ) {
      parts.pop();
      parts.pop();
    } else if (parts.length >= 2 && /^20\d{2}$/.test(parts.at(-1))) {
      parts.pop();
    }
    if (!parts.length) return url.origin + "/";
    const depth = Math.min(parts.length, 4);
    url.pathname = "/" + parts.slice(0, depth).join("/") + "/";
    url.search = "";
    url.hash = "";
    return normalizeDiscoveryUrl(url.href);
  } catch {
    return null;
  }
}

export function extractSitemapSectionCandidates(
  body,
  sitemapUrl,
  { terms = [], limit = 24 } = {},
) {
  const base = normalizeDiscoveryUrl(sitemapUrl);
  if (!base) return [];
  const $ = load(String(body || ""), { xmlMode: true });
  const groups = new Map();
  for (const node of $("url > loc").toArray()) {
    const raw = normalizeDiscoveryUrl($(node).text(), base);
    if (!raw || !sameHost(raw, base)) continue;
    const parsed = new URL(raw);
    if (BAD_PATH.test(parsed.pathname) || BAD_EXTENSION.test(parsed.pathname)) continue;
    let decodedPath = parsed.pathname;
    try { decodedPath = decodeURIComponent(parsed.pathname); } catch {}
    const termHits = matchedWords(decodedPath, terms);
    const hintHits = matchedWords(decodedPath, SECTION_HINTS);
    if (!termHits.length && !hintHits.length) continue;
    const sectionUrl = sitemapSectionUrl(raw);
    if (!sectionUrl) continue;
    const current = groups.get(sectionUrl) || {
      url: sectionUrl,
      count: 0,
      terms: new Set(),
      hints: new Set(),
    };
    current.count += 1;
    for (const word of termHits) current.terms.add(word);
    for (const word of hintHits) current.hints.add(word);
    groups.set(sectionUrl, current);
  }
  return [...groups.values()]
    .filter((row) => row.count >= 2)
    .map((row) => ({
      url: row.url,
      label: fallbackLabel(row.url),
      acquisition_type: "html",
      parser_profile: "html_list",
      score:
        Math.min(70, row.count * 5) +
        Math.min(54, row.terms.size * 18) +
        Math.min(36, row.hints.size * 9),
      evidence:
        "Sitemap 中 " + row.count + " 条 URL 指向该栏目" +
        (row.terms.size ? "；命中发现词：" + [...row.terms].slice(0, 3).join("、") : ""),
      matched_terms: [...row.terms],
      matched_hints: [...row.hints],
    }))
    .sort((a, b) => b.score - a.score || a.url.localeCompare(b.url))
    .slice(0, Math.max(1, Math.min(Number(limit) || 24, 80)));
}

export function extractDiscoveryCandidates(
  body,
  pageUrl,
  { terms = [], limit = 24 } = {},
) {
  const page = normalizeDiscoveryUrl(pageUrl);
  if (!page) return [];
  const $ = load(String(body || ""));
  const candidates = new Map();

  function push(rawUrl, { label = "", type = "", evidence = "", baseScore = 0 } = {}) {
    const url = normalizeDiscoveryUrl(rawUrl, page);
    if (!url || url === page || !sameHost(url, page)) return;
    if (isBackwardHomepageCandidate(url, page)) return;
    const parsed = new URL(url);
    if (BAD_PATH.test(parsed.pathname) || BAD_EXTENSION.test(parsed.pathname)) return;

    const cleanLabel = text(label).slice(0, 90) || fallbackLabel(url);
    let decodedPath = parsed.pathname;
    try { decodedPath = decodeURIComponent(parsed.pathname); } catch { /* 保留原路径 */ }
    const haystack = `${cleanLabel} ${decodedPath} ${parsed.search}`;
    const termHits = matchedWords(haystack, terms);
    const hintHits = matchedWords(haystack, SECTION_HINTS);
    const containerHits = matchedWords(haystack, CONTAINER_HINTS);
    const acquisitionType = inferredAcquisition(url, type);
    if (acquisitionType !== "rss_atom") {
      if (looksLikeDetailCandidate(url, cleanLabel)) return;
      // 普通正文中的领域关键词不等于“这是一个可持续信源”。
      // HTML 候选至少要像栏目/导航入口，而不是一篇命中 nuclear/fusion 的文章。
      if (!containerHits.length) return;
    }
    const feedBonus = acquisitionType === "rss_atom" ? 90 : 0;
    const score = baseScore + feedBonus + Math.min(54, termHits.length * 18) + Math.min(36, hintHits.length * 9);

    // 普通导航链接必须至少有明显栏目/关键词证据；RSS/Atom 订阅链接本身就是强证据。
    if (acquisitionType !== "rss_atom" && score < 18) return;

    const prior = candidates.get(url);
    const item = {
      url,
      label: cleanLabel,
      acquisition_type: acquisitionType,
      parser_profile: acquisitionType === "rss_atom" ? "rss_atom" : "html_list",
      score,
      evidence:
        evidence ||
        (termHits.length
          ? `命中发现词：${termHits.slice(0, 3).join("、")}`
          : hintHits.length
            ? `命中栏目词：${hintHits.slice(0, 3).join("、")}`
            : acquisitionType === "rss_atom"
              ? "页面声明 RSS/Atom 订阅"
              : "同站栏目链接"),
      matched_terms: termHits,
      matched_hints: hintHits,
      matched_container_hints: containerHits,
    };
    if (!prior || item.score > prior.score) candidates.set(url, item);
  }

  for (const node of $("link[rel~='alternate'][href]").toArray()) {
    const element = $(node);
    const type = element.attr("type") || "";
    if (!FEED_TYPE.test(type)) continue;
    push(element.attr("href"), {
      label: element.attr("title") || "RSS / Atom",
      type,
      evidence: "页面声明 RSS/Atom 订阅",
      baseScore: 120,
    });
  }

  for (const node of $("a[href]").toArray()) {
    const element = $(node);
    push(element.attr("href"), {
      label: element.attr("title") || element.text(),
      type: element.attr("type") || "",
    });
  }

  return [...candidates.values()]
    .sort((a, b) => b.score - a.score || a.url.localeCompare(b.url))
    .slice(0, Math.max(1, Math.min(Number(limit) || 24, 80)));
}
