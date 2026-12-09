import test from "node:test";
import assert from "node:assert/strict";
import { createFlywheelSupervisor } from "../src/flywheel-supervisor.js";

test("flywheel supervisor isolates worker failures and applies per-worker backoff", async () => {
  let time = Date.parse("2026-09-25T00:00:00.000Z");
  const timers = [];
  const supervisor = createFlywheelSupervisor({
    clock: () => time,
    setTimer(fn, delay) {
      const timer = { fn, delay, unref() {} };
      timers.push(timer);
      return timer;
    },
    clearTimer() {},
    logger: { error() {} },
  });

  let goodRuns = 0;
  supervisor.register({
    id: "good",
    intervalMs: 30_000,
    task: async () => ({ processed: ++goodRuns }),
  });
  supervisor.register({
    id: "bad",
    intervalMs: 30_000,
    maxBackoffMs: 300_000,
    task: async () => {
      throw Error("upstream unavailable");
    },
  });

  await supervisor.runNow("bad");
  await supervisor.runNow("good");
  const status = supervisor.status();
  const bad = status.workers.find((worker) => worker.id === "bad");
  const good = status.workers.find((worker) => worker.id === "good");

  assert.equal(bad.consecutive_failures, 1);
  assert.equal(bad.last_error, "upstream unavailable");
  assert.equal(good.consecutive_failures, 0);
  assert.equal(good.last_result.processed, 1);
  assert.equal(goodRuns, 1);
});

test("flywheel supervisor never overlaps one worker and keeps workers independent", async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const supervisor = createFlywheelSupervisor({ logger: { error() {} } });
  let runs = 0;
  supervisor.register({
    id: "slow",
    intervalMs: 30_000,
    task: async () => {
      runs += 1;
      await gate;
      return { runs };
    },
  });

  const first = supervisor.runNow("slow");
  const second = await supervisor.runNow("slow");
  assert.equal(second.running, true);
  assert.equal(runs, 1);
  release();
  await first;
  assert.equal(supervisor.status().workers[0].running, false);
  assert.equal(runs, 1);
});


test("flywheel supervisor bounds large audit results while preserving counters", async () => {
  const audits = [];
  const supervisor = createFlywheelSupervisor({
    logger: { error() {} },
    onRun(run) { audits.push(run); },
  });
  supervisor.register({
    id: "large",
    intervalMs: 30_000,
    task: async () => ({
      processed: 7,
      failed: 1,
      recent_runs: Array.from({ length: 100 }, (_, id) => ({ id, payload: "x".repeat(100) })),
    }),
  });
  await supervisor.runNow("large");
  assert.equal(audits.length, 1);
  assert.equal(audits[0].result.processed, 7);
  assert.equal(audits[0].result.failed, 1);
  assert.equal(audits[0].result.truncated, true);
  assert.equal(audits[0].result.recent_runs, undefined);
});
