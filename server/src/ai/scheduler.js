import { estimatePromptTokens } from "../ai-runtime-policy.js";
import { now } from "../database.js";

function finite(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export function packAiItems(
  items,
  {
    mode = "text",
    targetInputTokens = 8_000,
    softInputTokens = 16_000,
    maxItems = 8,
    maxImages = Infinity,
    systemPromptTokens = 0,
    imageTokenEstimate = 0,
    targetOutputTokens = Infinity,
    outputTokenEstimate = () => 0,
    itemText = (item) => item,
    imageCount = () => 0,
  } = {},
) {
  const target = Math.max(1, finite(targetInputTokens, 8_000));
  const soft = Math.max(target, finite(softInputTokens, target));
  const itemLimit = Math.max(1, Math.round(finite(maxItems, 8)));
  const imageLimit = Number.isFinite(Number(maxImages))
    ? Math.max(0, Math.round(Number(maxImages)))
    : Infinity;
  const baseTokens = Math.max(0, Math.round(finite(systemPromptTokens)));
  const imageCost = Math.max(0, finite(imageTokenEstimate));
  const outputLimit = Number.isFinite(Number(targetOutputTokens))
    ? Math.max(1, Math.round(Number(targetOutputTokens)))
    : Infinity;
  const units = [];
  let current = null;

  const close = () => {
    if (!current?.items.length) return;
    current.oversized = current.estimated_input_tokens > soft || current.estimated_output_tokens > outputLimit;
    units.push(current);
    current = null;
  };

  for (const item of items || []) {
    const images = Math.max(0, Math.round(finite(imageCount(item))));
    const textTokens = estimatePromptTokens(itemText(item));
    const itemTokens = textTokens + images * imageCost;
    const outputTokens = Math.max(0, Math.round(finite(outputTokenEstimate(item))));

    if (!current) {
      current = {
        mode,
        items: [],
        estimated_input_tokens: baseTokens,
        estimated_text_tokens: baseTokens,
        image_count: 0,
        estimated_output_tokens: 0,
        oversized: false,
      };
    }

    const exceedsTarget =
      current.items.length > 0 &&
      current.estimated_input_tokens + itemTokens > target;
    const exceedsOutput =
      current.items.length > 0 &&
      current.estimated_output_tokens + outputTokens > outputLimit;
    const exceedsItems = current.items.length >= itemLimit;
    const exceedsImages =
      current.items.length > 0 && current.image_count + images > imageLimit;

    if (exceedsTarget || exceedsOutput || exceedsItems || exceedsImages) {
      close();
      current = {
        mode,
        items: [],
        estimated_input_tokens: baseTokens,
        estimated_text_tokens: baseTokens,
        image_count: 0,
        estimated_output_tokens: 0,
        oversized: false,
      };
    }

    current.items.push(item);
    current.estimated_text_tokens += textTokens;
    current.estimated_input_tokens += itemTokens;
    current.estimated_output_tokens += outputTokens;
    current.image_count += images;
  }

  close();
  return units;
}

function json(value, fallback = {}) {
  try {
    return JSON.stringify(value ?? fallback);
  } catch {
    return JSON.stringify(fallback);
  }
}

function parsed(value, fallback = {}) {
  try {
    return JSON.parse(value || "");
  } catch {
    return fallback;
  }
}

export function createAiScheduler(core, runtime, { clock = now } = {}) {
  const { get, all, run, atomic } = core;
  const activeRuns = new Map();

  // A process restart is not a task success. Preserve the old run for traceability
  // and mark it interrupted instead of silently pretending it completed.
  const stamp = clock();
  run(
    `UPDATE ai_runs
        SET status='interrupted', finished_at=COALESCE(finished_at,?),
            error=COALESCE(error,'Super Agent process restarted before this AI run finished')
      WHERE status IN ('queued','running')`,
    stamp,
  );
  run(
    `UPDATE ai_run_items
        SET phase=CASE WHEN phase IN ('done','failed') THEN phase ELSE 'interrupted' END,
            finished_at=COALESCE(finished_at,?)
      WHERE run_id IN (SELECT id FROM ai_runs WHERE status='interrupted')
        AND phase NOT IN ('done','failed')`,
    stamp,
  );

  function startRun({ taskType, items = [], metadata = {} } = {}) {
    if (!taskType) throw Error("AI scheduler taskType is required");
    const startedAt = clock();
    const result = run(
      `INSERT INTO ai_runs(
         task_type,provider,model,status,selected_items,input_tokens,output_tokens,
         metadata,created_at,started_at,finished_at,error
       ) VALUES(?,?,?,?,?,?,?,?,?,?,NULL,NULL)`,
      String(taskType),
      runtime?.provider || null,
      runtime?.model || null,
      "running",
      items.length,
      0,
      0,
      json(metadata),
      startedAt,
      startedAt,
    );
    const runId = Number(result.lastInsertRowid);
    const itemIds = new Map();

    atomic(() => {
      items.forEach((item, index) => {
        const resourceType = String(item.resource_type || "resource");
        const resourceId = String(item.resource_id ?? item.id ?? "");
        const row = run(
          `INSERT INTO ai_run_items(
             run_id,resource_type,resource_id,label,phase,mode,queue_position,
             attempts,estimated_input_tokens,image_count,metadata,
             queued_at,started_at,finished_at,error
           ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,NULL,NULL,NULL)`,
          runId,
          resourceType,
          resourceId,
          item.label || item.title || null,
          item.phase || "queued",
          item.mode || null,
          Number(item.queue_position) || index + 1,
          Number(item.attempts) || 0,
          Number(item.estimated_input_tokens) || 0,
          Number(item.image_count) || 0,
          json(item.metadata),
          startedAt,
        );
        itemIds.set(resourceId, Number(row.lastInsertRowid));
      });
    });

    const handle = {
      id: runId,
      taskType: String(taskType),
      updateItem(resourceId, patch = {}) {
        const key = String(resourceId);
        const itemId = itemIds.get(key);
        if (!itemId) return false;
        const prior = get("SELECT metadata FROM ai_run_items WHERE id=?", itemId);
        const nextMetadata = {
          ...parsed(prior?.metadata, {}),
          ...(patch.metadata || {}),
        };
        const phase = patch.phase || null;
        const start =
          patch.started_at ||
          (phase && !["queued", "done", "failed"].includes(phase) ? clock() : null);
        const finish =
          patch.finished_at ||
          (["done", "failed", "interrupted"].includes(phase) ? clock() : null);
        run(
          `UPDATE ai_run_items
              SET phase=COALESCE(?,phase),
                  mode=COALESCE(?,mode),
                  attempts=COALESCE(?,attempts),
                  estimated_input_tokens=COALESCE(?,estimated_input_tokens),
                  image_count=COALESCE(?,image_count),
                  metadata=?,
                  started_at=COALESCE(started_at,?),
                  finished_at=COALESCE(?,finished_at),
                  error=?
            WHERE id=?`,
          phase,
          patch.mode ?? null,
          patch.attempts ?? null,
          patch.estimated_input_tokens ?? null,
          patch.image_count ?? null,
          json(nextMetadata),
          start,
          finish,
          patch.error === undefined ? null : patch.error,
          itemId,
        );
        return true;
      },
      finish({ inputTokens = 0, outputTokens = 0, metadata: extra = {} } = {}) {
        const finishedAt = clock();
        const prior = get("SELECT metadata FROM ai_runs WHERE id=?", runId);
        run(
          `UPDATE ai_runs
              SET status='completed',finished_at=?,input_tokens=?,output_tokens=?,
                  metadata=?,error=NULL
            WHERE id=?`,
          finishedAt,
          Math.max(0, Number(inputTokens) || 0),
          Math.max(0, Number(outputTokens) || 0),
          json({ ...parsed(prior?.metadata, {}), ...extra }),
          runId,
        );
        activeRuns.delete(runId);
      },
      fail(error, { metadata: extra = {} } = {}) {
        const finishedAt = clock();
        const message = String(error?.message || error || "AI run failed").slice(0, 500);
        const prior = get("SELECT metadata FROM ai_runs WHERE id=?", runId);
        run(
          `UPDATE ai_runs
              SET status='failed',finished_at=?,metadata=?,error=?
            WHERE id=?`,
          finishedAt,
          json({ ...parsed(prior?.metadata, {}), ...extra }),
          message,
          runId,
        );
        activeRuns.delete(runId);
      },
    };

    activeRuns.set(runId, handle);
    return handle;
  }

  function status({ recentLimit = 8 } = {}) {
    const active = all(
      `SELECT * FROM ai_runs
        WHERE status IN ('queued','running')
        ORDER BY id DESC`,
    ).map((runRow) => ({
      ...runRow,
      metadata: parsed(runRow.metadata, {}),
      items: all(
        `SELECT resource_type,resource_id,label,phase,mode,queue_position,attempts,
                estimated_input_tokens,image_count,metadata,queued_at,started_at,
                finished_at,error
           FROM ai_run_items
          WHERE run_id=?
          ORDER BY queue_position,id`,
        runRow.id,
      ).map((item) => ({ ...item, metadata: parsed(item.metadata, {}) })),
    }));
    const recent = all(
      `SELECT id,task_type,provider,model,status,selected_items,input_tokens,output_tokens,
              metadata,created_at,started_at,finished_at,error
         FROM ai_runs
        WHERE status NOT IN ('queued','running')
        ORDER BY id DESC LIMIT ?`,
      Math.max(1, Math.min(30, Number(recentLimit) || 8)),
    ).map((row) => ({ ...row, metadata: parsed(row.metadata, {}) }));
    return {
      provider: runtime?.provider || null,
      model: runtime?.model || null,
      capabilities: runtime?.capabilities || {},
      policy: runtime?.policy || null,
      active_runs: active,
      recent_runs: recent,
    };
  }

  function trace(resourceType, resourceId, { limit = 30 } = {}) {
    return all(
      `SELECT r.id run_id,r.task_type,r.provider,r.model,r.status run_status,
              r.created_at run_created_at,r.started_at run_started_at,
              r.finished_at run_finished_at,r.error run_error,
              i.phase,i.mode,i.queue_position,i.attempts,i.estimated_input_tokens,
              i.image_count,i.metadata,i.queued_at,i.started_at,i.finished_at,i.error
         FROM ai_run_items i
         JOIN ai_runs r ON r.id=i.run_id
        WHERE i.resource_type=? AND i.resource_id=?
        ORDER BY r.id DESC LIMIT ?`,
      String(resourceType),
      String(resourceId),
      Math.max(1, Math.min(100, Number(limit) || 30)),
    ).map((row) => ({ ...row, metadata: parsed(row.metadata, {}) }));
  }

  return Object.freeze({
    runtime,
    startRun,
    status,
    trace,
  });
}
