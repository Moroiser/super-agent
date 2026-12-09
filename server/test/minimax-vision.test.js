import { test } from "node:test";
import assert from "node:assert/strict";
import { createMiniMaxVision } from "../src/ai/providers/minimax-vision.js";

test("MiniMax vision capability fails closed when uvx is absent", () => {
  const vision = createMiniMaxVision({
    apiKey: "test-key",
    command: "/definitely/missing/uvx",
  });
  assert.equal(vision.enabled, false);
  const status = vision.status();
  assert.equal(status.configured, true);
  assert.equal(status.command_available, false);
  assert.match(status.last_error, /不存在或不可执行/);
});

test("MiniMax vision capability is enabled only when its runner is executable", () => {
  const vision = createMiniMaxVision({
    apiKey: "test-key",
    command: process.execPath,
  });
  assert.equal(vision.enabled, true);
  assert.equal(vision.status().command_available, true);
});
