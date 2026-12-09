import {
  isRetryableAiResponse,
  rateLimitSnapshot,
  resolveAiRuntimePolicy,
  retryDelayMs,
} from "../../ai-runtime-policy.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function normalizedEndpoint(endpoint) {
  const value = String(endpoint || "").trim();
  if (!value) return "";
  const url = new URL(value);
  if (/\/chat\/completions\/?$/.test(url.pathname)) return url.toString();
  url.pathname = `${url.pathname.replace(/\/$/, "")}/chat/completions`.replace(/\/+/g, "/");
  return url.toString();
}

function modelEndpoint(endpoint, model) {
  if (!endpoint || !model) return "";
  const url = new URL(endpoint);
  url.pathname = url.pathname.replace(/\/chat\/completions\/?$/, `/models/${encodeURIComponent(model)}`);
  return url.toString();
}

export function createOpenAiCompatibleRuntime({
  provider = "openai-compatible",
  endpoint = "",
  apiKey = "",
  model = "",
  multimodal = false,
  fetchImpl = fetch,
  env = process.env,
  visionAnalyze = null,
  visionLabel = null,
  requestOptions = {},
} = {}) {
  const chatEndpoint = normalizedEndpoint(endpoint);
  const policy = resolveAiRuntimePolicy({ provider, endpoint: chatEndpoint, model, env });
  let rateLimit = null;
  let lastRetryAt = null;
  let modelDiscovery = { status: "not_checked", checked_at: null, model };

  async function discoverModel() {
    if (!chatEndpoint || !model) {
      modelDiscovery = { status: "disabled", checked_at: new Date().toISOString(), model };
      return modelDiscovery;
    }
    const checkedAt = new Date().toISOString();
    try {
      const response = await fetchImpl(modelEndpoint(chatEndpoint, model), {
        method: "GET",
        headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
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

  async function complete({ mode = "text", messages, temperature = 0.1, maxOutputTokens } = {}) {
    if (!chatEndpoint || !model) throw Error("AI provider is not configured");
    const task = policy.runtime[mode] || policy.runtime.text;
    const retries = policy.runtime.transient_http_retries;
    let response;
    for (let attempt = 0; ; attempt += 1) {
      response = await fetchImpl(chatEndpoint, {
        method: "POST",
        headers: {
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          temperature,
          max_completion_tokens: Number(maxOutputTokens) || task.max_output_tokens,
          messages,
          ...requestOptions,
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
    enabled: Boolean(chatEndpoint && model),
    provider,
    model,
    capabilities: Object.freeze({
      ...policy.capabilities,
      text: true,
      multimodal: Boolean(multimodal),
      vision: typeof visionAnalyze === "function",
    }),
    policy,
    labels: Object.freeze({
      multimodal: `${provider}:${model}:multimodal`,
      vision: visionLabel || `${provider}:${model}:vision`,
    }),
    complete,
    discoverModel,
    analyzeImage: typeof visionAnalyze === "function" ? visionAnalyze : null,
    status: () => ({
      rate_limit: rateLimit,
      last_retry_at: lastRetryAt,
      model_discovery: modelDiscovery,
    }),
    close: async () => {},
  });
}
