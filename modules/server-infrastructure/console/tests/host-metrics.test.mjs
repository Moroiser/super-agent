import test from "node:test";
import assert from "node:assert/strict";
import { parseMemInfo, sampleCpu, cpuUsagePercent } from "../server/host-metrics.js";

test("uses MemAvailable rather than MemFree for physical memory usage", () => {
  const result = parseMemInfo([
    "MemTotal:       8192000 kB",
    "MemFree:         500000 kB",
    "MemAvailable:   4000000 kB",
    "SwapTotal:      2048000 kB",
    "SwapFree:       1024000 kB",
  ].join("\n"));

  assert.equal(result.memory_total_bytes, 8192000 * 1024);
  assert.equal(result.memory_free_bytes, 500000 * 1024);
  assert.equal(result.memory_available_bytes, 4000000 * 1024);
  assert.equal(result.memory_used_bytes, 4192000 * 1024);
  assert.equal(result.memory_used_percent, 51.2);
  assert.equal(result.memory_available_source, "MemAvailable");
  assert.equal(result.swap_total_bytes, 2048000 * 1024);
  assert.equal(result.swap_free_bytes, 1024000 * 1024);
  assert.equal(result.swap_used_bytes, 1024000 * 1024);
  assert.equal(result.swap_used_percent, 50);
});

test("uses explicit OS fallbacks when MemAvailable is unavailable", () => {
  const result = parseMemInfo("SwapTotal: 0 kB\nSwapFree: 0 kB", {
    fallbackTotalBytes: 8 * 1024 * 1024,
    fallbackAvailableBytes: 2 * 1024 * 1024,
  });

  assert.equal(result.memory_total_bytes, 8 * 1024 * 1024);
  assert.equal(result.memory_available_bytes, 2 * 1024 * 1024);
  assert.equal(result.memory_used_bytes, 6 * 1024 * 1024);
  assert.equal(result.memory_used_percent, 75);
  assert.equal(result.memory_available_source, "fallback");
  assert.equal(result.swap_used_bytes, 0);
  assert.equal(result.swap_used_percent, null);
});

test("does not fabricate memory values when procfs and fallbacks are unavailable", () => {
  const result = parseMemInfo("");

  assert.equal(result.memory_total_bytes, null);
  assert.equal(result.memory_available_bytes, null);
  assert.equal(result.memory_used_bytes, null);
  assert.equal(result.memory_used_percent, null);
  assert.equal(result.memory_available_source, "unavailable");
  assert.equal(result.swap_total_bytes, null);
  assert.equal(result.swap_used_bytes, null);
  assert.equal(result.swap_used_percent, null);
});


test("sums Linux CPU counters and calculates utilization from consecutive samples", () => {
  const previous = sampleCpu([
    { times: { user: 100, nice: 5, sys: 20, idle: 800, irq: 1 } },
    { times: { user: 50, nice: 0, sys: 10, idle: 900, irq: 0 } },
  ]);
  assert.deepEqual(previous, { total: 1886, idle: 1700 });
  assert.equal(cpuUsagePercent({ total: 1000, idle: 700 }, { total: 2000, idle: 1400 }), 30);
});

test("CPU utilization stays unavailable until two valid samples exist", () => {
  assert.equal(cpuUsagePercent(null, { total: 100, idle: 50 }), null);
  assert.equal(cpuUsagePercent({ total: 100, idle: 50 }, { total: 100, idle: 50 }), null);
  assert.equal(cpuUsagePercent({ total: 200, idle: 100 }, { total: 100, idle: 50 }), null);
});
