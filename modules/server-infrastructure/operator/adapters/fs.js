// 文件系统能力：读取、写入、创建、删除、移动、复制、列目录、搜索、apply_patch。
// Operator 不设路径 allowlist：任意绝对路径都可读写。
import { readdir, readFile, stat, mkdir, rm, rename, copyFile, writeFile, unlink, mkdtemp } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { LIMITS } from "../server/config.js";

const clamp = (value, min, max, fallback) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(n)));
};

const TEXT_EXTENSIONS = new Set([
  ".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx", ".json", ".md", ".txt", ".css", ".html",
  ".sql", ".yml", ".yaml", ".toml", ".ini", ".conf", ".sh", ".py", ".xml", ".csv",
  ".service", ".timer", ".socket", ".env", ".example", ".lock",
]);
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "output", ".cache", "__pycache__", ".venv", "venv", ".playwright-cli"]);

async function ensureParentDir(path) {
  await mkdir(dirname(path), { recursive: true });
}

export async function readFileRange({ path, startLine = 1, endLine = null, maxLines = LIMITS.maxReadLines } = {}) {
  const target = resolve(String(path || ""));
  if (!target) throw new Error("path 不能为空");
  const info = await stat(target);
  if (!info.isFile()) throw new Error("目标不是文件");
  if (info.size > LIMITS.maxFileBytes) {
    const ext = extname(target).toLowerCase();
    if (!TEXT_EXTENSIONS.has(ext)) throw new Error(`文件超过 ${LIMITS.maxFileBytes} 字节且不是文本类型，请用 exec 处理`);
  }
  const raw = await readFile(target, "utf8");
  const lines = raw.split(/\r?\n/);
  const from = clamp(startLine, 1, Math.max(1, lines.length), 1);
  const span = clamp(maxLines, 1, LIMITS.maxReadLines, LIMITS.maxReadLines);
  const to = clamp(endLine ?? from + span - 1, from, Math.min(lines.length, from + span - 1), from);
  const slice = lines.slice(from - 1, to);
  return {
    path: target,
    bytes: info.size,
    totalLines: lines.length,
    range: { startLine: from, endLine: to },
    content: slice.join("\n"),
    pagination: { cursor: String(to + 1), hasMore: to < lines.length },
  };
}

export async function writeFileRange({ path, content }) {
  const target = resolve(String(path || ""));
  if (!target) throw new Error("path 不能为空");
  await ensureParentDir(target);
  const text = String(content ?? "");
  await writeFile(target, text, "utf8");
  return { path: target, bytes: Buffer.byteLength(text, "utf8") };
}

export async function createFile({ path, content }) {
  const target = resolve(String(path || ""));
  if (existsSync(target)) throw new Error("文件已存在，如需覆盖请使用 write_file");
  await ensureParentDir(target);
  const text = String(content ?? "");
  await writeFile(target, text, "utf8");
  return { path: target, bytes: Buffer.byteLength(text, "utf8"), created: true };
}

export async function deleteFile({ path }) {
  const target = resolve(String(path || ""));
  if (!existsSync(target)) return { path: target, deleted: false, reason: "路径不存在" };
  const info = await stat(target);
  if (info.isDirectory()) {
    try {
      await rm(target, { recursive: false });
      return { path: target, deleted: true, kind: "directory" };
    } catch {
      throw new Error("目录非空，请使用 exec('rm -rf ...') 显式删除");
    }
  }
  await unlink(target);
  return { path: target, deleted: true, kind: "file" };
}

export async function moveFile({ from, to }) {
  const source = resolve(String(from || ""));
  const target = resolve(String(to || ""));
  if (!source || !target) throw new Error("from 与 to 均不能为空");
  await ensureParentDir(target);
  await rename(source, target);
  return { from: source, to: target, moved: true };
}

export async function copyFileTo({ from, to }) {
  const source = resolve(String(from || ""));
  const target = resolve(String(to || ""));
  if (!source || !target) throw new Error("from 与 to 均不能为空");
  await ensureParentDir(target);
  await copyFile(source, target);
  return { from: source, to: target, copied: true };
}

