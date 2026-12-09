import test from "node:test";
import assert from "node:assert/strict";
import { renderContinuity, CONTINUITY_LABELS_EN, CONTINUITY_LABELS_ZH } from "../static/continuity.js";

const escapeHtml = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

function makeNodes() {
  return {
    "#continuitySummary": { textContent: "", innerHTML: "" },
    "#continuityAlerts": { textContent: "", innerHTML: "" },
    "#continuityList": { textContent: "", innerHTML: "" },
  };
}

test("renderContinuity renders active/paused/done handoffs and clean worktrees in English", () => {
  const nodes = makeNodes();
  renderContinuity({
    snapshot: {
      open: [
        {
          id: "work-111122223333",
          project: "super-agent",
          scope: "oauth-cleanup",
          state: "active",
          revision: 3,
          via: "mcp",
          actor: "agent-a",
          note: "Refactoring OIDC verifier tests",
          updated_at: "2026-12-08T17:00:00+00:00",
        },
      ],
      recent_done: [
        {
          id: "work-aaaabbbbcccc",
          project: "super-agent",
          scope: "studio-tokens",
          state: "done",
          revision: 2,
          via: "ssh",
          actor: "operator",
          commit: "32a6745983e40ed5bd057b49102398a600ad871a",
          note: "Verified studio design tokens",
          updated_at: "2026-12-08T16:00:00+00:00",
        },
      ],
      worktree_alerts: [],
    },
    $: (sel) => nodes[sel],
    html: escapeHtml,
    when: (v) => v,
    labels: CONTINUITY_LABELS_EN,
  });

  assert.equal(nodes["#continuitySummary"].textContent, "1 active · 0 worktree alerts · 1 recent done");
  assert.match(nodes["#continuityAlerts"].innerHTML, /All registered worktrees clean/);
  assert.match(nodes["#continuityList"].innerHTML, /oauth-cleanup/);
  assert.match(nodes["#continuityList"].innerHTML, /MCP/);
  assert.match(nodes["#continuityList"].innerHTML, /rev #3/);
  assert.match(nodes["#continuityList"].innerHTML, /32a6745/);
});

test("renderContinuity supports Chinese labels and dirty worktree alerts", () => {
  const nodes = makeNodes();
  renderContinuity({
    snapshot: {
      open: [],
      recent_done: [],
      worktree_alerts: [{ path: "/tmp/wt-01", summary: "1 modified file" }],
    },
    $: (sel) => nodes[sel],
    html: escapeHtml,
    labels: CONTINUITY_LABELS_ZH,
  });

  assert.equal(nodes["#continuitySummary"].textContent, "0 进行中 · 1 脏工作树告警 · 0 近期已完成");
  assert.match(nodes["#continuityAlerts"].innerHTML, /存在未提交工作树/);
  assert.match(nodes["#continuityList"].innerHTML, /当前无进行中的交接单/);
});
