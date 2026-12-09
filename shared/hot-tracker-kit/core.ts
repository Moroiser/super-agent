import { createHash } from "node:crypto";

export type DatePrecision = "day" | "month" | "year" | "published_fallback";

export type SourceFace = {
  sourceId: string | null;
  name: string;
  tier?: "official" | "T1" | "T1_5" | "T2";
  iconUrl?: string | null;
  iconSrcSet?: string;
  href: string;
  internal?: boolean;
  title?: string;
  date?: string | null;
};

export interface HighlightChip<G extends string = string> {
  kind: string;
  date: string;
  publication?: boolean;
  title: string;
  group: G;
}

/** Structured fact already extracted by AIHOT's native `understand` pipeline (`analyses.output.fact`). */
export interface NativeArticleFact {
  title?: string | null;
  subject?: string | null;
  action?: string | null;
  object?: string | null;
  occurredAt?: string | null;
}

const TIER_ORDER: Record<NonNullable<SourceFace["tier"]>, number> = {
  official: 0,
  T1: 1,
  T1_5: 2,
  T2: 3,
};

export function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return null;
  }
}

export function normalizeFaceKey(name: string): string {
  return name
    .split("·")[0]!
    .replace(/转引.*$/u, "")
    .trim()
    .toLowerCase();
}

export function inferDatePrecision(date: string, publication?: boolean): DatePrecision {
  if (publication) return "published_fallback";
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return "day";
  if (/^\d{4}-\d{2}$/.test(date)) return "month";
  if (/^\d{4}$/.test(date)) return "year";
  return "published_fallback";
}

/** Parse AIHOT native `analyses.output->'fact'` JSON cleanly without throwing. */
export function parseNativeFact(raw: unknown): NativeArticleFact | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const title = str(o.title);
  const subject = str(o.subject);
  const action = str(o.action);
  const object = str(o.object);
  const occurredAt = str(o.occurredAt);
  if (!title && !action && !object) return null;
  return { title, subject, action, object, occurredAt };
}

/** Normalize an ISO or partial date string (YYYY / YYYY-MM / YYYY-MM-DD) with honest precision. */
export function normalizeFactDate(raw?: string | null): { date: string; precision: DatePrecision } | null {
  if (!raw) return null;
  const s = raw.trim();
  const ymd = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  if (ymd) return { date: ymd[1]!, precision: "day" };
  const ym = /^(\d{4}-\d{2})$/.exec(s);
  if (ym) return { date: ym[1]!, precision: "month" };
  const y = /^(\d{4})$/.exec(s);
  if (y) return { date: y[1]!, precision: "year" };
  return null;
}

const PLANNED_OR_HYPOTHETICAL_RX = /(?:计划于|预计于|拟于|将于|力争|目标(?:是|于|在)?20\d{2}|推迟至|延后至|有望于|规划(?:在|建设)|筹备|前准备|准备情况|将超出|错过.*目标|expected to|planned for|scheduled for|targeted for|aims to|by 20[234]\d|delayed to|postponed to)/i;

/** Guardrail: returns true when text describes a future target/plan/delay rather than a completed milestone. */
export function isPlannedOrHypotheticalText(text: string): boolean {
  return PLANNED_OR_HYPOTHETICAL_RX.test(text);
}

/**
 * Build a compact, token-efficient LLM context by prioritizing AIHOT's already-paid
 * `analyses.output.fact` and `publications.summary`, falling back to a short body excerpt only when needed.
 */
export function compactFactContext(
  title: string,
  fact: NativeArticleFact | null,
  summary: string | null,
  bodyExcerpt: string | null,
): string {
  const parts: string[] = [];
  if (fact) {
    const line = [
      fact.subject ? `主体:${fact.subject}` : "",
      fact.action ? `动作:${fact.action}` : "",
      fact.object ? `对象:${fact.object}` : "",
      fact.occurredAt ? `发生时间:${fact.occurredAt}` : "",
    ].filter(Boolean).join(" | ");
    if (line) parts.push(`结构化事实：${line}`);
  }
  const cleanSummary = (summary ?? "").replace(/\s+/g, " ").trim();
  if (cleanSummary) {
    parts.push(`摘要：${cleanSummary.slice(0, 320)}`);
  } else {
    const cleanBody = (bodyExcerpt ?? "").replace(/\s+/g, " ").trim();
    if (cleanBody) parts.push(`摘录：${cleanBody.slice(0, 420)}`);
  }
  return parts.length ? parts.join("\n") : title.trim();
}

/**
 * Upstream-aligned ranking and deduplication for source faces (mirrors packages/backend/src/publication/hot.ts):
 * official/regulator > T1 > T1_5 > T2 > others, icons preferred, deduplicated by BOTH matched sourceId
 * and normalized public source name so the same outlet never stacks multiple duplicate avatars.
 */
export function rankAndDedupeFaces(faces: SourceFace[]): SourceFace[] {
  const sorted = [...faces].sort((a, b) => {
    const ta = a.tier ? TIER_ORDER[a.tier] : 4;
    const tb = b.tier ? TIER_ORDER[b.tier] : 4;
    if (ta !== tb) return ta - tb;
    const ia = a.iconUrl ? 1 : 0;
    const ib = b.iconUrl ? 1 : 0;
    if (ib !== ia) return ib - ia;
    const intA = a.internal ? 1 : 0;
    const intB = b.internal ? 1 : 0;
    if (intB !== intA) return intB - intA;
    return (b.date ?? "").localeCompare(a.date ?? "") || a.name.localeCompare(b.name, "zh-CN");
  });

  const result: SourceFace[] = [];
  const seenNames = new Set<string>();
  const seenSourceIds = new Set<string>();
  for (const face of sorted) {
    const key = normalizeFaceKey(face.name);
    if (!key) continue;
    if (seenNames.has(key)) continue;
    if (face.sourceId && seenSourceIds.has(face.sourceId)) continue;
    seenNames.add(key);
    if (face.sourceId) seenSourceIds.add(face.sourceId);
    result.push(face);
  }
  return result;
}

/** 12-hex content fingerprint for zero-token duplicate article skipping in module scanners. */
export function articleContentFingerprint(title: string, excerpt: string): string {
  return createHash("sha256")
    .update(title.trim() + "\n" + excerpt.replace(/\s+/g, " ").trim().slice(0, 900))
    .digest("hex")
    .slice(0, 12);
}

const TIER_RANK: Record<NonNullable<SourceFace["tier"]>, number> = {
  official: 0,
  T1: 1,
  T1_5: 2,
  T2: 3,
};

/** Deduplicate and rank source faces by authority tier (official > T1 > T1_5 > T2), keeping icon-bearing entries. */
export function rankSourceFaces(faces: readonly SourceFace[]): SourceFace[] {
  const byKey = new Map<string, SourceFace>();
  for (const f of faces) {
    const key = (f.sourceId || f.name).trim().toLowerCase();
    if (!key) continue;
    const prev = byKey.get(key);
    if (!prev || (!prev.iconUrl && f.iconUrl)) {
      byKey.set(key, f);
    }
  }
  return [...byKey.values()].sort((a, b) => {
    const ra = a.tier ? TIER_RANK[a.tier] : 9;
    const rb = b.tier ? TIER_RANK[b.tier] : 9;
    if (ra !== rb) return ra - rb;
    return (b.date ?? "").localeCompare(a.date ?? "");
  });
}
