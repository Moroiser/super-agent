import test from "node:test";
import assert from "node:assert/strict";
import { renderHostOverview } from "../static/host-overview.js";

const escapeHtml = value => String(value ?? "")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#39;");
const bytes = value => Math.round(Number(value) / 1024 / 1024) + " MiB";
const nodes = Object.fromEntries([
  "#hostMetrics", "#hostMeta", "#hostUpdated", "#hostServices",
  "#hostServiceSummary", "#hostServiceUpdated", "#hostMemoryServices",
].map(key => [key, { innerHTML: "", textContent: "", className: "" }]));

test("renders host resources and selected service health from the supplied snapshot", () => {
  const gib = 1024 ** 3;
  const mib = 1024 ** 2;
  renderHostOverview({
    excludedOwners: ["examplehot-a", "examplehot-b"],
    host: {
      hostname: "example-host",
      platform: "Linux test-kernel",
      cpu_count: 4,
      cpu_usage_percent: 32.4,
      cpu_sample_seconds: 1.1,
      load_1m: 0.4,
      load_5m: 0.5,
      load_15m: 0.7,
      memory_total_bytes: 8 * gib,
      memory_available_bytes: 4 * gib,
      memory_free_bytes: 1 * gib,
      memory_used_bytes: 4 * gib,
      memory_used_percent: 50,
      memory_available_source: "MemAvailable",
      swap_total_bytes: 6 * gib,
      swap_free_bytes: 4 * gib,
      swap_used_bytes: 2 * gib,
      swap_used_percent: 33.3,
      disk: { total_bytes: 120 * gib, free_bytes: 60 * gib, used_bytes: 60 * gib, used_percent: 50 },
      uptime_seconds: 86400,
    },
    system: {
      generated_at: "2026-11-19T01:55:00+08:00",
      services: [
        { id: "openclaw", label: "OpenClaw Gateway", owner: "server-infra", driver: "user-systemd", memory_bytes: 850 * mib, active_state: "active", sub_state: "running" },
        { id: "docker", label: "Docker Engine", owner: "server-infra", driver: "systemd", memory_bytes: 150 * mib, active_state: "active", sub_state: "running" },
        { id: "host-monitor", label: "Host Monitor", owner: "server-infra", driver: "process", memory_bytes: 80 * mib, active_state: "active", sub_state: "running" },
        { id: "super-agent-example", label: "Example App", owner: "super-agent", driver: "docker", active_state: "active", sub_state: "healthy" },
        { id: "examplehot-a-api-1", label: "Example HOT API", owner: "examplehot-a", driver: "docker", active_state: "active", sub_state: "healthy" },
        { id: "examplehot-b-db-1", label: "Example HOT DB", owner: "examplehot-b", driver: "docker", active_state: "active", sub_state: "healthy" },
      ],
    },
    updatedAt: "2026-11-19T02:00:00+08:00",
    $: selector => nodes[selector],
    html: escapeHtml,
    bytes,
    duration: seconds => Math.floor(Number(seconds) / 3600) + " 小时",
    when: value => String(value),
    usageClass: value => Number(value) >= 90 ? "bad" : Number(value) >= 75 ? "warn" : "ok",
    clamp: value => Math.max(0, Math.min(100, Number(value) || 0)),
    metricCard: item => '<article class="metric-card"><strong>' + escapeHtml(item.label) + '</strong><b>' + escapeHtml(item.value) + '</b><small>' + escapeHtml(item.detail) + '</small></article>',
  });

  assert.match(nodes["#hostMetrics"].innerHTML, /CPU 利用率/);
  assert.match(nodes["#hostMetrics"].innerHTML, /32.4%/);
  assert.match(nodes["#hostMetrics"].innerHTML, /Load 1m 0.40/);
  assert.match(nodes["#hostMetrics"].innerHTML, /采样 1.1s/);
  assert.match(nodes["#hostMetrics"].innerHTML, /物理内存/);
  assert.match(nodes["#hostMetrics"].innerHTML, /Swap/);
  assert.match(nodes["#hostMetrics"].innerHTML, /系统盘/);
  assert.match(nodes["#hostMeta"].innerHTML, /example-host/);
  assert.match(nodes["#hostMeta"].innerHTML, /24 小时/);
  assert.match(nodes["#hostUpdated"].textContent, /30 秒刷新/);
  assert.match(nodes["#hostServiceUpdated"].textContent, /快照 2026/);
  assert.equal(nodes["#hostServiceSummary"].textContent, "4/4 正常");
  assert.match(nodes["#hostServices"].innerHTML, /RSS 80 MiB/);
  assert.match(nodes["#hostServices"].innerHTML, /Example App/);
  assert.doesNotMatch(nodes["#hostServices"].innerHTML, /HOT/);
  assert.match(nodes["#hostMemoryServices"].innerHTML, /OpenClaw Gateway/);
  assert.match(nodes["#hostMemoryServices"].innerHTML, /Docker Engine/);
  assert.doesNotMatch(nodes["#hostMemoryServices"].innerHTML, /HOT/);
});

test("includes all registered owners by default and supports instance refresh labels", () => {
  renderHostOverview({
    host: {}, system: { services: [{id:"sample", owner:"examplehot-a", label:"Example service", active_state:"active"}] },
    updatedAt: "now", refreshSeconds: 60,
    $: selector => nodes[selector], html: escapeHtml, bytes,
    duration: String, when: String, usageClass: () => "neutral", clamp: Number, metricCard: () => "",
  });
  assert.match(nodes["#hostServices"].innerHTML, /Example service/);
  assert.equal(nodes["#hostServiceSummary"].textContent, "1/1 正常");
  assert.match(nodes["#hostUpdated"].textContent, /60 秒刷新/);
});
