import test from "node:test";
import assert from "node:assert/strict";
import {
  assertPromptBudget,
  estimatePromptTokens,
  isRetryableAiResponse,
  providerFrom,
  rateLimitSnapshot,
  resolveAiRuntimePolicy,
  retryDelayMs,
} from "../src/ai-runtime-policy.js";

test("MiniMax M3 policy derives a roomy safety ceiling from physical context capability", () => {
  const policy = resolveAiRuntimePolicy({
    endpoint: "https://api.minimaxi.com/v1/text/chatcompletion_v2",
    model: "MiniMax-M3",
    env: {},
  });
  assert.equal(policy.provider, "minimax");
  assert.equal(policy.capabilities.context_window_tokens, 1_000_000);
  assert.equal(policy.capabilities.guaranteed_context_tokens, 512_000);
  assert.equal(policy.capabilities.provider_rate_limit, null);
  assert.equal(policy.runtime.capacity.context_utilization, 0.5);
  assert.equal(policy.runtime.text.soft_input_tokens, 500_000);
  assert.equal(policy.runtime.text.target_input_tokens, 16_000);
  assert.equal(policy.runtime.text.batch_items, 16);
  assert.equal(policy.runtime.capacity.run_items, 32);
  assert.equal(policy.runtime.capacity.run_interval_seconds, 30);
  assert.equal(policy.runtime.text.max_concurrency, 3);
  assert.equal(policy.runtime.multimodal.batch_items, 4);
  assert.equal(policy.runtime.multimodal.max_images_per_request, 8);
  assert.equal(policy.runtime.multimodal.max_concurrency, 3);
  assert.deepEqual(policy.capabilities.documented_rate_limit, { rpm: 200, tpm: 10_000_000 });
});

test("MiniMax M3.1 Flash uses verified 1M context and the same safe multimodal policy", () => {
  const policy=resolveAiRuntimePolicy({model:"MiniMax-M3.1-Flash",env:{}});
  assert.equal(policy.provider,"minimax");
  assert.equal(policy.capabilities.context_window_tokens,1000000);
  assert.equal(policy.runtime.multimodal.max_images_per_request,8);
  assert.equal(policy.runtime.text.max_concurrency,3);
});

test("MiniMax runtime budgets allow operator overrides without changing provider capability", () => {
  const policy = resolveAiRuntimePolicy({
    model: "MiniMax-M3",
    env: {
      MINIMAX_CONTEXT_UTILIZATION: "0.6",
      MINIMAX_TEXT_CONCURRENCY: "4",
      MINIMAX_MULTIMODAL_CONCURRENCY: "3",
      MINIMAX_AI_RUN_ITEMS: "40",
      MINIMAX_AI_INTERVAL_SECONDS: "45",
    },
  });
  assert.equal(policy.capabilities.context_window_tokens, 1_000_000);
  assert.equal(policy.runtime.capacity.context_utilization, 0.6);
  assert.equal(policy.runtime.text.soft_input_tokens, 600_000);
  assert.equal(policy.runtime.text.max_concurrency, 4);
  assert.equal(policy.runtime.multimodal.max_concurrency, 3);
  assert.equal(policy.runtime.capacity.run_items, 40);
  assert.equal(policy.runtime.capacity.run_interval_seconds, 45);
});

test("prompt estimator protects the safety ceiling without treating the normal target as a hard limit", () => {
  assert.ok(estimatePromptTokens("核资讯分析") >= 6);
  const policy = resolveAiRuntimePolicy({ model: "MiniMax-M3", env: {} });
  assert.ok(assertPromptBudget({ system: "只输出JSON", user: { title: "核电站新进展" }, policy }) > 0);
  const tiny = structuredClone(policy);
  tiny.runtime.text.soft_input_tokens = 10;
  assert.throws(
    () => assertPromptBudget({ system: "A".repeat(200), user: "B".repeat(200), policy: tiny }),
    (error) => error.code === "AI_SOFT_BUDGET_EXCEEDED",
  );
});

test("rate headers and retry-after are normalized when a provider exposes them", () => {
  const headers = new Headers({
    "x-ratelimit-limit-requests": "60",
    "x-ratelimit-remaining-requests": "2",
    "x-ratelimit-limit-tokens": "150000",
    "x-ratelimit-remaining-tokens": "12000",
    "x-ratelimit-reset-requests": "1s",
    "retry-after": "2",
  });
  const snapshot = rateLimitSnapshot(headers);
  assert.equal(snapshot.remaining_requests, 2);
  assert.equal(snapshot.limit_tokens, 150000);
  assert.equal(retryDelayMs(new Response("", { status: 429, headers }), 0, { random: () => 0 }), 2000);
  assert.equal(isRetryableAiResponse(new Response("", { status: 429 })), true);
  assert.equal(isRetryableAiResponse(new Response("", { status: 400 })), false);
});

test("generic providers receive conservative configurable runtime defaults", () => {
  assert.equal(providerFrom({ endpoint: "https://api.example.invalid", model: "future-model" }), "unknown");
  assert.equal(providerFrom({ endpoint: "https://api.openai.com/v1/responses", model: "gpt-future" }), "unknown");
  const policy = resolveAiRuntimePolicy({
    provider: "openai-compatible",
    endpoint: "https://api.example.invalid/v1/chat/completions",
    model: "future-model",
    env: { SUPER_AGENT_AI_TEXT_CONCURRENCY: "2", SUPER_AGENT_AI_TEXT_BATCH: "3" },
  });
  assert.equal(policy.provider, "openai-compatible");
  assert.equal(policy.runtime.text.max_concurrency, 2);
  assert.equal(policy.runtime.text.batch_items, 3);
});

test("MiniMax M4 uses verified 1M context and safe multimodal policy", () => {
  const policy = resolveAiRuntimePolicy({ model: "MiniMax-M4", env: {} });
  assert.equal(policy.provider, "minimax");
  assert.equal(policy.capabilities.context_window_tokens, 1_000_000);
});