export async function listDirectory({ path = "/home", depth = LIMITS.defaultDirDepth, limit = LIMITS.maxDirEntries } = {}) {
  const root = resolve(String(path || "/home"));
  const maxDepth = clamp(depth, 0, LIMITS.maxDirDepth, LIMITS.defaultDirDepth);
  const pageSize = clamp(limit, 1, LIMITS.maxDirEntries, LIMITS.maxDirEntries);
  const entries = [];
  async function walk(dir, level) {
    if (level > maxDepth || entries.length > pageSize * 4) return;
    let items;
    try {
      items = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    items.sort((a, b) => (a.isDirectory() === b.isDirectory() ? a.name.localeCompare(b.name) : a.isDirectory() ? -1 : 1));
    for (const item of items) {
      if (SKIP_DIRS.has(item.name)) continue;
      const full = join(dir, item.name);
      const rel = relative(root, full) || ".";
      if (item.isDirectory()) {
        entries.push({ path: rel + "/", type: "directory", depth: level });
        await walk(full, level + 1);
      } else if (item.isFile()) {
        let size = null;
        try {
          size = (await stat(full)).size;
        } catch {
          size = null;
        }
        entries.push({ path: rel, type: "file", bytes: size, ext: extname(item.name) || null, depth: level });
      }
    }
  }
  await walk(root, 1);
  const slice = entries.slice(0, pageSize);
  return {
    root,
    total: entries.length,
    entries: slice,
    pagination: { cursor: String(slice.length), hasMore: slice.length < entries.length, limit: pageSize },
  };
}

async function* walkTextFiles(root, { maxFiles = 4000 } = {}) {
  let seen = 0;
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop();
    let items;
    try {
      items = await readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const item of items) {
      if (SKIP_DIRS.has(item.name)) continue;
      const full = join(dir, item.name);
      if (item.isDirectory()) stack.push(full);
      else if (item.isFile()) {
        if (!TEXT_EXTENSIONS.has(extname(item.name).toLowerCase())) continue;
        if (++seen > maxFiles) return;
        yield full;
      }
    }
  }
}

export async function searchFiles({ query, path = "/home", fileTypes = null, limit = 100, regex = false } = {}) {
  const root = resolve(String(path || "/home"));
  const pageSize = clamp(limit, 1, LIMITS.maxSearchHits, 100);
  const needle = String(query || "").trim();
  if (needle.length < 2) return { root, query: needle, hits: [], reason: "关键词至少 2 个字符" };
  const allowExtensions = Array.isArray(fileTypes) && fileTypes.length
    ? new Set(fileTypes.map((item) => (item.startsWith(".") ? item.toLowerCase() : "." + item.toLowerCase())))
    : null;
  let pattern;
  try {
    pattern = regex ? new RegExp(needle, "i") : new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  } catch (error) {
    return { root, query: needle, hits: [], error: `正则无效：${error.message}` };
  }
  const hits = [];
  let scanned = 0;
  for await (const file of walkTextFiles(root)) {
    if (allowExtensions && !allowExtensions.has(extname(file).toLowerCase())) continue;
    let info;
    try {
      info = await stat(file);
    } catch {
      continue;
    }
    if (info.size > LIMITS.maxFileBytes) continue;
    scanned += 1;
    let content;
    try {
      content = await readFile(file, "utf8");
    } catch {
      continue;
    }
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      if (!pattern.test(lines[i])) continue;
      hits.push({ path: relative(root, file), absolutePath: file, line: i + 1, snippet: lines[i].trim().slice(0, 300) });
      if (hits.length >= pageSize) break;
    }
    if (hits.length >= pageSize) break;
  }
  return { root, query: needle, regex: Boolean(regex), filesScanned: scanned, hits, truncated: hits.length >= pageSize };
}

const execFileAsync = promisify(execFile);
const NUMBERED_HUNK = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

