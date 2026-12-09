const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

const MINIMAX_M3_CONTEXT_TOKENS = 1_000_000;
const MINIMAX_M3_GUARANTEED_CONTEXT_TOKENS = 512_000;
const DEFAULT_CONTEXT_UTILIZATION = 0.5;

function numberSetting(env, name, fallback, { min = 0, max = Infinity } = {}) {
  const value = Number(env?.[name]);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function numberSettingAny(env, names, fallback, range = {}) {
  for (const name of names) {
    const value = Number(env?.[name]);
    if (Number.isFinite(value)) return numberSetting(env, name, fallback, range);
  }
  return fallback;
}

function minimaxPolicy(model, env) {
  const contextUtilization = numberSettingAny(
    env,
    ["SUPER_AGENT_AI_CONTEXT_UTILIZATION", "MINIMAX_CONTEXT_UTILIZATION"],
    DEFAULT_CONTEXT_UTILIZATION,
    { min: 0.1, max: 0.9 },
  );
  // MiniMax Token Plan currently advertises roughly 3–4 concurrent agents even on Plus.
  // Use the lower end of that window by default; dynamic 429/5xx backoff still protects peak periods.
  const textConcurrency = Math.round(
    numberSettingAny(env, ["SUPER_AGENT_AI_TEXT_CONCURRENCY", "MINIMAX_TEXT_CONCURRENCY"], 3, {
      min: 1,
      max: 16,
    }),
  );
  const multimodalConcurrency = Math.round(
    numberSettingAny(
      env,
      ["SUPER_AGENT_AI_MULTIMODAL_CONCURRENCY", "MINIMAX_MULTIMODAL_CONCURRENCY"],
      Math.min(3, textConcurrency),
      { min: 1, max: 8 },
    ),
  );
  const runItems = Math.round(
    numberSettingAny(env, ["SUPER_AGENT_AI_RUN_ITEMS", "MINIMAX_AI_RUN_ITEMS"], 32, {
      min: 4,
      max: 64,
    }),
  );
  const runIntervalSeconds = Math.round(
    numberSettingAny(env, ["SUPER_AGENT_AI_INTERVAL_SECONDS", "MINIMAX_AI_INTERVAL_SECONDS"], 30, {
      min: 15,
      max: 300,
    }),
  );
  const contextCeiling = Math.floor(MINIMAX_M3_CONTEXT_TOKENS * contextUtilization);
  return {
    provider: "minimax",
    model,
    capabilities: {
      context_window_tokens: MINIMAX_M3_CONTEXT_TOKENS,
      guaranteed_context_tokens: MINIMAX_M3_GUARANTEED_CONTEXT_TOKENS,
      capability_source: "known-model-profile",
      provider_rate_limit: null,
      documented_rate_limit: { rpm: 200, tpm: 10_000_000 },
      dynamic_rate_limit: true,
      native_batch: null,
    },
    runtime: {
      capacity: {
        context_utilization: contextUtilization,
        run_items: runItems,
        run_interval_seconds: runIntervalSeconds,
        account_concurrency_limit: null,
        concurrency_strategy: "configured-window-with-backoff",
      },
      item_max_attempts: 3,
      transient_http_retries: 2,
      text: {
        batch_items: 16,
        max_concurrency: textConcurrency,
        target_input_tokens: 16_000,
        soft_input_tokens: contextCeiling,
        estimated_output_tokens_per_item: 300,
        max_output_tokens: 6_000,
        timeout_ms: 60_000,
      },
      multimodal: {
        batch_items: 4,
        max_images_per_request: 8,
        max_concurrency: multimodalConcurrency,
        target_input_tokens: 12_000,
        soft_input_tokens: Math.min(contextCeiling, 128_000),
        estimated_output_tokens_per_item: 400,
        max_output_tokens: 6_000,
        timeout_ms: 90_000,
      },
      vision_review: {
        batch_items: 1,
        max_concurrency: 2,
        target_input_tokens: 16_000,
        soft_input_tokens: Math.min(contextCeiling, 256_000),
        max_output_tokens: 1_200,
        timeout_ms: 90_000,
      },
      offline: {
        batch_items: 12,
        max_concurrency: textConcurrency,
        target_input_tokens: 128_000,
        soft_input_tokens: contextCeiling,
        max_output_tokens: 8_000,
        prefer_native_batch: false,
      },
    },
  };
}

export function providerFrom({ endpoint = "", model = "" } = {}) {
  const host = String(endpoint || "").toLowerCase();
  const id = String(model || "").toLowerCase();
  if (host.includes("minimax") || host.includes("minimaxi") || id.startsWith("minimax-")) return "minimax";
  return "unknown";
}

export function resolveAiRuntimePolicy({ provider = "", endpoint = "", model = "", env = process.env } = {}) {
  const resolvedProvider = String(provider || providerFrom({ endpoint, model }) || "unknown").toLowerCase();
  if (resolvedProvider === "minimax" && ["minimax-m4", "minimax-m3", "minimax-m3.1-flash"].includes(String(model || "MiniMax-M4").toLowerCase()))
    return minimaxPolicy(model || "MiniMax-M4", env);

  const textConcurrency = Math.round(
    numberSettingAny(env, ["SUPER_AGENT_AI_TEXT_CONCURRENCY"], 1, { min: 1, max: 16 }),
  );
  const textBatch = Math.round(
    numberSettingAny(env, ["SUPER_AGENT_AI_TEXT_BATCH"], 2, { min: 1, max: 32 }),
  );
  const maxOutput = Math.round(
    numberSettingAny(env, ["SUPER_AGENT_AI_MAX_OUTPUT_TOKENS"], 2_000, { min: 256, max: 32_000 }),
  );
  const contextWindow = Math.round(
    numberSettingAny(env, ["SUPER_AGENT_AI_CONTEXT_TOKENS"], 0, { min: 0, max: 4_000_000 }),
  ) || null;
  const maxImages = Math.round(
    numberSettingAny(env, ["SUPER_AGENT_AI_MAX_IMAGES_PER_REQUEST"], 4, { min: 1, max: 64 }),
  );
  return {
    provider: resolvedProvider,
    model,
    capabilities: {
      context_window_tokens: contextWindow,
      guaranteed_context_tokens: contextWindow,
      capability_source: contextWindow ? "operator-override" : "unknown",
      provider_rate_limit: null,
      dynamic_rate_limit: true,
      native_batch: null,
    },
    runtime: {
      capacity: {
        context_utilization: null,
        run_items: Math.max(4, Math.min(32, textBatch * Math.max(1, textConcurrency) * 2)),
        account_concurrency_limit: null,
        concurrency_strategy: "configured-conservative-default",
      },
      item_max_attempts: 2,
      transient_http_retries: 1,
      text: {
        batch_items: textBatch,
        max_concurrency: textConcurrency,
        target_input_tokens: 8_000,
        soft_input_tokens: 16_000,
        estimated_output_tokens_per_item: Math.max(160, Math.floor(maxOutput * 0.15)),
        max_output_tokens: maxOutput,
        timeout_ms: 60_000,
      },
      multimodal: {
        batch_items: Math.min(4, textBatch),
        max_images_per_request: maxImages,
        max_concurrency: Math.min(2, textConcurrency),
        target_input_tokens: 8_000,
        soft_input_tokens: 12_000,
        estimated_output_tokens_per_item: Math.max(200, Math.floor(maxOutput * 0.2)),
        max_output_tokens: maxOutput,
        timeout_ms: 90_000,
      },
      vision_review: {
        batch_items: 1,
        max_concurrency: 1,
        target_input_tokens: 4_000,
        soft_input_tokens: 8_000,
        max_output_tokens: 1_000,
        timeout_ms: 90_000,
      },
      offline: {
        batch_items: 4,
        max_concurrency: 1,
        target_input_tokens: 16_000,
        soft_input_tokens: 32_000,
        max_output_tokens: 4_000,
        prefer_native_batch: false,
      },
    },
  };
}

// Conservative application guardrail, not a provider tokenizer. It helps reject pathological
// prompts before the API call while allowing M3's long-context capability when a task needs it.
export function estimatePromptTokens(value) {
  const text = typeof value === "string" ? value : JSON.stringify(value ?? "");
  let ascii = 0;
  let nonAscii = 0;
  for (const char of text) {
    if (char.codePointAt(0) <= 0x7f) ascii += 1;
    else nonAscii += 1;
  }
  return Math.ceil(ascii / 3 + nonAscii * 1.5 + 32);
}

export function assertPromptBudget({ system = "", user = "", policy, mode = "text" }) {
  const task = policy?.runtime?.[mode] || policy?.runtime?.text;
  if (!task) throw Error(`AI runtime policy missing mode: ${mode}`);
  const estimated = estimatePromptTokens(system) + estimatePromptTokens(user);
  const hardContext = Number(policy?.capabilities?.context_window_tokens) || Infinity;
  const reservedOutput = Number(task.max_output_tokens) || 0;
  if (estimated + reservedOutput >= hardContext)
    throw Object.assign(Error(`AI prompt exceeds model context window (${estimated}+${reservedOutput} >= ${hardContext})`), {
      code: "AI_CONTEXT_OVERFLOW",
      estimated_tokens: estimated,
    });
  if (estimated > task.soft_input_tokens)
    throw Object.assign(Error(`AI prompt exceeds Super Agent safety ceiling (${estimated} > ${task.soft_input_tokens})`), {
      code: "AI_SOFT_BUDGET_EXCEEDED",
      estimated_tokens: estimated,
    });
  return estimated;
}

function numericHeader(headers, name) {
  const raw = headers?.get?.(name);
  if (raw === null || raw === undefined || raw === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

// Providers expose different headers. These common names are observational only; missing values are fine.
export function rateLimitSnapshot(headers) {
  if (!headers?.get) return null;
  const snapshot = {
    limit_requests: numericHeader(headers, "x-ratelimit-limit-requests"),
    remaining_requests: numericHeader(headers, "x-ratelimit-remaining-requests"),
    limit_tokens: numericHeader(headers, "x-ratelimit-limit-tokens"),
    remaining_tokens: numericHeader(headers, "x-ratelimit-remaining-tokens"),
    reset_requests: headers.get("x-ratelimit-reset-requests") || null,
    reset_tokens: headers.get("x-ratelimit-reset-tokens") || null,
    retry_after: headers.get("retry-after") || null,
  };
  return Object.values(snapshot).some((value) => value !== null) ? snapshot : null;
}

function retryAfterMs(response) {
  const raw = response?.headers?.get?.("retry-after");
  if (!raw) return null;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds * 1000);
  const date = Date.parse(raw);
  if (Number.isFinite(date)) return Math.max(0, date - Date.now());
  return null;
}

export function retryDelayMs(response, attempt, { random = Math.random } = {}) {
  const providerDelay = retryAfterMs(response);
  const fallback = Math.min(60_000, 1_000 * 2 ** Math.max(0, Number(attempt) || 0));
  const base = providerDelay === null ? fallback : Math.max(providerDelay, 250);
  return Math.ceil(base + Math.max(0, random()) * Math.min(1_000, base * 0.2));
}

export function isRetryableAiResponse(response) {
  return RETRYABLE_STATUS.has(Number(response?.status));
}

export function publicAiRuntimePolicy(policy) {
  return {
    provider: policy.provider,
    model: policy.model,
    capabilities: policy.capabilities,
    runtime: policy.runtime,
  };
}
