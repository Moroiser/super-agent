import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve, join } from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { parseArgs } from "node:util";
import { enableSidebarBrowser } from "./profile-patch.mjs";
const { values } = parseArgs({ options: { config: {type:"string"}, profile: {type:"string", default:"web"},
  output: {type:"string"}, "prepare-only": {type:"boolean"} } });
if (!values.config) throw new Error("Use --config <instance-projects.json> [--profile web]");
const config = JSON.parse(readFileSync(values.config, "utf8"));
function httpsUrl(value, base) {
  const url = new URL(value, base);
  if (url.protocol !== "https:" || url.username || url.password || url.hash)
    throw new Error("Use an HTTPS project URL without credentials or a fragment");
  return url.href;
}
const origin = new URL(httpsUrl(config.site)).origin;
if (!Array.isArray(config.fields) || !Array.isArray(config.projects)) throw new Error("Supply fields and projects arrays");
globalThis.__SUPER_AGENT_INSTANCE__ = { publicOrigin: origin, fields: config.fields.join(","),
  catalogProjects: config.projects.join(","), externalProjects: config.externalProjects || {} };
const { projects, sections, projectRoute } = await import("../../web/src/config/site.js");
const list = [];
// Keep targets with an explicit frame restriction or sensitive control surface link-only.
// First-party website routes are enabled by the narrow Nginx allow-list, not by bypassing headers.
const NON_EMBEDDABLE_PROJECT_IDS = new Set([
  "home", "server",
]);
function add(id, label, url, kind, extra = {}) {
  if (!/^[a-z][a-z0-9-]{0,48}$/.test(id) || list.some(p => p.id === id)) throw new Error("Duplicate or invalid project " + id);
  const project = {id, label, url:httpsUrl(url, origin), kind, packageName:"dsh-super-agent-" + id, ...extra};
  if (NON_EMBEDDABLE_PROJECT_IDS.has(id)) project.embed = false;
  list.push(project);
}
if (!config.mainCommunity) throw new Error("Set mainCommunity to the public forum URL");
const mainUrl = httpsUrl(config.mainCommunity);
const localUrl = new URL("/community", origin).href;
if (new URL(mainUrl).origin === origin) throw new Error("The two communities must have different origins");
add("community", "Super Agent", localUrl, "community", {sidebar:true, order:12, communities:[
  { id:"main-community", label:"主社区", url:mainUrl, kind:"community" },
  { id:"self-community", label:"自建社区", url:localUrl, kind:"community" },
]});
for (const p of projects) add(p.id, p.name, projectRoute(p) || p.href, "application");
for (const s of sections.filter(s => (s.view === "news" && s.externalUrl) || s.feedUrl)) {
  const url = httpsUrl(s.externalUrl || s.path, origin);
  add(s.verticalId + "-hot", s.label, url, "hot", {feed:s.feedUrl ? httpsUrl(s.feedUrl, origin) : url.replace(/\/$/, "") + "/feed.xml"});
}
for (const entry of config.extraProjects || []) add(entry.id, entry.label, entry.url, "application");
const root = resolve(values.output || join(homedir(), ".local/share/super-agent/dsh-plugins"));
const template = new URL("../../plugins/projects/", import.meta.url);
const host = readFileSync(new URL("host.mjs",template),"utf8");
const client = readFileSync(new URL("client.template.js",template),"utf8");
const install = [];
for (const project of list) {
  const definition = JSON.stringify(project);
  const version = createHash("sha256").update(definition + host + client).digest("hex").slice(0,12);
  const dir = join(root, project.id, version);
  mkdirSync(dir,{recursive:true});
  const manifest = {name:project.packageName, version:"1.0.0-" + version, type:"module", license:"MIT",
    description:project.label, exports:{".":"./host.mjs","./client":"./client.js","./package.json":"./package.json"},
    dsh:{bundle:{patch:"./cordis.patch.yml"},client:{platform:"web"}}};
  writeFileSync(join(dir,"package.json"),JSON.stringify(manifest,null,2));
  writeFileSync(join(dir,"project.json"),definition);
  writeFileSync(join(dir,"host.mjs"),host);
  writeFileSync(join(dir,"client.js"),"(() => { const PROJECT = " + definition + ";\n" + client + "\n})();");
  writeFileSync(join(dir,"cordis.patch.yml"),"- insert:\n    - id: " + project.packageName + "\n      name: " + project.packageName + "\n");
  install.push("file:" + dir);
}
if (!values["prepare-only"]) {
  const result = spawnSync("dsh", ["plugin","--profile",values.profile,"add", ...install],{stdio:"inherit"});
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
  // Retire only the previous Super Agent community bundles after installing their replacement.
  const profileRoot = join(process.env.DSH_HOME || join(homedir(), ".dsh"), "profiles", values.profile);
  const profile = JSON.parse(readFileSync(join(profileRoot, "package.json"), "utf8"));
  const legacy = ["dsh-super-agent-main-community", "dsh-super-agent-self-community"]
    .filter(name => Object.hasOwn(profile.dependencies || {}, name));
  if (legacy.length) {
    const removed = spawnSync("dsh", ["plugin", "--profile", values.profile, "remove", ...legacy], {stdio:"inherit"});
    if (removed.error) throw removed.error;
    if (removed.status !== 0) process.exit(removed.status || 1);
  }
  if (list.some(p => p.kind !== "community" && p.embed !== false) && enableSidebarBrowser(values.profile))
    console.log("Enabled the native DSH Sidebar Browser; restart this profile to apply it.");
}
console.log(list.map(p => p.packageName).join("\n"));
