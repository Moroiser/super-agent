// Product-level operations metrics only. Host/server observability belongs to an
// optional owner-private operations extension, not to Super Agent Core.

const USAGE_WINDOW_DAYS = 7;

export function recordOperationsMetric(c, news) {
  const bucketMs = 5 * 60 * 1000;
  const recordedAt = new Date(Math.floor(Date.now() / bucketMs) * bucketMs).toISOString();
  let items24h = 0;
  let warningCount = 0;
  let degradedSources = 0;
  let aiPending = 0;
  let aiFailed = 0;
  let imagePending = 0;
  let discoveryCandidates = 0;
  if (news) {
    const sources = news.sourceHealth();
    const ai = news.aiStatus();
    const discovery = news.sourceDiscoveryStatus();
    items24h = Number(c.get(
      `SELECT SUM(CASE WHEN datetime(indexed_at)>=datetime('now','-1 day') THEN 1 ELSE 0 END) value FROM news_items`,
    )?.value) || 0;
    warningCount = news.sourceWarnings(sources).length;
    degradedSources = sources.filter((row) => row.verification_status === "degraded").length;
    aiPending = Number(ai.pending) || 0;
    aiFailed = Number(ai.failed) || 0;
    imagePending = Number(ai.quality?.image_pending) || 0;
    discoveryCandidates = Number(discovery.counts?.candidate) || 0;
  }
  c.run(
    `INSERT INTO operations_metrics(
       recorded_at,load_5m_per_cpu,memory_used_percent,disk_used_percent,disk_used_bytes,disk_available_bytes,
       items_24h,crawler_warning_count,degraded_sources,ai_pending,ai_failed,image_pending,discovery_candidates)
     VALUES(?,NULL,NULL,NULL,NULL,NULL,?,?,?,?,?,?,?)
     ON CONFLICT(recorded_at) DO UPDATE SET
       load_5m_per_cpu=NULL,memory_used_percent=NULL,disk_used_percent=NULL,disk_used_bytes=NULL,disk_available_bytes=NULL,
       items_24h=excluded.items_24h,crawler_warning_count=excluded.crawler_warning_count,
       degraded_sources=excluded.degraded_sources,ai_pending=excluded.ai_pending,ai_failed=excluded.ai_failed,
       image_pending=excluded.image_pending,discovery_candidates=excluded.discovery_candidates`,
    recordedAt, items24h, warningCount, degradedSources, aiPending, aiFailed, imagePending, discoveryCandidates,
  );
  c.run(`DELETE FROM operations_metrics WHERE datetime(recorded_at) < datetime('now','-8 days')`);
  return {
    recorded_at: recordedAt, items_24h: items24h, crawler_warning_count: warningCount,
    degraded_sources: degradedSources, ai_pending: aiPending, ai_failed: aiFailed,
    image_pending: imagePending, discovery_candidates: discoveryCandidates,
  };
}

export function nuclearOperationsHistory(c, { hours = 168 } = {}) {
  const windowHours = Math.max(1, Math.min(Number(hours) || 168, 192));
  return c.all(
    `SELECT recorded_at,items_24h,crawler_warning_count,degraded_sources,
            ai_pending,ai_failed,image_pending,discovery_candidates
       FROM operations_metrics
       WHERE datetime(recorded_at) >= datetime('now', ?)
       ORDER BY recorded_at`,
    `-${windowHours} hours`,
  );
}


function countByStatus(rows) {
  const counts = { active: 0, verified: 0, degraded: 0, candidate: 0, disabled: 0 };
  for (const row of rows || []) {
    const key = String(row.verification_status || "");
    if (Object.hasOwn(counts, key)) counts[key] += 1;
  }
  return counts;
}

export function candidateQueueStats(rows = [], now = Date.now()) {
  const stats = { total: 0, actionable: 0, cooldown: 0, needs_adapter: 0, inactive: 0 };
  for (const row of rows || []) {
    stats.total += 1;
    if (row?.enabled === false || row?.enabled === 0) {
      stats.inactive += 1;
      continue;
    }
    if (!row?.operational) {
      stats.needs_adapter += 1;
      continue;
    }
    const retryAt = Date.parse(row.verification_retry_after || "");
    if (Number.isFinite(retryAt) && retryAt > now) stats.cooldown += 1;
    else stats.actionable += 1;
  }
  return stats;
}


