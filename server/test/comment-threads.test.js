import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createApp } from "../src/app.js";
import { openDatabase } from "../src/database.js";

test("comments enforce strict 2-level main-floor/sub-floor threading and persistent likes", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "sa-threads-"));
  mkdirSync(join(dir, "uploads"), { recursive: true });
  mkdirSync(join(dir, "static"), { recursive: true });
  const db = openDatabase(join(dir, "community.sqlite"));
  const app = createApp(db, { testing: true, communityOnly: true, fieldIds: [], mediaRoot: join(dir, "uploads") });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  t.after(() => {
    server.close();
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const base = `http://127.0.0.1:${server.address().port}/api/v2`;
  const req = async (path, method = "GET", body, token) => {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const res = await fetch(base + path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, json: await res.json() };
  };

  const ra = await req("/register", "POST", { username: "alice_user", password: "AlicePass123!" }); assert.equal(ra.status, 201, JSON.stringify(ra));
  const rb = await req("/register", "POST", { username: "bob_user", password: "BobPass12345!" }); assert.equal(rb.status, 201, JSON.stringify(rb));

  const aliceLogin = await req("/login", "POST", { username: "alice_user", password: "AlicePass123!" });
  const bobLogin = await req("/login", "POST", { username: "bob_user", password: "BobPass12345!" });
  assert.equal(aliceLogin.status, 200);
  assert.equal(bobLogin.status, 200);

  const post1 = await req("/posts", "POST", { title: "Post 1", content: "Hello world" }, aliceLogin.json.token);
  const post2 = await req("/posts", "POST", { title: "Post 2", content: "Other post" }, aliceLogin.json.token);
  assert.equal(post1.status, 201, JSON.stringify(post1));
  assert.equal(post2.status, 201, JSON.stringify(post2));

  // Main floor comment by Alice
  const c1 = await req(`/posts/${post1.json.id}/comments`, "POST", { content: "Main floor A" }, aliceLogin.json.token);
  assert.equal(c1.status, 201);
  assert.equal(c1.json.parent_id, null);

  // Bob replies to Alice's main floor -> sub-floor under c1
  const c2 = await req(
    `/posts/${post1.json.id}/comments`,
    "POST",
    { content: "Sub floor B replying to A", reply_to_comment_id: c1.json.id },
    bobLogin.json.token,
  );
  assert.equal(c2.status, 201);
  assert.equal(c2.json.parent_id, c1.json.id);
  assert.equal(c2.json.reply_to_comment_id, c1.json.id);
  assert.equal(c2.json.reply_to_username, "alice_user");

  // Alice replies to Bob's sub-floor -> MUST flatten under main floor c1!
  const c3 = await req(
    `/posts/${post1.json.id}/comments`,
    "POST",
    { content: "Sub floor C replying to B", reply_to_comment_id: c2.json.id },
    aliceLogin.json.token,
  );
  assert.equal(c3.status, 201);
  assert.equal(c3.json.parent_id, c1.json.id);
  assert.equal(c3.json.reply_to_comment_id, c2.json.id);
  assert.equal(c3.json.reply_to_username, "bob_user");

  // Cross-post reply MUST be rejected
  const bad = await req(
    `/posts/${post2.json.id}/comments`,
    "POST",
    { content: "Invalid cross-post", reply_to_comment_id: c1.json.id },
    bobLogin.json.token,
  );
  assert.equal(bad.status, 404);

  // Comment likes persist per user
  const like1 = await req(`/posts/${post1.json.id}/comments/${c2.json.id}/like`, "POST", undefined, aliceLogin.json.token);
  assert.equal(like1.status, 200);
  assert.equal(like1.json.likes, 1);
  assert.equal(like1.json.is_liked, true);

  const listAsAlice = await req(`/posts/${post1.json.id}/comments`, "GET", undefined, aliceLogin.json.token);
  const subRowAlice = listAsAlice.json.data.find((x) => x.id === c2.json.id);
  assert.equal(subRowAlice.likes, 1);
  assert.equal(subRowAlice.is_liked, true);

  const listAsBob = await req(`/posts/${post1.json.id}/comments`, "GET", undefined, bobLogin.json.token);
  const subRowBob = listAsBob.json.data.find((x) => x.id === c2.json.id);
  assert.equal(subRowBob.likes, 1);
  assert.equal(subRowBob.is_liked, false);

  const unlike1 = await req(`/posts/${post1.json.id}/comments/${c2.json.id}/like`, "DELETE", undefined, aliceLogin.json.token);
  assert.equal(unlike1.status, 200);
  assert.equal(unlike1.json.likes, 0);
  assert.equal(unlike1.json.is_liked, false);
});
