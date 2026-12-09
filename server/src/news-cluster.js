// 事件聚类：同一件事常被多家单位分别发布，直接铺在时间线上会让人读很多重复内容。
// 这里用纯代码做保守合并：字面高度相似且关键数字一致才算同一事件，
// 然后按来源等级优先、评分其次挑出主条，其余折叠为相关报道。

const HAN_OR_WORD = /[^\p{Script=Han}\p{Letter}\p{Number}]+/gu;
const NUMBER_TOKEN = /\d+|[一二三四五六七八九十百千万零两]/g;

export function significantText(title) {
  return String(title || "")
    .toLocaleLowerCase("zh")
    .replace(HAN_OR_WORD, "");
}

// 数字往往是区分同类文档的关键（一期/二期、第2版、1989至2024）。
function numberTokens(text) {
  return (String(text || "").match(NUMBER_TOKEN) || []).sort().join(",");
}

function bigrams(text) {
  const grams = new Set();
  for (let index = 0; index < text.length - 1; index += 1)
    grams.add(text.slice(index, index + 2));
  return grams;
}

function words(title) {
  return new Set(String(title || "").toLocaleLowerCase("en").match(/[a-z0-9]+/g) || []);
}

function jaccard(left, right) {
  let shared = 0;
  for (const value of left) if (right.has(value)) shared += 1;
  const union = left.size + right.size - shared;
  return union > 0 ? shared / union : 0;
}

function similarity(a, b) {
  if (a.text === b.text) return 1;
  if (a.text.length < 10 || b.text.length < 10) return 0;
  // 数字不同说明是同类但不同的对象，不能合并。
  if (a.numbers !== b.numbers) return 0;
  // 英文标题按词比对：同一前缀的不同规则容易被字面相似度误判成同一条。
  if (a.mode === "latin" && b.mode === "latin") return jaccard(a.words, b.words);
  const ratio =
    Math.min(a.text.length, b.text.length) /
    Math.max(a.text.length, b.text.length);
  if (ratio < 0.6) return 0;
  return jaccard(a.grams, b.grams);
}

// 中文按字面片段比对从严；英文按词比对需要更高的重合度。
const SIMILARITY_THRESHOLD = 0.62;
const WORD_THRESHOLD = 0.72;

function isSimilar(a, b) {
  const score = similarity(a, b);
  if (!score) return false;
  if (a.mode === "latin" && b.mode === "latin") return score >= WORD_THRESHOLD;
  return score >= SIMILARITY_THRESHOLD;
}

function stamp(value) {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

// 主条优先级：来源权威度（authority_level 越小越权威）> 评分 > 更早发布。
// 注意这与抓取调度优先级（P0-P4）无关：这里回答「同一件事该引用谁」，
// 调度优先级回答「多久去看一次」。
function authorityRank(event) {
  const authority = Number(event.authority_level ?? event.tier);
  return Number.isFinite(authority) ? authority : 20;
}

function preferAsMain(candidate, current) {
  const tierDiff = authorityRank(candidate) - authorityRank(current);
  if (tierDiff !== 0) return tierDiff < 0;
  const scoreDiff = (Number(candidate.ai_score) || 0) - (Number(current.ai_score) || 0);
  if (scoreDiff !== 0) return scoreDiff > 0;
  const a = stamp(candidate.published_at);
  const b = stamp(current.published_at);
  if (a !== null && b !== null && a !== b) return a < b;
  return false;
}

/**
 * 把相近条目归并成事件簇。
 * @param {Array} events 已经过筛选与去重的公开条目
 * @param {{maxDays?: number}} options 超过该天数的条目不再互相合并
 * @returns {Array} 主条数组，每条带 related 列表
 */
export function clusterEvents(events, { maxDays = 7 } = {}) {
  const window = maxDays * 24 * 60 * 60 * 1000;
  const prepared = events.map((event) => {
    const text = significantText(event.title);
    const latin = (text.match(/[a-z]/g) || []).length;
    return {
      event,
      text,
      numbers: numberTokens(event.title),
      grams: bigrams(text),
      words: words(event.title),
      mode: text.length && latin / text.length > 0.5 ? "latin" : "han",
    };
  });
  // 先按权威度排序，保证每个簇的主条是当时最权威的那条。
  const byAuthority = [...prepared].sort(
    (a, b) => authorityRank(a.event) - authorityRank(b.event),
  );
  const clusters = [];
  for (const item of byAuthority) {
    const at = stamp(item.event.published_at);
    const target = clusters.find((cluster) => {
      const mainAt = stamp(cluster.main.event.published_at);
      if (at !== null && mainAt !== null && Math.abs(at - mainAt) > window)
        return false;
      return isSimilar(item, cluster.main);
    });
    if (target) {
      if (preferAsMain(item.event, target.main.event)) {
        target.related.push({
          id: target.main.event.id,
          title: target.main.event.title,
          source_name: target.main.event.source_name,
          url: target.main.event.url,
        });
        target.main = item;
      } else {
        target.related.push({
          id: item.event.id,
          title: item.event.title,
          source_name: item.event.source_name,
          url: item.event.url,
        });
      }
      continue;
    }
    clusters.push({ main: item, related: [] });
  }
  return clusters.map((cluster) => ({
    ...cluster.main.event,
    related: cluster.related,
    related_count: cluster.related.length,
  }));
}
