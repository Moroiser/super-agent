import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { FIELD_PACKS, fieldPackIds } from "../../shared/fields/registry.js";
import { enabledVerticals, hotOriginsFromEnv, verticalSections } from "../../shared/verticals.js";
import { localNewsProductionEnabled, newsVerticalIds } from "../src/news-verticals.js";
import { openDatabase } from "../src/database.js";
import { createApp } from "../src/app.js";

test("public framework ships only the fictional example Field Pack", () => {
  assert.deepEqual(fieldPackIds(), ["example"]);
  assert.equal(FIELD_PACKS.length, 1);
  assert.deepEqual(newsVerticalIds(), []);
  assert.equal(localNewsProductionEnabled(), false);
});

test("hotOriginsFromEnv validates example origin and rejects insecure values", () => {
  const ok = hotOriginsFromEnv({ SUPER_AGENT_HOT_EXAMPLE_PUBLIC_ORIGIN: "https://hot.example.org" });
  assert.deepEqual(ok, { example: "https://hot.example.org" });
  assert.throws(
    () => hotOriginsFromEnv({ SUPER_AGENT_HOT_EXAMPLE_PUBLIC_ORIGIN: "http://hot.example.org" }),
    /HTTPS origin/,
  );
  assert.throws(
    () => hotOriginsFromEnv({ SUPER_AGENT_HOT_EXAMPLE_PUBLIC_ORIGIN: "https://hot.example.org/path" }),
    /HTTPS origin/,
  );
});

test("example Field Pack hides native HOT modules until an HTTPS origin is configured", () => {
  const withoutOrigin = verticalSections(["example"], {});
  assert.ok(withoutOrigin.some((s) => s.key === "examplePlaza"));
  assert.equal(withoutOrigin.some((s) => s.key === "exampleNews"), false);
  const withOrigin = verticalSections(["example"], { example: "https://hot.example.org" });
  const news = withOrigin.find((s) => s.key === "exampleNews");
  assert.equal(news?.externalUrl, "https://hot.example.org");
  assert.equal(enabledVerticals(["example"]).length, 1);
});

test("Core-only Express server boots with fresh SQLite and enforces fail-closed admin auth", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sa-public-smoke-"));
  const db = openDatabase(join(dir, "community.sqlite"));
  const app = createApp(db, {
    mediaRoot: join(dir, "media"),
    testing: true,
    fieldIds: [],
    publicFeedUrl: "",
  });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  try {
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;
    const health = await fetch(`${base}/api/v2/health`);
    assert.equal(health.status, 200);
    const healthJson = await health.json();
    assert.equal(healthJson.success, true);
    assert.equal(healthJson.database, true);

    const feed = await fetch(`${base}/api/v2/feed`);
    assert.equal(feed.status, 200);

    const admin = await fetch(`${base}/api/v2/admin/hot-control/example`);
    assert.equal(admin.status, 401);
    assert.deepEqual(app.locals.hotControl.targets, []);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