function parsedList(value) {
  try {
    const parsed = JSON.parse(value || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function resourcePipelineItem(row, activeItems = new Map()) {
  const activeItem = activeItems.get(Number(row.id)) || null;
  const scopeRejected = String(row.ai_error || "").startsWith("范围外（scope:");
  const imageCandidates = parsedList(row.image_candidates);
  let stage = "ready";
  let stageLabel = "可用";
  let state = "ok";

  if (activeItem) {
    stage = "ai";
    stageLabel = "AI 加工中";
    state = "running";
  } else if (scopeRejected) {
    stage = "filtered";
    stageLabel = "范围外已停止";
    state = "neutral";
  } else if (!row.ai_processed_at && !["api", "rss_atom"].includes(row.acquisition_type) && !row.detail_checked_at) {
    stage = "detail";
    stageLabel = "等待详情核验";
    state = "pending";
  } else if (!row.ai_processed_at) {
    stage = "ai";
    stageLabel = row.ai_error ? "AI 加工异常" : "等待 AI 加工";
    state = row.ai_error ? "warning" : "pending";
  } else if (Number(row.needs_review)) {
    stage = "review";
    stageLabel = "等待人工复核";
    state = "warning";
  } else if (imageCandidates.length && !row.ai_image_checked_at) {
    stage = "image";
    stageLabel = "等待图片复核";
    state = "pending";
  } else if (row.ai_image_error) {
    stageLabel = "可用 · 图片异常";
    state = "warning";
  } else if (row.detail_error) {
    stageLabel = "可用 · 详情异常";
    state = "warning";
  }

  return {
    id: row.id,
    title: row.title,
    url: row.url,
    source_name: row.source_name,
    acquisition_type: row.acquisition_type,
    ingestion_mode: row.ingestion_mode || "live",
    discovered_via: row.discovered_via || null,
    image_url: row.image_url || null,
    first_seen_at: row.first_seen_at || row.discovered_at || null,
    indexed_at: row.indexed_at || null,
    stage,
    stage_label: stageLabel,
    state,
    detail: {
      status: row.detail_checked_at
        ? row.detail_error ? "warning" : "done"
        : ["api", "rss_atom"].includes(row.acquisition_type)
          ? "none"
          : "pending",
      checked_at: row.detail_checked_at || null,
      error: row.detail_error || null,
    },
    ai: {
      status: activeItem
        ? "running"
        : row.ai_processed_at
          ? "done"
          : row.ai_error
            ? "warning"
            : "pending",
      processed_at: row.ai_processed_at || null,
      attempts: Number(row.ai_attempts) || 0,
      error: row.ai_error || null,
      runtime_phase: activeItem?.phase || null,
      planned_mode: activeItem?.planned_mode || null,
      current_mode: activeItem?.current_mode || null,
      queue_position: activeItem?.queue_position || null,
      request_started_at: activeItem?.request_started_at || null,
      runtime_updated_at: activeItem?.updated_at || null,
      runtime_error: activeItem?.last_error || null,
      estimated_input_tokens: activeItem?.estimated_input_tokens || null,
      image_count: activeItem?.image_count || 0,
      work_unit_items: activeItem?.work_unit_items || null,
      work_unit_estimated_tokens: activeItem?.work_unit_estimated_tokens || null,
      work_unit_images: activeItem?.work_unit_images || null,
    },
    image: {
      status: !imageCandidates.length
        ? "none"
        : row.ai_image_checked_at
          ? row.ai_image_error
            ? "warning"
            : "done"
          : "pending",
      checked_at: row.ai_image_checked_at || null,
      error: row.ai_image_error || null,
    },
    classification_confidence:
      row.classification_confidence == null ? null : Number(row.classification_confidence),
  };
}

export function nuclearOperationsSnapshot(c, news) {
  const ai = news.aiStatus();
  const discovery = news.sourceDiscoveryStatus();
  const sources = news.sourceHealth();
  const warnings = news.sourceWarnings(sources);
  const freshness = news.freshnessStats();
  const flywheelRuntime = news.flywheelStatus?.() || null;
  const itemCounts = c.get(
    `SELECT COUNT(*) total,
            SUM(CASE WHEN COALESCE(ingestion_mode,'live')='live' THEN 1 ELSE 0 END) live,
            SUM(CASE WHEN COALESCE(ingestion_mode,'live')='backfill' THEN 1 ELSE 0 END) backfill,
            SUM(CASE WHEN needs_review=1 THEN 1 ELSE 0 END) needs_review,
            SUM(CASE WHEN datetime(indexed_at)>=datetime('now','-1 day') THEN 1 ELSE 0 END) indexed_24h,
            MAX(indexed_at) latest_indexed_at
       FROM news_items`,
  );
  // 资源飞轮只看正式运行来源/人工资源。候选来源抓到的验证样本属于信源飞轮。
  const resourceItemCounts = c.get(
    `SELECT COUNT(*) total,
            SUM(CASE WHEN datetime(i.indexed_at)>=datetime('now','-1 day') THEN 1 ELSE 0 END) indexed_24h
       FROM news_items i JOIN news_sources s ON s.id=i.source_id
      WHERE s.verification_status IN ('verified','active','degraded')
         OR COALESCE(i.ingestion_mode,'live')='manual'`,
  );
  const sourceCounts = countByStatus(sources);
  const activeItems = new Map(
    (ai.worker?.active_run?.items || [])
      .map((item) => [Number(item.id), item])
      .filter(([id]) => Number.isFinite(id)),
  );
  const pipelineSelect = `SELECT i.id,i.title,i.url,i.image_url,i.discovered_at,i.first_seen_at,i.indexed_at,
            i.detail_checked_at,i.detail_error,i.ai_processed_at,i.ai_attempts,i.ai_error,
            i.image_candidates,i.ai_image_checked_at,i.ai_image_error,i.needs_review,
            i.classification_confidence,i.ingestion_mode,i.discovered_via,
            s.name source_name,s.acquisition_type
       FROM news_items i JOIN news_sources s ON s.id=i.source_id`;
  const recentPipelineRows = c.all(
    `${pipelineSelect}
      WHERE s.verification_status IN ('verified','active','degraded')
         OR COALESCE(i.ingestion_mode,'live')='manual'
      ORDER BY COALESCE(i.first_seen_at,i.discovered_at) DESC,i.id DESC LIMIT 18`,
  );
  const activePipelineRows = activeItems.size
    ? c.all(
        `${pipelineSelect} WHERE i.id IN (${[...activeItems.keys()].map(() => "?").join(",")})`,
        ...activeItems.keys(),
      )
    : [];
  const pipelineRows = [
    ...new Map([...activePipelineRows, ...recentPipelineRows].map((row) => [row.id, row])).values(),
  ].slice(0, 24);
  const sourceHintQueue = news.sourceHintQueue(10);
  const warningSourceIds = new Set(
    warnings.map((warning) => Number(warning.source_id)).filter(Number.isFinite),
  );
  const runningSources = sources
    .filter((source) => ["active", "degraded"].includes(source.verification_status))
    .sort((a, b) => {
      const warningDiff = Number(warningSourceIds.has(Number(b.id))) - Number(warningSourceIds.has(Number(a.id)));
      if (warningDiff) return warningDiff;
      const degradedDiff = Number(b.verification_status === "degraded") - Number(a.verification_status === "degraded");
      if (degradedDiff) return degradedDiff;
      const healthDiff = Number(a.health_score ?? 100) - Number(b.health_score ?? 100);
      if (healthDiff) return healthDiff;
      const itemDiff = Number(b.items_24h || 0) - Number(a.items_24h || 0);
      if (itemDiff) return itemDiff;
      return String(a.name || "").localeCompare(String(b.name || ""));
    })
    .map((source) => ({
      id: source.id,
      name: source.name,
      organization_name: source.organization_name || null,
      authority_level: source.authority_level,
      priority: source.priority,
      acquisition_type: source.acquisition_type,
      verification_status: source.verification_status,
      health_score: Number(source.health_score) || 0,
      items_24h: Number(source.items_24h) || 0,
      items_total: Number(source.items_total) || 0,
      last_success_at: source.last_success_at || null,
      next_poll_at: source.next_poll_at || null,
      last_error: source.last_error || null,
      warning: warningSourceIds.has(Number(source.id)),
    }));
  const candidateSources = (discovery.candidates || []).map((candidate) => ({
    id: candidate.id,
    name: candidate.name,
    homepage_url: candidate.homepage_url || null,
    poll_url: candidate.poll_url || null,
    authority_level: candidate.authority_level,
    priority: candidate.priority,
    acquisition_type: candidate.acquisition_type,
    verification_status: candidate.verification_status,
    provider_id: candidate.provider_id || null,
    provider_label: candidate.provider_label || null,
    discovered_from: candidate.discovered_from || null,
    blocked_reason: candidate.blocked_reason || null,
    enabled: candidate.enabled == null ? true : Boolean(candidate.enabled),
    verification_attempts: Number(candidate.verification_attempts) || 0,
    verification_retry_after: candidate.verification_retry_after || null,
    operational: Boolean(candidate.operational),
    item_count: Number(candidate.item_count) || 0,
    scope_hits: Number(candidate.scope_hits) || 0,
    usable_items: Number(candidate.usable_items) || 0,
    created_at: candidate.created_at || null,
  }));
  const candidateQueue = candidateQueueStats(candidateSources);
  for (const candidate of candidateSources) {
    const retryAt = Date.parse(candidate.verification_retry_after || "");
    candidate.actionable = Boolean(
      candidate.enabled && candidate.operational && (!Number.isFinite(retryAt) || retryAt <= Date.now()),
    );
  }
  candidateSources.sort((a, b) =>
    Number(b.actionable) - Number(a.actionable) ||
    Number(a.verification_attempts) - Number(b.verification_attempts) ||
    String(a.created_at || "").localeCompare(String(b.created_at || "")),
  );
  // 使用飞轮按领域归属统计。搜索页面本身的 surface 是 search，
  // 领域信息保存在 metadata.vertical_id，不能因为 UI surface 不同而漏掉vertical search。
  const usage = c.get(
    `SELECT COUNT(*) events_7d,
            COUNT(DISTINCT user_id) active_users_7d,
            SUM(CASE WHEN action='news.open_source' THEN 1 ELSE 0 END) news_opens_7d,
            SUM(CASE WHEN action='search.submit' THEN 1 ELSE 0 END) searches_7d,
            SUM(CASE WHEN action='search.no_result' THEN 1 ELSE 0 END) no_result_7d
       FROM interaction_events
      WHERE datetime(created_at)>=datetime('now',?)
        AND json_valid(metadata)
        AND json_extract(metadata,'$.vertical_id')='nuclear'
        AND (surface='vertical' OR action IN ('news.open_source','search.submit','search.no_result'))`,
    `-${USAGE_WINDOW_DAYS} days`,
  );
  const resourceQuality = c.get(
    `SELECT
       SUM(CASE WHEN s.acquisition_type NOT IN ('api','rss_atom') AND i.detail_checked_at IS NULL THEN 1 ELSE 0 END) detail_pending,
       SUM(CASE WHEN i.detail_error IS NOT NULL AND i.detail_error<>'' THEN 1 ELSE 0 END) detail_errors,
       SUM(CASE WHEN i.needs_review=1
                     AND COALESCE(i.ai_error,'') NOT LIKE '范围外（scope:%'
                THEN 1 ELSE 0 END) needs_review
     FROM news_items i JOIN news_sources s ON s.id=i.source_id
     WHERE s.verification_status IN ('verified','active','degraded')
        OR COALESCE(i.ingestion_mode,'live')='manual'`,
  );
  return {
    generated_at: new Date().toISOString(),
    crawler: {
      total_sources: sources.length,
      source_counts: sourceCounts,
      warning_count: warnings.length,
      warnings: warnings.slice(0, 8),
      items: {
        total: Number(itemCounts?.total) || 0,
        live: Number(itemCounts?.live) || 0,
        backfill: Number(itemCounts?.backfill) || 0,
        needs_review: Number(itemCounts?.needs_review) || 0,
        indexed_24h: Number(itemCounts?.indexed_24h) || 0,
        latest_indexed_at: itemCounts?.latest_indexed_at || null,
      },
      freshness: freshness.overall,
    },
    ai: {
      enabled: ai.enabled,
      provider: ai.provider || null,
      model: ai.model,
      pending: Number(ai.pending) || 0,
      failed: Number(ai.failed) || 0,
      retry_scheduled: Number(ai.retry_scheduled) || 0,
      stale: Number(ai.stale) || 0,
      image_pending: Number(ai.quality?.image_pending) || 0,
      image_errors: Number(ai.quality?.image_errors) || 0,
      vision_last_success_at: ai.vision_last_success_at,
      vision_last_error: ai.vision_last_error,
      worker: ai.worker || null,
      scheduler: ai.scheduler || null,
      runtime_policy: ai.runtime_policy || null,
      rate_limit: ai.rate_limit || null,
      last_retry_at: ai.last_retry_at || null,
      model_discovery: ai.model_discovery || null,
      source_hints: ai.source_hints || null,
    },
    discovery: {
      counts: discovery.counts || {},
      last_run: discovery.last_run || null,
      providers: (discovery.providers || []).map((provider) => ({
        id: provider.id,
        label: provider.label,
        mode: provider.mode,
        enabled: Boolean(provider.enabled),
        candidate: Number(provider.candidate) || 0,
        active: Number(provider.active) || 0,
        disabled: Number(provider.disabled) || 0,
      })),
    },
    flywheels: {
      runtime: flywheelRuntime,
      source: {
        active: Number(sourceCounts.active) || 0,
        degraded: Number(sourceCounts.degraded) || 0,
        candidate: Number(sourceCounts.candidate) || 0,
        candidate_total: candidateQueue.total,
        candidate_actionable: candidateQueue.actionable,
        candidate_cooldown: candidateQueue.cooldown,
        candidate_needs_adapter: candidateQueue.needs_adapter,
        candidate_inactive: candidateQueue.inactive,
        unresolved_hints: Number(ai.source_hints?.unresolved) || 0,
        resolved_hints: Number(ai.source_hints?.resolved_existing) || 0,
        hint_evidence_rows: Number(ai.source_hints?.evidence_rows) || 0,
        hint_identities: Number(ai.source_hints?.identities) || 0,
        hint_pending_review: Number(ai.source_hints?.pending_review) || 0,
        hint_reviewed: Number(ai.source_hints?.reviewed) || 0,
        hint_plausible_unmatched: Number(ai.source_hints?.plausible_unmatched) || 0,
        hint_rejected_unresolved: Number(ai.source_hints?.rejected_unresolved) || 0,
        hint_linked_candidate: Number(ai.source_hints?.linked_candidate) || 0,
        hint_recheck_due: Number(ai.source_hints?.recheck_due) || 0,
        hint_states: sourceHintQueue.states || {},
        recent_hints: sourceHintQueue.items || [],
        candidates: candidateSources,
        running_sources: runningSources,
      },
      resource: {
        total: Number(resourceItemCounts?.total) || 0,
        indexed_24h: Number(resourceItemCounts?.indexed_24h) || 0,
        detail_pending: Number(resourceQuality?.detail_pending) || 0,
        detail_errors: Number(resourceQuality?.detail_errors) || 0,
        ai_pending: Number(ai.pending) || 0,
        ai_failed: Number(ai.failed) || 0,
        ai_retry_scheduled: Number(ai.retry_scheduled) || 0,
        image_pending: Number(ai.quality?.image_pending) || 0,
        image_errors: Number(ai.quality?.image_errors) || 0,
        needs_review: Number(resourceQuality?.needs_review) || 0,
        active_run: ai.worker?.active_run || null,
        recent_items: pipelineRows.map((row) => resourcePipelineItem(row, activeItems)),
      },
      usage: {
        window_days: USAGE_WINDOW_DAYS,
        events_7d: Number(usage?.events_7d) || 0,
        active_users_7d: Number(usage?.active_users_7d) || 0,
        news_opens_7d: Number(usage?.news_opens_7d) || 0,
        searches_7d: Number(usage?.searches_7d) || 0,
        no_result_7d: Number(usage?.no_result_7d) || 0,
      },
    },
  };
}
