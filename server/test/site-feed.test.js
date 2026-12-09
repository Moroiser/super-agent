import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createApp } from "../src/app.js";
import { openDatabase } from "../src/database.js";

test("the public subscription keeps its last successful feed, isolates sources and survives restart", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "sa-site-feed-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let xml = "";
  let pulls = 0;
  async function serve(source, run) {
    const db = openDatabase(join(dir, "core.sqlite"));
    const app = createApp(db, {
      testing: true, fieldIds: [], mediaRoot: dir, publicFeedUrl: source,
      newsResolveImpl: async () => [{ address: "93.184.216.34", family: 4 }],
      newsFetchImpl: async () => { pulls++; return new Response(xml); },
    });
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const url = "http://127.0.0.1:" + server.address().port + "/api/v2/";
    const get = (path, options) => fetch(url + path, options);
    const read = async () => (await (await get("site-feed")).json()).data;
    const collect = () => app.locals.hotSourceSupervisor.runNow("site-public-feed");
    try { await run({ get, read, collect }); }
    finally { await new Promise(resolve => server.close(resolve)); db.close(); }
  }
  const source = "https://research.example/rss";
  await serve("", async ({ get }) => {
    assert.equal((await get("site-feed")).status, 404);
    assert.equal((await (await get("feed")).json()).meta.site_feed_enabled, undefined);
  });
  const item = "<item><guid>1</guid><title>Example</title><link>/post?a=1&amp;b=2</link><pubDate>2026-11-01</pubDate></item>";
  await serve(source, async ({ get, read, collect }) => {
    assert.equal((await (await get("feed")).json()).meta.site_feed_enabled, true);
    assert.equal((await read()).state, "pending");
    xml = "<rss><channel><title>Research</title>" + item + item +
      "<item><title>Invalid</title><link>javascript:invalid</link></item></channel></rss>";
    await collect();
    const ready = await read();
    assert.equal(ready.state, "ready");
    assert.equal(ready.items.length, 1);
    assert.equal(ready.items[0].url, "https://research.example/post?a=1&b=2");
    assert.equal(ready.items[0].published_at, "2026-11-01");
    assert.equal(pulls, 1);
    xml = "<rss><channel></rss>";
    await collect();
    const stale = await read();
    assert.equal(stale.state, "stale");
    assert.deepEqual(stale.items, ready.items);
    assert.equal(stale.observed_at, ready.observed_at);
  });
  await serve(source, async ({ read }) => {
    const restored = await read();
    assert.equal(restored.items[0].title, "Example");
    assert.equal(restored.state, "stale");
  });
  let owner, other;
  const withToken = (token) => ({ headers: { authorization: "Bearer " + token } });
  const follow = (get, token, enabled) => get("site-feed/subscription", {
    method: "PUT", headers: { "content-type": "application/json", ...(token ? withToken(token).headers : {}) },
    body: JSON.stringify({ enabled }),
  });
  const mail = async (get, token) => (await (await get("mail", withToken(token))).json()).data.messages;
  await serve(source, async ({ get, collect }) => {
    async function signIn(username) {
      const request = { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ username, password: "test-only-password" }) };
      assert.equal((await get("register", request)).status, 201);
      const login = await get("login", request);
      assert.equal(login.status, 200);
      return (await login.json()).token;
    }
    owner = await signIn("reader_one");
    other = await signIn("reader_two");
    assert.equal((await follow(get, null, true)).status, 401);
    assert.equal((await follow(get, owner, true)).status, 200);
    assert.equal((await follow(get, owner, true)).status, 200);
    xml = "<rss><channel><title>Research</title>" + item + "</channel></rss>";
    await collect();
    assert.equal((await mail(get, owner)).length, 0);
    xml = xml.replace("</channel>", "<item><guid>2</guid><title>Next</title><link>/next</link></item></channel>");
    await collect();
    await collect();
    const letters = await mail(get, owner);
    assert.equal(letters.length, 1);
    assert.equal(letters[0].source_url, "https://research.example/next");
    assert.match(letters[0].body, /Next/);
    assert.equal((await mail(get, other)).length, 0);
  });
  await serve(source, async ({ get, collect }) => {
    await collect();
    assert.equal((await mail(get, owner)).length, 1);
    assert.equal((await follow(get, owner, false)).status, 200);
    xml = xml.replace("</channel>", "<item><guid>3</guid><title>Third</title><link>/third</link></item></channel>");
    await collect();
    assert.equal((await mail(get, owner)).length, 1);
  });
  xml = "<rss><channel></rss>";
  await serve("https://example.org/atom", async ({ read, collect }) => {
    assert.equal((await read()).state, "pending");
    assert.deepEqual((await read()).items, []);
    await collect();
    assert.equal((await read()).state, "unavailable");
    xml = '<feed><title>Updates</title><entry><title>Note</title><link rel="alternate" href="/note"/><id>n</id></entry></feed>';
    await collect();
    assert.equal((await read()).items[0].url, "https://example.org/note");
    xml = "<feed><title>Updates</title></feed>";
    await collect();
    const empty = await read();
    assert.equal(empty.state, "ready");
    assert.deepEqual(empty.items, []);
  });
});
