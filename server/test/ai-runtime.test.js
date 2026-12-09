import test from "node:test";
import assert from "node:assert/strict";
import { createAiRuntime, createDisabledAiRuntime } from "../src/ai/runtime.js";
import { createOpenAiCompatibleRuntime } from "../src/ai/providers/openai-compatible.js";
import { createMiniMaxRuntime } from "../src/ai/providers/minimax.js";

test("disabled AI runtime is a first-class no-AI configuration", async () => {
  const runtime = createDisabledAiRuntime();
  assert.equal(runtime.enabled, false);
  assert.equal(runtime.provider, "none");
  assert.equal(runtime.capabilities.text, false);
  await assert.rejects(runtime.complete({}), /disabled/);
});

test("OpenAI-compatible adapter normalizes chat completion behind the runtime contract", async () => {
  let request = null;
  const runtime = createOpenAiCompatibleRuntime({
    endpoint: "https://ai.example.test/v1/chat/completions",
    apiKey: "fixture-secret",
    model: "fixture-model",
    multimodal: true,
    env: {},
    fetchImpl: async (url, options) => {
      request = { url, options };
      return new Response(
        JSON.stringify({
          choices: [{ finish_reason: "stop", message: { content: "{\"ok\":true}" } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    },
  });
  const result = await runtime.complete({
    mode: "text",
    messages: [{ role: "user", content: "hello" }],
  });
  assert.equal(runtime.enabled, true);
  assert.equal(runtime.provider, "openai-compatible");
  assert.equal(runtime.capabilities.multimodal, true);
  assert.equal(result.content, '{"ok":true}');
  assert.equal(result.finishReason, "stop");
  assert.equal(request.url, "https://ai.example.test/v1/chat/completions");
  const body = JSON.parse(request.options.body);
  assert.equal(body.model, "fixture-model");
  assert.equal(body.messages[0].content, "hello");
});

test("generic environment selects an AI provider without vendor-specific business settings", () => {
  const runtime = createAiRuntime({
    env: {
      SUPER_AGENT_AI_PROVIDER: "openai-compatible",
      SUPER_AGENT_AI_ENDPOINT: "https://local.example/v1/chat/completions",
      SUPER_AGENT_AI_MODEL: "local-model",
      SUPER_AGENT_AI_MULTIMODAL: "true",
    },
  });
  assert.equal(runtime.provider, "openai-compatible");
  assert.equal(runtime.model, "local-model");
  assert.equal(runtime.capabilities.multimodal, true);
});


test("OpenAI-compatible model discovery verifies identity without inventing context capability", async () => {
  const requests = [];
  const runtime = createOpenAiCompatibleRuntime({
    endpoint: "https://ai.example.test/v1/chat/completions",
    apiKey: "fixture-secret",
    model: "fixture-model",
    multimodal: true,
    env: {},
    fetchImpl: async (url, options) => {
      requests.push({ url, method: options?.method || "GET" });
      if (String(url).endsWith("/v1/models/fixture-model"))
        return new Response(
          JSON.stringify({ id: "fixture-model", object: "model", owned_by: "fixture" }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      throw new Error(`unexpected URL ${url}`);
    },
  });
  const discovered = await runtime.discoverModel();
  assert.equal(discovered.status, "verified");
  assert.equal(discovered.reported_id, "fixture-model");
  assert.equal(discovered.owned_by, "fixture");
  assert.equal(runtime.status().model_discovery.status, "verified");
  assert.equal(runtime.capabilities.context_window_tokens, null);
  assert.equal(runtime.capabilities.capability_source, "unknown");
  assert.deepEqual(requests, [
    { url: "https://ai.example.test/v1/models/fixture-model", method: "GET" },
  ]);
});

test("operator capability overrides stay explicit for unknown OpenAI-compatible models", () => {
  const runtime = createOpenAiCompatibleRuntime({
    endpoint: "https://local.example/v1/chat/completions",
    model: "private-model",
    multimodal: true,
    env: {
      SUPER_AGENT_AI_CONTEXT_TOKENS: "131072",
      SUPER_AGENT_AI_MAX_IMAGES_PER_REQUEST: "6",
    },
  });
  assert.equal(runtime.capabilities.context_window_tokens, 131072);
  assert.equal(runtime.capabilities.capability_source, "operator-override");
  assert.equal(runtime.policy.runtime.multimodal.max_images_per_request, 6);
});


test("MiniMax M3.1 retains native multimodal handling without disabling M3", async () => {
  const requests = [];
  const fetchImpl = async (url, init) => {
    requests.push({ url, body: JSON.parse(init.body) });
    return new Response(
      JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: "ok" } }] }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };
  for (const model of ["MiniMax-M3", "MiniMax-M3.1-Flash-Preview", "MiniMax-M3.1-Flash"]) {
    const runtime = createMiniMaxRuntime({ apiKey: "fixture-key", model, fetchImpl, env: {} });
    assert.equal(runtime.capabilities.multimodal, true, ` must support image input`);
    const result = await runtime.complete({
      mode: "multimodal",
      messages: [{ role: "user", content: [{ type: "text", text: "describe this image" }] }],
    });
    assert.equal(result.content, "ok");
    await runtime.close();
  }
  assert.equal(requests.length, 3);
  assert.ok(requests.every(({ url }) => url.endsWith("/v1/chat/completions")));
  assert.ok(requests.every(({ body }) => body.reasoning_split === true));
  const older = createMiniMaxRuntime({ apiKey: "fixture-key", model: "MiniMax-M2.7", env: {} });
  assert.equal(older.capabilities.multimodal, false);
  await older.close();
});
