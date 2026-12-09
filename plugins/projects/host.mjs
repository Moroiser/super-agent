import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

const project = JSON.parse(readFileSync(new URL("./project.json", import.meta.url)));
export const name = project.packageName;
export const inject = ["tools"];
async function request(url, signal, options = {}) {
  const response = await fetch(url, { redirect: "error", ...options,
    signal: AbortSignal.any([signal || new AbortController().signal, AbortSignal.timeout(12000)]) });
  if (!response.ok) throw new Error("Project returned HTTP " + response.status);
  return response;
}
async function rss(url, signal) {
  const response = await request(url, signal);
  const reader = response.body.getReader();
  const chunks = [];
  let bytes = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.length;
      if (bytes > 2097152) throw new Error("Feed exceeds 2 MiB");
      chunks.push(Buffer.from(chunk.value));
    }
  } finally { await reader.cancel(); }
  const xml = Buffer.concat(chunks).toString("utf8");
  if (!/<(?:rss|feed)[\s>]/i.test(xml)) throw new Error("Expected RSS or Atom");
  return xml;
}
const string = { type: "string" };
export function apply(ctx) {
  for (const target of project.communities ?? [project]) applyProject(ctx, target);
}

function applyProject(ctx, project) {
  const toolPrefix = project.id.replaceAll("-", "_");
  const community = project.kind === "community";
  const endpoint = new URL("/api/v2/", project.url);
  const feedPath = "/super-agent/projects/" + project.id + "/feed";

  async function feed(query, signal) {
    const url = new URL("feed", endpoint);
    url.searchParams.set("limit", "12");
    url.searchParams.set("q", query);
    const data = await (await request(url, signal)).json();
    return data.data.map(row => ({ id: row.id, title: row.title, content: row.content,
      author: row.username, url: new URL("/post/" + row.id, endpoint).href }));
  }

  function register(ctx, suffix, description, properties, required, execute) {
    ctx.tools.register({ name: "sa_" + toolPrefix + "_" + suffix, description,
      parameters: { type: "object", properties, required, additionalProperties: false },
      output: { schema: { type: "string" }, render: (_, text) => [{ type: "text", text }] },
      execute });
  }

  async function sessionAccount(exec) {
    const id = exec.agent?.id;
    const file = join(homedir(), ".config/super-agent/forum-sessions", project.id + ".json");
    const bindings = await readFile(file, "utf8").then(JSON.parse).catch(error => {
      if (error.code === "ENOENT") return {};
      throw error;
    });
    const binding = id && Object.hasOwn(bindings, id) && bindings[id];
    if (!binding || binding.origin !== endpoint.origin || !binding.token)
      throw new Error("Bind an account for this project and DSH session first");
    return binding;
  }

  if (!community) {
    register(ctx, "open", "Open " + project.label + " using this instance's native application.", {}, [],
      async () => project.url);
    if (project.id === "dsa") {
      // Only the administrator supplies the service URL. Callers select a symbol.
      if (process.env.DSA_BASE_URL) {
        const origin = new URL(process.env.DSA_BASE_URL);
        register(ctx, "quote", "Read a public stock or index quote without starting an analysis.",
          { symbol: string }, ["symbol"], async ({ symbol }, exec) => {
            if (typeof symbol !== "string" || !/^[A-Z0-9.^:_-]{1,20}$/i.test(symbol))
              throw new Error("Invalid stock code");
            const url = new URL("/api/v1/stocks/" + encodeURIComponent(symbol) + "/quote", origin);
            const quote = await (await request(url, exec.signal)).json();
            const fields = ["stock_code", "stock_name", "current_price", "change", "change_percent", "update_time"];
            return JSON.stringify(Object.fromEntries(fields.map(key => [key, quote[key] ?? null])));
          });
      }
      const base = new URL("projects/daily-stock-analysis/", endpoint);
      async function call(path, exec, body) {
        const account = await sessionAccount(exec);
        const headers = { Authorization: "Bearer " + account.token, "Content-Type": "application/json" };
        const r = await request(new URL(path, base), exec.signal, { headers,
          method: body ? "POST" : "GET", body: body ? JSON.stringify(body) : undefined });
        return r.json();
      }
      register(ctx, "analyze", "Run stock analysis for the bound account on this instance.",
        { symbol: string }, ["symbol"], async (args, exec) => {
          if (!/^[A-Z0-9.^:_-]{1,20}$/i.test(args.symbol)) throw new Error("Invalid stock code");
          await call("session", exec, {});
          const result = await call("native/api/v1/analysis/analyze", exec, {stock_code: args.symbol});
          return JSON.stringify({ task_id: result.task_id });
        });
      register(ctx, "status", "Read an analysis result owned by the bound account.",
        { task: string }, ["task"], async (args, exec) => {
          if (!/^[A-Za-z0-9_-]{1,128}$/.test(args.task)) throw new Error("Invalid task ID");
          return JSON.stringify(await call("native/api/v1/analysis/status/" + args.task, exec));
        });
    }
    if (project.feed) register(ctx, "feed", "Read the current public RSS feed for " + project.label, {}, [],
      async (_, exec) => (await rss(project.feed, exec.signal)).slice(0, 50000));
    if (project.feed) serveFeed(ctx, feedPath, () => rss(project.feed), "application/xml");
    return;
  }
  register(ctx, "feed", "Read public posts in " + project.label, { query: string }, [],
    async (args, exec) => JSON.stringify(await feed(String(args.query || "").slice(0,120), exec.signal)));
  register(ctx, "post", "Publish a post to " + project.label + " as the account bound to this session.",
    { title: string, content: string }, ["content"], async (args, exec) => {
      if (typeof args.content !== "string" || !args.content.trim() || args.content.length > 5000 ||
          (args.title !== undefined && (typeof args.title !== "string" || args.title.length > 80)))
        throw new Error("Invalid post title or content");
      const binding = await sessionAccount(exec);
      const result = await (await request(new URL("posts", endpoint), exec.signal, { method: "POST",
        headers: { Authorization: "Bearer " + binding.token, "Content-Type": "application/json" },
        body: JSON.stringify({ title: args.title || "", content: args.content }) })).json();
      if (!Number.isSafeInteger(result.id)) throw new Error("Community returned an invalid post ID");
      return new URL("/post/" + result.id, endpoint).href;
    });
  register(ctx, "reply", "Reply to a post in " + project.label + " as the bound account.",
    { post: { type: "integer" }, content: string }, ["post", "content"], async (args, exec) => {
      if (!Number.isSafeInteger(args.post) || args.post < 1 || typeof args.content !== "string" ||
          !args.content.trim() || args.content.length > 1000) throw new Error("Invalid reply");
      const binding = await sessionAccount(exec);
      await request(new URL("posts/" + args.post + "/comments", endpoint), exec.signal, {
        method: "POST", headers: { Authorization: "Bearer " + binding.token, "Content-Type": "application/json" },
        body: JSON.stringify({content: args.content}) });
      return new URL("/post/" + args.post, endpoint).href;
    });
  serveFeed(ctx, feedPath, async () => JSON.stringify(await feed("", undefined)), "application/json");
}
function serveFeed(ctx, feedPath, read, contentType) {
  ctx.inject(["webServer"], child => {
    child.effect(() => child.webServer.register({ kind: "exact", path: feedPath,
      handler: async (req, res) => {
        if (req.method !== "GET") { res.writeHead(405).end(); return; }
        try {
          const body = await read();
          res.writeHead(200, { "Content-Type": contentType, "Cache-Control": "no-store" });
          res.end(body);
        } catch {
          res.writeHead(502, { "Content-Type": "application/json" }).end("[]");
        }
      } }), project.id + " feed");
  });
}
