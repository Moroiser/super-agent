#!/usr/bin/env node
/**
 * Read-only, on-demand source freshness report. The canonical source links
 * remain in docs/DESIGN-AND-QUALITY-BASIS.md; no second registry or daemon.
 * An upstream HEAD update is evidence to review, NOT an approved design rule.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const qualityURL = new URL("../../docs/DESIGN-AND-QUALITY-BASIS.md", import.meta.url);
const visualSites = new Set(["www.apple.com", "linear.app", "www.xiaohongshu.com", "developer.alibaba.com", "fusion.design", "meta.discourse.org", "ant.design", "github.com"]);
const officialSites = new Set([
  ...visualSites, "primer.style", "mp.weixin.qq.com", "atlassian.design", "www.carbondesignsystem.com",
  "developer.apple.com", "www.ibm.com", "www.w3.org", "www.designtokens.org", "www.nngroup.com", "www.iso.org",
  "playwright.dev", "storybook.js.org", "web.dev"
]);
const sourceSections = ["研究依据与采纳结论", "活的上游来源与版本核查", "视觉与动效规则", "风格参考实证：小红书"];
const unique = values => [...new Set(values)].sort();

export function collectSources(markdown) {
  const sections = markdown.split(/(?=^### )/m)
    .filter(part => sourceSections.some(title => part.startsWith("### " + title)));
  const text = sections.join("\n");
  // Existing prose includes both Markdown links and literal URL code spans.
  // Normalize them without creating a second machine-readable registry.
  const urls = [...text.matchAll(/https:\/\/[^\s)<>\x60]+/g)].map(x => x[0].replace(/&amp;/g, "&"));
  const repositories = [];
  const pages = [];
  const referencePaths = {};
  // Version references in the existing Markdown are historical evidence,
  // not a moving lockfile or duplicate catalog.
  const historicalHeads = {};
  const historicalTable = markdown.split("### 活的上游来源与版本核查")[1]?.split(/^### /m)[0] ?? "";
  for (const line of historicalTable.split("\n")) {
    const matchRepo = line.match(/https:\/\/github\.com\/([\w.-]+\/[\w.-]+)/);
    const matchSha = line.match(/(?:HEAD|默认分支)[^\x60\n]{0,30}\x60([0-9a-f]{7,40})\x60/);
    if (matchRepo && matchSha) historicalHeads[matchRepo[1]] = matchSha[1];
  }
  for (const url of urls) {
    let u;
    try { u = new URL(url); } catch { continue; }
    if (u.hostname === "github.com" && ["/marketplace", "/features"].includes(u.pathname)) {
      pages.push(u.origin + u.pathname);
    } else if (u.hostname === "github.com") {
      const parts = u.pathname.split("/").filter(Boolean);
      const [owner, repo] = parts;
      if (owner && repo) {
        const name = owner + "/" + repo.replace(/\.git$/, "");
        repositories.push(name);
        // Only explicit file-level references define scoped design sources.
        // Do not infer a path from a branch name or a repository landing page.
        if (parts[2] === "blob" && (parts[3] === "master" || parts[3] === "main") && parts.length > 4) {
          (referencePaths[name] ??= []).push(parts.slice(4).map(decodeURIComponent).join("/"));
        }
      }
    } else if (officialSites.has(u.hostname)) {
      pages.push(u.origin + u.pathname + u.search);
    }
  }
  for (const [repo, paths] of Object.entries(referencePaths)) referencePaths[repo] = unique(paths);
  return { repositories: unique(repositories), pages: unique(pages), historicalHeads, referencePaths };
}

// Multiple task-relevant selectors use the existing canonical source inventory.
export function selectSources(sources, matches = []) {
  const selectors = matches.map(value => String(value).trim().toLowerCase());
  for (const match of selectors) {
    if (!match || match.startsWith("--")) throw new Error("--match requires a repository or page fragment");
    if (![...sources.repositories, ...sources.pages].some(s => s.toLowerCase().includes(match)))
      throw new Error("no matching upstream source: " + match);
  }
  const selected = value => !selectors.length || selectors.some(match => value.toLowerCase().includes(match));
  return {
    repositories: sources.repositories.filter(selected),
    pages: sources.pages.filter(selected),
  };
}

export function compareHistoricalCommit(current, recorded) {
  if (!current) return "unverified";
  if (!recorded) return "not-recorded";
  return current.startsWith(recorded) ? "unchanged" : "changed";
}

async function get(url, fetcher) {
  try {
    const response = await fetcher(url, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "Super Agent-Design-Source-Review" },
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) return { status: response.status, body: null };
    return { status: response.status, body: await response.json() };
  } catch {
    return { status: "network-error", body: null };
  }
}

export async function checkRepository(repo, fetcher = fetch, date = new Date().toISOString()) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error("invalid GitHub repository");
  const endpoint = "https://api.github.com/repos/" + repo;
  const [commit, release] = await Promise.all([
    get(endpoint + "/commits/HEAD", fetcher),
    get(endpoint + "/releases/latest", fetcher),
  ]);
  const head = typeof commit.body?.sha === "string" ? commit.body.sha : null;
  const stable = typeof release.body?.tag_name === "string" ? release.body.tag_name : null;
  return {
    repo,
    url: "https://github.com/" + repo,
    checkedAt: date,
    status: head ? "verified" : "unverified",
    head,
    committedAt: commit.body?.commit?.committer?.date ?? null,
    stable,
    releasedAt: release.body?.published_at ?? null,
    stableStatus: stable ? "released" : release.status === 404 ? "no-stable-release" : "unavailable",
  };
}

export async function checkReferencePath(repo, path, fetcher = fetch, date = new Date().toISOString()) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) ||
      !/^[\w./-]+$/.test(path) || path.split("/").some(p => p === ".." || !p)) {
    throw new Error("invalid path or GitHub repository");
  }
  // Commit history scoped to the actual document, not all repository changes.
  // An historical commit alone does not prove this file still exists at HEAD.
  const url = "https://api.github.com/repos/" + repo + "/commits?path=" +
    encodeURIComponent(path) + "&per_page=1";
  const result = await get(url, fetcher);
  const commit = Array.isArray(result.body) ? result.body[0] : null;
  const sha = typeof commit?.sha === "string" ? commit.sha : null;
  return {
    repo, path, checkedAt: date,
    sha,
    committedAt: commit?.commit?.committer?.date ?? null,
    status: sha ? "verified" : "unverified",
  };
}

async function run() {
  const args = process.argv.slice(2);
  const offline = args.includes("--list");
  const scopedPaths = args.includes("--paths");
  const matches = args.flatMap((arg, index) => arg === "--match" ? [args[index + 1] ?? ""] : []);
  if (scopedPaths && !matches.length) throw new Error("--paths requires --match to avoid unnecessary API calls");
  const sources = collectSources(readFileSync(qualityURL, "utf8"));
  const { repositories, pages } = selectSources(sources, matches);
  if (!repositories.length && !pages.length) throw new Error("no matching upstream source; check the canonical UI quality document");
  const today = new Date().toISOString();
  console.log("Upstream UI sources | checked: " + today + (offline ? " | local link inventory only (not live verified)" : " | historical docs + live GitHub queries"));
  for (const page of pages) {
    const kind = visualSites.has(new URL(page).hostname) ? "BROWSER-RECHECK" : "DOC-RECHECK";
    console.log(kind + " " + page + " | page content needs human/agent review; no GitHub version signal");
  }
  if (offline) {
    for (const repo of repositories) {
      console.log("SOURCE https://github.com/" + repo);
      if (scopedPaths) for (const path of sources.referencePaths[repo] ?? [])
        console.log("FILE-REFERENCE " + repo + "/" + path);
    }
    return;
  }
  // Avoid burst traffic and anonymous API rate limits. A failed query is UNKNOWN.
  for (let offset = 0; offset < repositories.length; offset += 3) {
    const group = repositories.slice(offset, offset + 3);
    for (const item of await Promise.all(group.map(repo => checkRepository(repo, fetch, today)))) {
      const delta = compareHistoricalCommit(item.head, sources.historicalHeads[item.repo]);
      console.log(item.status.toUpperCase() + " " + item.url + " HEAD=" + (item.head ?? "UNKNOWN") + " delta-from-recorded=" + delta + " committed=" + (item.committedAt ?? "UNKNOWN") + " latest-nonprerelease-release=" + (item.stable ?? item.stableStatus) + " published=" + (item.releasedAt ?? "-"));
      if (scopedPaths) {
        for (const path of sources.referencePaths[item.repo] ?? []) {
          const doc = await checkReferencePath(item.repo, path, fetch, today);
          console.log((doc.status === "verified" ? "PATH-HISTORY" : "PATH-UNKNOWN") + " " + item.repo + "/" + doc.path +
            " last-path-commit=" + (doc.sha ?? "UNKNOWN") +
            " committed=" + (doc.committedAt ?? "UNKNOWN") +
            " | file existence/content still needs inspection");
        }
      }
    }
  }
  console.log("FRESHNESS ONLY: no page or visual review is certified by this report. Record actual document/demo or browser observations, adoption/rejection, and verification in the existing task handoff. Nothing was installed or modified.");
}
if (process.argv[1] && fileURLToPath(import.meta.url) === fileURLToPath(new URL("file://" + process.argv[1]))) {
  run().catch(error => { console.error("Source review failed: " + error.message); process.exitCode = 1; });
}
