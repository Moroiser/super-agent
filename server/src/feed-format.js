import { XMLParser } from "fast-xml-parser";

export const plain = (value, max = 400) =>
  String(value?.["#text"] ?? value ?? "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

export function linkValue(value) {
  if (Array.isArray(value)) {
    const alternate = value.find((entry) => !entry.rel || entry.rel === "alternate");
    return linkValue(alternate || value[0]);
  }
  return value?.href || value?.["#text"] || value;
}

export function feedDocument(body) {
  const document = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "",
    textNodeName: "#text",
    processEntities: false,
  }).parse(body);
  const channel = document?.rss?.channel;
  const atom = document?.feed;
  if (!channel && !atom) throw Error("来源内容不是可识别的 RSS 或 Atom 订阅");
  const raw = channel?.item ?? atom?.entry;
  const entries = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return { title: plain(channel?.title || atom?.title, 160), entries };
}
