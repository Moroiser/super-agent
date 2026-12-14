import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { request } from "node:http";
import { appSsoRoutes } from "../src/app-sso.js";

test("Server Console tickets require the bound, active admin and a dedicated one-time exchange", async (t) => {
  const state = "A".repeat(43);
  const sessionHash = "b".repeat(64);
  const ownerSecret = "d".repeat(43);
  const appSecret = "p".repeat(43);
  const host = "portal.example.org";
  const bound = { id: 7, account_key: "bound", role: "admin", login_name: "owner" };
  const other = { id: 8, account_key: "other", role: "admin" };
  let live = true;
  const db = {
    get(sql, key, hash) {
      if (sql.includes("FROM sessions")) return live && key === "bound" && hash === sessionHash ? { active: 1 } : undefined;
      return key === "bound" ? bound : undefined;
    },
  };
  const app = express();
  app.use(express.json());
  appSsoRoutes(app, db, (req, res, next) => {
    const account = req.get("Authorization");
    if (!account) return res.sendStatus(401);
    req.user = account === "bound" ? bound : other;
    req.sessionHash = sessionHash;
    next();
  }, {
    targets: new Map([["regular", "https://other.example.org"]]),
    secret: appSecret, ownerSecret, ownerAccount: "bound",
    ownerUrl: "https://owner.example.org/", publicOrigin: "https://" + host,
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  t.after(() => server.close());
  const post = (path, data, headers = {}) => new Promise((resolve, reject) => {
    const body = JSON.stringify(data);
    const req = request({
      host: "127.0.0.1", port: server.address().port, path: "/sso/" + path, method: "POST",
      headers: { Host: host, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body), ...headers },
    }, (res) => {
      const chunks = [];
      res.on("data", chunk => chunks.push(chunk));
      res.on("end", () => resolve({ status: res.statusCode, json: () => JSON.parse(Buffer.concat(chunks)) }));
    });
    req.once("error", reject);
    req.end(body);
  });
  const readOwner = (headers = {}) => new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port: server.address().port,
      path: "/sso/owner-read", headers: { Host: host, ...headers } }, res => {
      res.resume(); resolve(res.statusCode);
    });
    req.once("error", reject);
    req.end();
  });
  assert.equal(await readOwner(), 401);
  assert.equal(await readOwner({Authorization: "other"}), 403);
  assert.equal(await readOwner({Authorization: "bound", Host: "other.example.org"}), 403);
  assert.equal(await readOwner({Authorization: "bound"}), 204);
  live = false;
  assert.equal(await readOwner({Authorization: "bound"}), 403);
  live = true;
  const issue = (headers, payload = {}) => post("ticket", { app: "server-console", state, ...payload }, headers);
  const redeem = (ticket, headers = {}, proof = state) => post("redeem", { app: "server-console", state: proof, ticket }, {
    "X-App-Sso-Secret": ownerSecret, ...headers,
  });
  assert.equal((await issue({})).status, 401);
  assert.equal((await issue({ Authorization: "other" })).status, 403);
  assert.equal((await issue({ Authorization: "bound", Host: "community.example.org" })).status, 403);
  assert.equal((await issue({ Authorization: "bound" }, { state: "bad" })).status, 403);
  const issued = async () => (await (await issue({ Authorization: "bound" })).json()).data.ticket;
  let ticket = await issued();
  assert.equal((await redeem(ticket, { "X-App-Sso-Secret": appSecret })).status, 403);
  assert.equal((await redeem(ticket, {}, "B".repeat(43))).status, 401);
  assert.equal((await redeem(ticket)).status, 401);
  ticket = await issued();
  const ok = await redeem(ticket);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).data.sessionHash, sessionHash);
  assert.equal((await redeem(ticket)).status, 401);
  const check = () => post("owner-session", { accountKey: "bound", sessionHash }, { "X-App-Sso-Secret": ownerSecret });
  assert.equal((await check()).status, 204);
  ticket = await issued();
  live = false;
  assert.equal((await check()).status, 401);
  assert.equal((await redeem(ticket)).status, 401);
  assert.equal((await post("verify-password", { app: "server-console" }, { "X-App-Sso-Secret": appSecret })).status, 404);
});
