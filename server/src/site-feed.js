import { XMLValidator } from "fast-xml-parser";
import { digest } from "./core.js";
import { feedDocument, linkValue, plain } from "./feed-format.js";
import { fetchPublicText } from "./public-fetch.js";

const interval = 30 * 60 * 1000;
const cacheKey = "site.public-feed.v1";
const saveSetting = "INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value";
const workerId = "site-public-feed";

function published(value) {
  const raw = plain(value, 120);
  if (!raw) return null;
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : new Date(ms).toISOString();
}

function readItems(body, base) {
  if (XMLValidator.validate(body) !== true) throw Error("订阅内容不是有效的 XML");
  const { title: sourceTitle, entries } = feedDocument(body);
  const items = [];
  const ids = new Set();
  const urls = new Set();
  for (const entry of entries) {
    const title = plain(entry.title, 250);
    const href = linkValue(entry.link);
    if (!title || typeof href !== "string" || !href.trim()) continue;
    let url;
    try {
      url = new URL(href.trim().replaceAll("&amp;", "&"), base);
    } catch {
      continue;
    }
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.href.length > 4096) continue;
    const id = digest(plain(entry.guid || entry.id, 500) || url.href);
    if (ids.has(id) || urls.has(url.href)) continue;
    ids.add(id);
    urls.add(url.href);
    items.push({ id, title, url: url.href, published_at: published(entry.pubDate || entry.published || entry.updated || entry["dc:date"] || entry.date) });
    if (items.length === 40) break;
  }
  return { name: sourceTitle || new URL(base).hostname, items };
}

export function registerSiteFeed(router, c, auth, supervisor, source, transport) {
  if (!source) return;
  const url = new URL(source);
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) {
    throw Error("SUPER_AGENT_PUBLIC_FEED_URL 需要公开的 HTTP(S) 订阅地址");
  }
  const sourceKey = digest(url.href);
  supervisor.register({
    id: workerId, label: "站点公开订阅", intervalMs: interval, maxBackoffMs: 6 * 60 * 60 * 1000,
    async task() {
      let parsed;
      try {
        const result = await fetchPublicText(url.href, {
          ...transport, timeoutMs: 10000, maxBytes: 1_000_000,
          accept: "application/rss+xml, application/atom+xml, application/xml, text/xml",
          userAgent: "Super Agent Public Feed/1.0",
        });
        parsed = readItems(result.body, result.url);
      } catch (error) {
        c.run(saveSetting, cacheKey + ".failed", sourceKey);
        throw error;
      }
      const snapshot = { ...parsed, sourceKey, observed_at: new Date().toISOString() };
      c.atomic(() => {
        const prior = c.get("SELECT value FROM settings WHERE key=?", cacheKey);
        const old = prior && JSON.parse(prior.value);
        const sameSource = old?.sourceKey === sourceKey;
        const remember = (id) => c.run(
          "INSERT OR IGNORE INTO site_feed_seen(source_key,item_id) VALUES(?,?)", sourceKey, id,
        ).changes;
        // An upgraded instance may already have cached articles before tracking began.
        if (sameSource) for (const item of old.items) remember(item.id);
        const fresh = parsed.items.filter((item) => remember(item.id));
        if (sameSource && fresh.length) {
          const subscribers = c.all(
            "SELECT w.user_id FROM site_feed_watchers w JOIN people p ON p.id=w.user_id WHERE w.source_key=? AND p.disabled=0 AND p.is_guest=0",
            sourceKey,
          );
          for (const { user_id } of subscribers) {
            const letter = c.run(
              "INSERT INTO letters(sender_name,recipient,subject,body,created_at) VALUES(?,?,?,?,?)",
              "订阅提醒", user_id, parsed.name + " · " + fresh.length + " 条更新",
              fresh.map((item) => item.title).join("\n"), snapshot.observed_at,
            );
            c.run("INSERT INTO site_feed_letter_links(letter_id,url) VALUES(?,?)", letter.lastInsertRowid, fresh[0].url);
          }
        }
        c.run(saveSetting, cacheKey, JSON.stringify(snapshot));
        c.run("DELETE FROM settings WHERE key=? AND value=?", cacheKey + ".failed", sourceKey);
      });
      return { discovered: snapshot.items.length };
    },
  });
  router.put("/site-feed/subscription", auth, (req, res) => {
    if (typeof req.body?.enabled !== "boolean")
      return res.status(400).json({ success: false, error: "请选择是否接收订阅提醒" });
    if (req.body.enabled)
      c.run("INSERT OR IGNORE INTO site_feed_watchers(source_key,user_id) VALUES(?,?)", sourceKey, req.user.id);
    else
      c.run("DELETE FROM site_feed_watchers WHERE source_key=? AND user_id=?", sourceKey, req.user.id);
    res.json({ success: true, subscribed: req.body.enabled });
  });
  router.get("/site-feed", (req, res) => {
    res.set("Cache-Control", "private, no-store");
    const saved = c.get("SELECT value FROM settings WHERE key=?", cacheKey);
    const stored = saved ? JSON.parse(saved.value) : null;
    const current = stored?.sourceKey === sourceKey ? stored : null;
    const failed = Boolean(c.get("SELECT 1 FROM settings WHERE key=? AND value=?", cacheKey + ".failed", sourceKey));
    const stale = current && (failed || Date.now() - Date.parse(current.observed_at) > 2 * interval);
    const state = current ? (stale ? "stale" : "ready") : (failed ? "unavailable" : "pending");
    res.json({ success: true, data: {
      subscribed: Boolean(req.user && !req.user.is_guest && c.get(
        "SELECT 1 FROM site_feed_watchers WHERE source_key=? AND user_id=?", sourceKey, req.user.id,
      )),
      name: current?.name || url.hostname, state,
      observed_at: current?.observed_at || null, items: current?.items || [],
    } });
  });
}
