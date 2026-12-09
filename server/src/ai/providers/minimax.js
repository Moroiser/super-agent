import {
  isRetryableAiResponse,
  rateLimitSnapshot,
  resolveAiRuntimePolicy,
  retryDelayMs,
} from "../../ai-runtime-policy.js";
import { createMiniMaxVision } from "./minimax-vision.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Only models with verified native image-input support may use this route.
const MULTIMODAL_MODELS = new Set(["minimax-m4", "minimax-m3", "minimax-m3.1-flash-preview", "minimax-m3.1-flash"]);

function originOf(endpoint, fallback) {
  try {
    return new URL(endpoint).origin;
  } catch {
    return fallback;
  }
}

export function createMiniMaxRuntime({
  apiKey = "",
  textEndpoint = "https://api.minimaxi.com/v1/text/chatcompletion_v2",
  apiHost = "",
  model = "MiniMax-M4",
  fetchImpl = fetch,
  env = process.env,
  visionApiKey = apiKey,
  uvCacheDir = "",
  uvToolDir = "",
  uvToolBinDir = "",
} = {}) {
  const host = apiHost || originOf(textEndpoint, "https://api.minimax.io");
  const multimodalEndpoint = `${host.replace(/\/$/, "")}/v1/chat/completions`;
  const policy = resolveAiRuntimePolicy({
    provider: "minimax",
    endpoint: textEndpoint,
    model,
    env,
  });
  const multimodal = MULTIMODAL_MODELS.has(String(model).trim().toLowerCase());
  const vision = createMiniMaxVision({
    apiKey: visionApiKey,
    apiHost: host,
    uvCacheDir,
    uvToolDir,
    uvToolBinDir,
  });
  let rateLimit = null;
  let lastRetryAt = null;
  let modelDiscovery = { status: "not_checked", checked_at: null, model };

  async function discoverModel() {
    if (!apiKey || !model) {
      modelDiscovery = { status: "disabled", checked_at: new Date().toISOString(), model };
      return modelDiscovery;
    }
    const checkedAt = new Date().toISOString();
    try {
      const response = await fetchImpl(`${host.replace(/\/$/, "")}/v1/models/${encodeURIComponent(model)}`, {
        method: "GET",
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        modelDiscovery = { status: "unavailable", checked_at: checkedAt, model, http_status: response.status };
        return modelDiscovery;
      }
      const payload = await response.json();
      modelDiscovery = {
        status: String(payload?.id || "") === String(model) ? "verified" : "mismatch",
        checked_at: checkedAt,
        model,
        reported_id: payload?.id || null,
        owned_by: payload?.owned_by || payload?.ownedBy || null,
      };
      return modelDiscovery;
    } catch (error) {
      modelDiscovery = {
        status: "unavailable",
        checked_at: checkedAt,
        model,
        error: String(error?.message || error).slice(0, 240),
      };
      return modelDiscovery;
    }
  }

  function defaultReasoningEffort(mode) {
    if (!/^minimax-m4\b/i.test(String(model || "").trim())) return undefined;
    if (mode === "report" || mode === "reasoning") return "high";
    if (mode === "analysis" || mode === "advice" || mode === "deep") return "medium";
    return "low";
  }

  async function complete({ mode = "text", messages, temperature = 0.1, maxOutputTokens, reasoningEffort } = {}) {
    if (!apiKey) throw Error("AI provider is not configured");
    const directVision = mode === "multimodal" || mode === "vision_review";
    if (directVision && !multimodal) throw Error("Configured AI model does not support multimodal input");
    const task = policy.runtime[mode] || policy.runtime.text;
    const retries = policy.runtime.transient_http_retries;
    let response;
    for (let attempt = 0; ; attempt += 1) {
      response = await fetchImpl(directVision ? multimodalEndpoint : textEndpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          temperature,
          ...((reasoningEffort || defaultReasoningEffort(mode)) ? { reasoning_effort: reasoningEffort || defaultReasoningEffort(mode) } : {}),
          ...(directVision
            ? {
                max_completion_tokens: Number(maxOutputTokens) || task.max_output_tokens,
                reasoning_split: true,
              }
            : { max_tokens: Number(maxOutputTokens) || task.max_output_tokens }),
          messages,
        }),
        signal: AbortSignal.timeout(task.timeout_ms),
      });
      rateLimit = rateLimitSnapshot(response.headers);
      if (response.ok || !isRetryableAiResponse(response) || attempt >= retries) break;
      lastRetryAt = new Date().toISOString();
      await wait(retryDelayMs(response, attempt));
    }
    if (!response.ok)
      throw Object.assign(Error(`AI provider returned HTTP ${response.status}`), {
        fatal: response.status >= 400 && response.status < 500 && response.status !== 429,
        status: response.status,
      });
    const payload = await response.json();
    const choice = payload?.choices?.[0];
    return {
      content: choice?.message?.content ?? "",
      finishReason: choice?.finish_reason ?? choice?.finishReason ?? null,
      usage: {
        input_tokens: Number(payload?.usage?.prompt_tokens ?? payload?.usage?.input_tokens) || 0,
        output_tokens: Number(payload?.usage?.completion_tokens ?? payload?.usage?.output_tokens) || 0,
        total_tokens: Number(payload?.usage?.total_tokens) || 0,
      },
    };
  }

  return Object.freeze({
    enabled: Boolean(apiKey && model),
    provider: "minimax",
    model,
    capabilities: Object.freeze({
      ...policy.capabilities,
      text: true,
      multimodal,
      vision: vision.enabled,
    }),
    policy,
    labels: Object.freeze({
      multimodal: `minimax:${model}:multimodal`,
      vision: `minimax:${model}:vision`,
    }),
    complete,
    discoverModel,
    analyzeImage: vision.enabled ? vision.analyze : null,
    status: () => ({
      rate_limit: rateLimit,
      last_retry_at: lastRetryAt,
      model_discovery: modelDiscovery,
      vision: vision.status(),
    }),
    close: vision.close,
  });
}