// Use Git's native diff engine for standard hunks. The explicit tool path is
// authoritative; Git operates only on a disposable single-file copy.
async function applyStandardPatch(beforeRaw, patchLines) {
  const start = patchLines.findIndex(line => NUMBERED_HUNK.test(line));
  const body = patchLines.slice(start);
  const prefix = patchLines.slice(0, start);
  if (prefix.some(line => !/^(diff --git |index |--- |\+\+\+ )/.test(line)) || prefix.filter(line => line.startsWith("--- ")).length > 1 || prefix.filter(line => line.startsWith("+++ ")).length > 1) {
    throw new Error("仅支持单文件文本补丁；文件未写入");
  }
  if (body.some(line => !NUMBERED_HUNK.test(line) && !/^[ +\-]/.test(line) && line !== "\\ No newline at end of file" && line !== "")) {
    throw new Error("标准补丁含有无效行；文件未写入");
  }
  const crlf = beforeRaw.includes("\r\n") && !beforeRaw.replace(/\r\n/g, "").includes("\n");
  const patchText = ["--- a/target", "+++ b/target", ...body.map((line, i) => crlf && /^[ +\-]/.test(line) && body[i + 1] !== "\\ No newline at end of file" ? line + "\r" : line)].join("\n") + "\n";
  const dir = await mkdtemp(join(tmpdir(), "operator-git-apply-"));
  try {
    const file = join(dir, "target");
    await writeFile(file, beforeRaw, "utf8");
    await writeFile(join(dir, "change.diff"), patchText, "utf8");
    const env = { ...process.env, LC_ALL: "C", GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null" };
    for (const key of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR", "GIT_CONFIG_COUNT", "GIT_CONFIG_PARAMETERS"]) delete env[key];
    const git = (...args) => execFileAsync("git", ["-c", "core.autocrlf=false", "apply", "--no-index", "--unidiff-zero", "--whitespace=nowarn", ...args, "change.diff"], {cwd: dir, env, timeout: 10000, maxBuffer: 1024 * 1024});
    const { stdout } = await git("--numstat", "-z");
    if (!/^\d+\t\d+\ttarget\0$/.test(stdout)) throw new Error("expected exactly one text file");
    const { stderr } = await git("--verbose");
    const applied = body.filter(line => NUMBERED_HUNK.test(line)).map((line, i) => {
      const m = line.match(NUMBERED_HUNK);
      const actual = stderr.match(new RegExp("Hunk #" + (i + 1) + " succeeded at (\\d+)"));
      return {atLine: actual ? Number(actual[1]) : Number(m[3]), removed: Number(m[2] ?? 1), added: Number(m[4] ?? 1)};
    });
    return {after: await readFile(file, "utf8"), applied};
  } catch {
    throw new Error("Git 标准补丁校验失败：请核对单文件格式、行号及当前上下文；文件未写入");
  } finally {
    await rm(dir, {recursive: true, force: true});
  }
}

function parseHunks(patchLines) {
  const hunks = [];
  let current = null;
  for (const line of patchLines) {
    if (line.startsWith("@@")) {
      const m = line.match(/@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
      current = { newStart: m ? Number(m[2]) : 1, search: [], replace: [] };
      hunks.push(current);
      continue;
    }
    if (!current) continue;
    if (line === "\\ No newline at end of file") continue;
    if (line.startsWith("+")) current.replace.push(line.slice(1));
    else if (line.startsWith("-")) current.search.push(line.slice(1));
    else if (line.startsWith(" ")) {
      current.search.push(line.slice(1));
      current.replace.push(line.slice(1));
    } else {
      current.search.push(line);
      current.replace.push(line);
    }
  }
  const meaningful = hunks.filter((h) => h.search.length || h.replace.length);
  if (meaningful.length) return meaningful;
  // 没有 @@ 时，把整段当作一个 hunk（允许模型只给上下文与 +/- 行）。
  const single = { newStart: 1, search: [], replace: [] };
  let start = 0;
  while (/^(diff --git |index )/.test(patchLines[start] || "")) start++;
  if (patchLines[start]?.startsWith("--- ") && patchLines[start + 1]?.startsWith("+++ ")) start += 2;
  for (const line of patchLines.slice(start)) {
    if (line.startsWith("+")) single.replace.push(line.slice(1));
    else if (line.startsWith("-")) single.search.push(line.slice(1));
    else if (line.startsWith(" ")) {
      single.search.push(line.slice(1));
      single.replace.push(line.slice(1));
    } else {
      single.search.push(line);
      single.replace.push(line);
    }
  }
  return single.search.length || single.replace.length ? [single] : [];
}

function findBlock(arr, block, hint) {
  if (!block.length) return Math.max(0, Math.min(hint || 0, arr.length));
  const searchFrom = Math.max(0, Math.min(hint || 0, Math.max(0, arr.length - block.length)));
  const probe = (from) => {
    for (let i = from; i <= arr.length - block.length; i += 1) {
      let match = true;
      for (let j = 0; j < block.length; j += 1) {
        if (arr[i + j] !== block[j]) {
          match = false;
          break;
        }
      }
      if (match) return i;
    }
    return -1;
  };
  const first = probe(searchFrom);
  if (first >= 0) return first;
  return probe(0);
}

export async function applyPatch({ path, patch }) {
  const target = resolve(String(path || ""));
  if (!target) throw new Error("path 不能为空");
  const raw = String(patch || "");
  if (!raw.trim()) throw new Error("patch 不能为空");
  const beforeRaw = existsSync(target) ? await readFile(target, "utf8") : "";
  const beforeLines = beforeRaw ? beforeRaw.split(/\r?\n/) : [];
  const patchLines = raw.split(/\r?\n/);
  // split() adds an empty sentinel for the patch's terminating newline.
  // Actual empty context/add/remove lines carry a diff prefix.
  if (patchLines.at(-1) === "") patchLines.pop();
  let after, applied;
  if (patchLines.some(line => NUMBERED_HUNK.test(line))) {
    ({after, applied} = await applyStandardPatch(beforeRaw, patchLines));
  } else {
    if (patchLines.some(line => line === "\\ No newline at end of file")) throw new Error("EOF 标记需要标准带行号的 unified diff；文件未写入");
    const hunks = parseHunks(patchLines);
    if (!hunks.length) throw new Error("patch 中没有可应用的 hunk");
    let result = beforeLines.slice();
    applied = [];
    for (const hunk of hunks) {
      const hint = hunk.newStart - 1;
      const idx = findBlock(result, hunk.search, hint);
      if (idx < 0) throw new Error("在文件中找不到 hunk " + (applied.length + 1) + " 的上下文（预期行 " + (hint + 1) + "），请重新读取当前文件后生成补丁；文件未写入");
      result.splice(idx, hunk.search.length, ...hunk.replace);
      applied.push({ atLine: idx + 1, removed: hunk.search.length, added: hunk.replace.length });
    }
    after = result.join(beforeRaw.includes("\r\n") && !beforeRaw.replace(/\r\n/g, "").includes("\n") ? "\r\n" : "\n");
  }
  await ensureParentDir(target);
  await writeFile(target, after, "utf8");
  return {
    path: target,
    hunks: applied.length,
    beforeBytes: Buffer.byteLength(beforeRaw, "utf8"),
    afterBytes: Buffer.byteLength(after, "utf8"),
    applied,
  };
}
