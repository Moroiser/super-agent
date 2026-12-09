import test from "node:test";
import assert from "node:assert/strict";
import { candidateQueueStats } from "../src/operations.js";

test("candidate queue counts only runnable due sources as actionable work", () => {
  const now = Date.parse("2026-09-26T12:00:00Z");
  const stats = candidateQueueStats([
    { operational: true, verification_retry_after: null },
    { operational: true, verification_retry_after: "2026-09-26T11:59:59Z" },
    { operational: true, verification_retry_after: "2026-09-26T18:00:00Z" },
    { operational: false, verification_retry_after: null },
    { operational: true, enabled: false, verification_retry_after: null },
  ], now);

  assert.deepEqual(stats, {
    total: 5,
    actionable: 2,
    cooldown: 1,
    needs_adapter: 1,
    inactive: 1,
  });
});
