import express from "express";
import { openDatabase } from "./database.js";
import { createCore } from "./core.js";
import { createApp } from "./app.js";
import { createAiRuntime } from "./ai/runtime.js";
import { resolve } from "node:path";

const root = process.env.SUPER_AGENT_DATA_DIR || resolve("data");
const db = openDatabase(resolve(root, "community.sqlite"));
const aiRuntime = createAiRuntime({ dataRoot: root });
const app = createApp(db, {
  mediaRoot: resolve(root, "media"),
  upstream: process.env.DSA_UPSTREAM || "http://127.0.0.1:18080",
  aiRuntime,
});
const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT) || 3010;
const sites = express();
let forumDatabase;
if (process.env.SUPER_AGENT_HOST_MAIN_COMMUNITY) {
  const forumOrigin = new URL(process.env.SUPER_AGENT_HOST_MAIN_COMMUNITY).origin;
  if (forumOrigin === new URL(process.env.SUPER_AGENT_PUBLIC_ORIGIN).origin)
    throw new Error("Main and self-hosted communities require independent origins");
  const directory = resolve(root, "main-community");
  forumDatabase = openDatabase(resolve(directory, "community.sqlite"));
  const sharedAccounts = process.env.SUPER_AGENT_SHARED_COMMUNITY_ACCOUNTS === "1";
  if (sharedAccounts && forumDatabase.prepare("SELECT 1 FROM people WHERE is_guest=0 AND password_hash<>'!' LIMIT 1").get())
    throw Error("Existing forum accounts must be linked by their owners before enabling shared login");
  sites.use("/main-community", createApp(forumDatabase, {
    mediaRoot: resolve(directory, "media"), communityOnly: true,
    accountAuthority: sharedAccounts ? createCore(db) : null,
    fieldIds: [], publicFeedUrl: "", requestOrigins: [forumOrigin],
  }));
}
sites.use(app);
const server = sites.listen(port, host, () =>
  console.log(`Super Agent listening on ${host}:${port}`),
);
async function stop() {
  app.locals.hotSourceSupervisor?.stop?.();
  await aiRuntime.close();
  server.close(() => {
    forumDatabase?.close();
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
