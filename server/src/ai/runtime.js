import { resolve } from "node:path";
import { resolveAiRuntimePolicy } from "../ai-runtime-policy.js";
import { createMiniMaxRuntime } from "./providers/minimax.js";
import { createOpenAiCompatibleRuntime } from "./providers/openai-compatible.js";

function truthy(value, fallback = false) {
  if (value === undefined || value === null || value === "") return fallback;
  return /^(1|true|yes|on)$/i.test(String(value));
}

export function createDisabledAiRuntime() {
  const policy = resolveAiRuntimePolicy({ provider: "none", model: "", env: {} });
  return Object.freeze({
    enabled: false,
    provider: "none",
    model: null,
    capabilities: Object.freeze({ text: false, multimodal: false, vision: false }),
    policy,
    labels: Object.freeze({ multimodal: null, vision: null }),
    complete: async () => {
      throw Error("AI runtime is disabled");
    },
    discoverModel: async () => ({ status: "disabled", checked_at: null, model: null }),
    analyzeImage: null,
    status: () => ({
      rate_limit: null,
      last_retry_at: null,
      model_discovery: { status: "disabled", checked_at: null, model: null },
    }),
    close: async () => {},
  });
}

export function createAiRuntime({ env = process.env, fetchImpl = fetch, dataRoot = "data" } = {}) {
  const legacyMiniMax = Boolean(
    env.MINIMAX_API_KEY || env.MINIMAX_API_URL || env.MINIMAX_MODEL || env.MINIMAX_VISION_API_KEY,
  );
  const provider = String(
    env.SUPER_AGENT_AI_PROVIDER ?? (legacyMiniMax ? "minimax" : "none"),
  ).trim().toLowerCase();
  if (!provider || ["none", "off", "disabled"].includes(provider)) return createDisabledAiRuntime();

  const apiKey = env.SUPER_AGENT_AI_API_KEY ?? env.MINIMAX_API_KEY ?? "";
  const model = env.SUPER_AGENT_AI_MODEL ?? env.MINIMAX_MODEL ?? "";
  const endpoint = env.SUPER_AGENT_AI_ENDPOINT ?? env.MINIMAX_API_URL ?? "";

  if (provider === "minimax") {
    const resolvedModel = model || "MiniMax-M4";
    const textEndpoint = endpoint || "https://api.minimaxi.com/v1/text/chatcompletion_v2";
    const apiHost =
      env.SUPER_AGENT_AI_API_HOST ||
      env.MINIMAX_API_HOST ||
      (String(textEndpoint).includes("minimaxi.com")
        ? "https://api.minimaxi.com"
        : "https://api.minimax.io");
    const root = resolve(dataRoot);
    const primary = createMiniMaxRuntime({
      apiKey,
      textEndpoint,
      apiHost,
      model: resolvedModel,
      fetchImpl,
      env,
      visionApiKey: env.SUPER_AGENT_AI_VISION_API_KEY || env.MINIMAX_VISION_API_KEY || apiKey,
      uvCacheDir: resolve(root, "uv-cache"),
      uvToolDir: resolve(root, "uv-tools"),
      uvToolBinDir: resolve(root, "uv-bin"),
    });
    if (!primary.enabled || !env.DEEPSEEK_API_KEY) return primary;

    const backup = createOpenAiCompatibleRuntime({
      endpoint: "https://api.deepseek.com/v1",
      apiKey: env.DEEPSEEK_API_KEY,
      model: "deepseek-flash",
      fetchImpl,
      env,
      requestOptions: { thinking: { type: "disabled" } },
    });
    return Object.freeze({
      ...primary,
      async complete(options) {
        try {
          return await primary.complete(options);
        } catch (error) {
          if (error?.status !== 429 || (options?.mode && options.mode !== "text")) throw error;
          if (options?.messages?.some(message => typeof message.content !== "string")) throw error;
          const result = await backup.complete(options);
          return { ...result, provider: "deepseek", model: backup.model };
        }
      },
    });
  }

  if (["openai", "openai-compatible", "compatible"].includes(provider)) {
    return createOpenAiCompatibleRuntime({
      provider: "openai-compatible",
      endpoint,
      apiKey,
      model,
      multimodal: truthy(env.SUPER_AGENT_AI_MULTIMODAL, false),
      fetchImpl,
      env,
    });
  }

  throw Error(`Unsupported SUPER_AGENT_AI_PROVIDER: ${provider}`);
}
