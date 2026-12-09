import { constants as fsConstants, accessSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, isAbsolute, join } from "node:path";
import sharp from "sharp";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const PANEL_WIDTH = 760;
const PANEL_HEIGHT = 540;

function commandAvailable(command, env = process.env) {
  const value = String(command || "").trim();
  if (!value) return false;
  const candidates = isAbsolute(value)
    ? [value]
    : String(env.PATH || "")
        .split(delimiter)
        .filter(Boolean)
        .map((dir) => join(dir, value));
  for (const candidate of candidates) {
    try {
      accessSync(candidate, fsConstants.X_OK);
      return true;
    } catch {}
  }
  return false;
}

function jsonObject(text) {
  const source = String(text || "").trim().replace(/^\`\`\`(?:json)?\s*/i, "").replace(/\s*\`\`\`$/, "");
  try {
    return JSON.parse(source);
  } catch {}
  const start = source.indexOf("{");
  const end = source.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(source.slice(start, end + 1));
    } catch {}
  }
  throw Error("MiniMax 图片理解未返回可解析 JSON");
}

function toolText(result) {
  return (result?.content || [])
    .filter((item) => item?.type === "text" && item.text)
    .map((item) => item.text)
    .join("\n")
    .trim();
}

async function downloadImage(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(15_000),
    headers: { "User-Agent": "Mozilla/5.0 Super Agent-News/2.0" },
  });
  if (!response.ok) throw Error(`候选图片下载失败 HTTP ${response.status}`);
  const type = String(response.headers.get("content-type") || "");
  if (type && !type.startsWith("image/")) throw Error("候选地址不是图片");
  const length = Number(response.headers.get("content-length") || 0);
  if (length > MAX_IMAGE_BYTES) throw Error("候选图片过大");
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > MAX_IMAGE_BYTES) throw Error("候选图片过大");
  return buffer;
}

async function contactSheet(urls) {
  const dir = await mkdtemp(join(tmpdir(), "super-agent-vision-"));
  const output = join(dir, "candidates.jpg");
  const panels = [];
  const validIndexes = [];
  const failures = [];
  try {
    for (let index = 0; index < urls.length; index += 1) {
      try {
        const source = await downloadImage(urls[index]);
        const image = await sharp(source)
          .rotate()
          .resize({
            width: PANEL_WIDTH - 40,
            height: PANEL_HEIGHT - 70,
            fit: "inside",
            withoutEnlargement: true,
          })
          .flatten({ background: "#ffffff" })
          .jpeg({ quality: 82 })
          .toBuffer();
        const meta = await sharp(image).metadata();
        const slot = validIndexes.length;
        const left = Math.max(20, Math.floor((PANEL_WIDTH - Number(meta.width || 0)) / 2));
        const top = 55 + Math.max(0, Math.floor((PANEL_HEIGHT - 70 - Number(meta.height || 0)) / 2));
        panels.push({ input: image, left, top: slot * PANEL_HEIGHT + top });
        const label = Buffer.from(
          '<svg width="' + PANEL_WIDTH + '" height="50"><rect width="100%" height="50" fill="white"/><text x="20" y="34" font-family="Arial,sans-serif" font-size="28" font-weight="700" fill="black">Candidate ' + index + '</text></svg>',
        );
        panels.push({ input: label, left: 0, top: slot * PANEL_HEIGHT });
        validIndexes.push(index);
      } catch (error) {
        failures.push({ index, error: String(error?.message || error).slice(0, 180) });
      }
    }
    if (!validIndexes.length)
      throw Error(failures[0]?.error || "候选图片均不可读取");
    await sharp({
      create: {
        width: PANEL_WIDTH,
        height: PANEL_HEIGHT * validIndexes.length,
        channels: 3,
        background: "#ffffff",
      },
    })
      .composite(panels)
      .jpeg({ quality: 84 })
      .toFile(output);
    return {
      path: output,
      validIndexes,
      failures,
      cleanup: () => rm(dir, { recursive: true, force: true }),
    };
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
}

export function createMiniMaxVision({
  apiKey = "",
  apiHost = "https://api.minimax.io",
  command = "/usr/local/bin/minimax-coding-plan-mcp",
  args = [],
  uvCacheDir = "",
  uvToolDir = "",
  uvToolBinDir = "",
  idleTimeoutMs = 30_000,
} = {}) {
  const commandReady = commandAvailable(command);
  let clientPromise = null;
  let idleTimer = null;
  let blockedUntil = 0;
  let lastError = apiKey && !commandReady
    ? "MiniMax 图片理解不可用：" + command + " 不存在或不可执行"
    : null;

  async function client() {
    if (!apiKey) throw Error("未配置 MiniMax Token Plan / Credits Key");
    if (!commandReady) throw Error(lastError || "MiniMax 图片理解运行命令不可用");
    if (Date.now() < blockedUntil)
      throw Error(lastError || "MiniMax 图片理解处于退避窗口");
    if (!clientPromise) {
      clientPromise = (async () => {
        const transport = new StdioClientTransport({
          command,
          args,
          env: {
            ...process.env,
            MINIMAX_API_KEY: apiKey,
            MINIMAX_API_HOST: apiHost,
            ...(uvCacheDir ? { UV_CACHE_DIR: uvCacheDir } : {}),
            ...(uvToolDir ? { UV_TOOL_DIR: uvToolDir } : {}),
            ...(uvToolBinDir ? { UV_TOOL_BIN_DIR: uvToolBinDir } : {}),
          },
          stderr: "inherit",
        });
        const instance = new Client(
          { name: "super-agent-news-vision", version: "1.0.0" },
          { capabilities: {} },
        );
        await instance.connect(transport);
        return instance;
      })().catch((error) => {
        clientPromise = null;
        throw error;
      });
    }
    return clientPromise;
  }

  function scheduleIdleClose() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      void close();
    }, idleTimeoutMs);
    idleTimer.unref?.();
  }

  async function analyze({ title, summary, source, candidates }) {
    const urls = [...new Set((candidates || []).filter(Boolean))].slice(0, 3);
    if (!urls.length) return null;
    let sheet = null;
    try {
      const imageUrl =
        urls.length === 1
          ? urls[0]
          : ((sheet = await contactSheet(urls)), sheet.path);
      const visibleIndexes = sheet?.validIndexes || urls.map((_, index) => index);
      const prompt =
        `你在为核资讯网站选择文章封面。请结合文章内容判断候选图片，不要根据文件名猜测。\n` +
        `文章标题：${String(title || "").slice(0, 280)}\n` +
        `文章摘要：${String(summary || "").slice(0, 1000)}\n` +
        `来源：${String(source || "").slice(0, 160)}\n` +
        `图片数量：${urls.length}；当前可见候选编号：${visibleIndexes.join(", ")}。若为拼图，Candidate 标签就是原始候选编号。\n` +
        `返回且只返回 JSON 对象：{"selected_index":0或null,"usable":true或false,"type":"article_photo|person|equipment|scientific_chart|diagram|poster|document|logo|banner|icon|qr_code|advertisement|unrelated|unknown","relevance":0到100整数,"boilerplate_probability":0到100整数,"reason":"不超过30字","ocr_excerpt":"若图片主要是海报/文档则摘录关键文字，否则空字符串"}。\n` +
        `网站 Logo、栏目 Banner、页脚、社交图标、二维码、广告、默认站点图和与正文无关图片不得作为封面；科研装置、图表、会议现场、人物、文章海报在与文章高度相关时可作为封面。`;

      const instance = await client();
      const result = await instance.callTool({
        name: "understand_image",
        arguments: { prompt, image_source: imageUrl },
      });
      const parsed = jsonObject(toolText(result));
      blockedUntil = 0;
      lastError = null;
      return parsed;
    } catch (error) {
      lastError = String(error?.message || error).slice(0, 240);
      const authLike = /401|403|unauthor|forbidden|subscription|token plan|invalid.*key/i.test(lastError);
      blockedUntil = Date.now() + (authLike ? 6 * 60 * 60 * 1000 : 15 * 60 * 1000);
      throw error;
    } finally {
      if (sheet) await sheet.cleanup();
      scheduleIdleClose();
    }
  }

  async function close() {
    clearTimeout(idleTimer);
    idleTimer = null;
    if (!clientPromise) return;
    try {
      const instance = await clientPromise;
      await instance.close();
    } catch {}
    clientPromise = null;
  }

  return {
    enabled: Boolean(apiKey && commandReady),
    analyze,
    close,
    status: () => ({
      enabled: Boolean(apiKey && commandReady),
      configured: Boolean(apiKey),
      command,
      command_available: commandReady,
      blocked_until: blockedUntil ? new Date(blockedUntil).toISOString() : null,
      last_error: lastError,
    }),
  };
}
