import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const DEFAULT_MAX_BYTES = 1_500_000;
const REDIRECT_CODES = new Set([301, 302, 303, 307, 308]);

function proxyFakeAddress(address) {
  if (isIP(address) !== 4) return false;
  const [a, b] = address.split(".").map(Number);
  return a === 198 && (b === 18 || b === 19);
}

export function privateAddress(address) {
  const lower = String(address || "").toLowerCase();
  if (
    lower === "::1" ||
    lower === "::" ||
    /^fe[89ab]/.test(lower) ||
    lower.startsWith("fc") ||
    lower.startsWith("fd")
  ) return true;
  if (lower.startsWith("::ffff:")) return privateAddress(lower.slice(7));
  if (isIP(lower) !== 4) return false;
  const [a, b, c] = lower.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 0 || b === 168)) ||
    proxyFakeAddress(lower) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113)
  );
}

export async function checkedPublicUrl(value, resolveImpl = lookup) {
  let url;
  try {
    url = new URL(String(value));
  } catch {
    throw Error("来源网址无效");
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password)
    throw Error("来源只支持公开的 HTTP 或 HTTPS 地址");
  const hostname = url.hostname.toLowerCase();
  if (hostname === "localhost" || hostname.endsWith(".local"))
    throw Error("来源不能指向本机或内网");
  if (isIP(hostname) && privateAddress(hostname))
    throw Error("来源不能指向本机或内网");
  const addresses = await resolveImpl(hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(({ address }) => privateAddress(address) && !proxyFakeAddress(address)))
    throw Error("来源不能指向本机或内网");
  return url;
}

async function readResponse(response, maxBytes) {
  const declared = Number(response.headers?.get?.("content-length"));
  if (declared > maxBytes) throw Error("来源内容超过大小限制");
  if (!response.body) {
    const value = await response.text();
    if (Buffer.byteLength(value) > maxBytes) throw Error("来源内容超过大小限制");
    return value;
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > maxBytes) throw Error("来源内容超过大小限制");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function fetchPublicText(urlValue, {
  fetchImpl = fetch,
  resolveImpl = lookup,
  maxBytes = DEFAULT_MAX_BYTES,
  timeoutMs = 15_000,
  userAgent = "Super Agent-Hot-Source-Flywheel/1.0",
  accept = "text/html, application/xhtml+xml, application/rss+xml, application/atom+xml, application/xml, text/xml",
} = {}) {
  let url = await checkedPublicUrl(urlValue, resolveImpl);
  for (let redirects = 0; redirects < 4; redirects += 1) {
    const response = await fetchImpl(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { Accept: accept, "User-Agent": userAgent },
    });
    if (REDIRECT_CODES.has(response.status)) {
      const location = response.headers.get("location");
      if (!location) throw Error("来源重定向缺少目标地址");
      url = await checkedPublicUrl(new URL(location, url).href, resolveImpl);
      continue;
    }
    if (!response.ok) throw Error(`来源返回 HTTP ${response.status}`);
    return { url: url.href, response, body: await readResponse(response, maxBytes) };
  }
  throw Error("来源重定向次数过多");
}
