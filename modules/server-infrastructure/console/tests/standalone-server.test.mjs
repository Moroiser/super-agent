import test from "node:test";
import assert from "node:assert/strict";
import { createStandaloneConsoleServer } from "../server/standalone.js";

test("standalone console server serves read-only HTML, API snapshots, and blocks traversal", async () => {
  const server = createStandaloneConsoleServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    const htmlRes = await fetch(`${base}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /Super Agent · Portable Server Console/);

    const ovRes = await fetch(`${base}/api/overview`);
    assert.equal(ovRes.status, 200);
    const ov = await ovRes.json();
    assert.ok(ov.host.cpu_count >= 1);
    assert.ok(Array.isArray(ov.system.services));

    const contRes = await fetch(`${base}/api/continuity`);
    assert.equal(contRes.status, 200);
    const cont = await contRes.json();
    assert.ok(Array.isArray(cont.open));
    assert.ok(Array.isArray(cont.recent_done));
    assert.ok(Array.isArray(cont.worktree_alerts));

    const epRes = await fetch(`${base}/api/entrypoints`);
    assert.equal(epRes.status, 200);
    const ep = await epRes.json();
    assert.ok(Array.isArray(ep.entries) && ep.entries.length >= 3);
    assert.equal(ep.entries[0].label, "Super Agent Portal");

    const usageRes = await fetch(`${base}/api/ai-usage`);
    assert.equal(usageRes.status, 200);
    const usage = await usageRes.json();
    assert.ok(Array.isArray(usage.entries) && usage.entries.length >= 1);

    const staticOk = await fetch(`${base}/static/host-overview.js`);
    assert.equal(staticOk.status, 200);

    const traversal = await fetch(`${base}/static/%2e%2e/package.json`);
    assert.equal(traversal.status, 404);

    const postDenied = await fetch(`${base}/api/overview`, { method: "POST" });
    assert.equal(postDenied.status, 405);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
