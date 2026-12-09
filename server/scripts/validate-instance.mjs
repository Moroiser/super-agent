#!/usr/bin/env node
import { fieldPackIds } from "../../shared/fields/registry.js";
import { instanceConfig } from "../src/instance-config.js";

const installed = new Set(fieldPackIds());
const unknown = instanceConfig.fieldIds.filter((id) => !installed.has(id));
if (unknown.length) {
  console.error(`Unknown SUPER_AGENT_FIELDS: ${unknown.join(", ")}`);
  console.error(`Installed Field Packs: ${[...installed].join(", ") || "(none)"}`);
  process.exit(2);
}

console.log(JSON.stringify({
  brand: instanceConfig.brand,
  base_dir: instanceConfig.baseDir,
  source_repo: instanceConfig.sourceRepo,
  release_root: instanceConfig.releaseRoot,
  current_dir: instanceConfig.currentDir,
  state_root: instanceConfig.stateDir,
  backup_root: instanceConfig.backupRoot,
  upstream_root: instanceConfig.upstreamRoot,
  staging_root: instanceConfig.stagingRoot,
  public_origin: instanceConfig.publicOrigin,
  owner_console: instanceConfig.ownerConsole ? {
    origin: instanceConfig.ownerConsole.origin,
    path: instanceConfig.ownerConsole.path,
  } : null,
  fields: instanceConfig.fieldIds,
  installed_fields: [...installed],
}));
