import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serverContext, attachSharedContext } from "../adapters/context.js";

test("context projects safe inventory fields and resolves paths only on demand", () => {
  const root = mkdtempSync(join(tmpdir(), "sa-context-"));
  try {
    const state = join(root, "state");
    mkdirSync(state);
    const runtime = join(root, "runtime.json");
    writeFileSync(runtime, JSON.stringify({ storage_targets: [
      { id: "state", path: state, private_value: "not-an-output-field" },
      { id: "missing", path: join(root, "missing") }
    ] }));
    const options = { runtimeManifestPath: runtime, now: () => new Date("2026-09-20T00:00:00Z"),
      projectRegistry: { projects: [{ id: "demo", repo: root, extra: "not-an-output-field" }] } };
    const summary = serverContext(options);
    assert.equal(summary.generated_at, "2026-09-20T00:00:00.000Z");
    assert.deepEqual(summary.observations.missing_storage_targets, ["missing"]);
    assert.equal(summary.resolved, undefined);
    assert.ok(!JSON.stringify(summary).includes(root));
    assert.ok(!JSON.stringify(summary).includes("not-an-output-field"));
    const resolved = serverContext({ ...options, detail: "resolved" });
    assert.equal(resolved.resolved.storage_targets[0].resolved_path, state);
    assert.equal(resolved.resolved.storage_targets[1].exists, false);
    const overview = { guide: { instructions: "read live rules" }, handoff: { open: [] },
      worktree_alerts: [{ project: "demo", changed_files: 2 }] };
    assert.deepEqual(attachSharedContext(summary, overview).worktree_alerts, overview.worktree_alerts);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("instance may supply its own storage conventions; invalid manifest is not inventory", () => {
  const root = mkdtempSync(join(tmpdir(), "sa-zones-"));
  try {
    const path = join(root, "runtime.json");
    writeFileSync(path, "null");
    const zones = [{ id: "custom", location_hint: "/data/…", contains: "data", rule: "read only" }];
    const summary = serverContext({ runtimeManifestPath: path, zones });
    assert.deepEqual(summary.zones, zones);
    assert.equal(summary.observations.manifest_loaded, false);
    assert.equal(summary.observations.storage_targets_declared, 0);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
