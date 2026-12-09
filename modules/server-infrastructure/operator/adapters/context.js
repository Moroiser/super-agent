import { existsSync, readFileSync, realpathSync } from "node:fs";

function readJson(path, fallback = {}) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fallback;
  }
}

function existing(path) {
  try {
    return existsSync(path);
  } catch {
    return false;
  }
}

function resolved(path) {
  try {
    return realpathSync(path);
  } catch {
    return null;
  }
}

export function serverContext({
  runtimeManifestPath,
  projectRegistry = {},
  detail = "summary",
  now = () => new Date(),
  zones,
} = {}) {
  const parsed = readJson(runtimeManifestPath, {});
  const runtime = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  const storage = Array.isArray(runtime.storage_targets) ? runtime.storage_targets : [];
  const projects = Array.isArray(projectRegistry.projects) ? projectRegistry.projects : [];
  const controlPlanes = Array.isArray(projectRegistry.control_planes) ? projectRegistry.control_planes : [];

  const missing = storage
    .filter((item) => item?.path && !existing(item.path))
    .map((item) => item.id || item.label || "unknown");

  const payload = {
    schema_version: 1,
    generated_at: now().toISOString(),
    scope: "server-navigation",
    validity:
      "Point-in-time navigation hint generated from current manifests. It is not a permanent path contract.",
    reality_rule:
      "Before a path-sensitive or destructive action, resolve and re-check the specific path, service, symlink, mount or control plane against the live server.",
    authorities: [
      "runtime manifest: current non-secret host/runtime inventory",
      "project registry: project, workspace and control-plane ownership",
      "instance profiles: host-specific deployment facts; secrets remain protected and are never included here",
    ],
    zones: zones ?? [
      {
        id: "source-release",
        location_hint: "/srv/…",
        contains: "versioned first-party repositories, reviewed upstream sources and immutable release trees",
        rule: "edit canonical source/worktrees; do not edit immutable releases directly",
      },
      {
        id: "mutable-state",
        location_hint: "/var/lib/…",
        contains: "persistent application/runtime state and databases",
        rule: "treat as mutable production data, not source code",
      },
      {
        id: "host-config",
        location_hint: "/etc/…",
        contains: "instance configuration and protected runtime secrets",
        rule: "inspect permissions and ownership; never surface secret values",
      },
      {
        id: "agent-workspaces",
        location_hint: "/workspaces/…",
        contains: "shared Agent Git worktrees leased for managed coding tasks",
        rule: "claim a workspace before modifying a managed project",
      },
      {
        id: "web-control-plane",
        location_hint: "/www/…",
        contains: "Control-plane-managed Web/TLS assets and registered publication roots",
        rule: "BT-native state stays under BT ownership; product source remains outside this area",
      },
      {
        id: "backups",
        location_hint: "/srv/backups/…",
        contains: "local product, host-infrastructure, migration and workload recovery sets",
        rule: "respect owner retention policy; migration archives may later move to cold storage",
      },
      {
        id: "staging",
        location_hint: "/var/tmp/…",
        contains: "disposable and rebuildable staging products",
        rule: "never treat staging as a durable source of truth",
      },
      {
        id: "installed-host-tools",
        location_hint: "/opt/…",
        contains: "independently installed host tools such as Server Operator",
        rule: "modify their canonical source first, then reinstall/reconcile",
      },
    ],
    projects: projects.map((project) => ({
      id: project.id,
      type: project.type || null,
      owner: project.owner || null,
      workspace_mode: project.git?.workspace_mode || null,
      integration: project.git?.integration || null,
      deployment_mode: project.deployment?.mode || null,
    })),
    control_planes: controlPlanes.map((plane) => ({
      id: plane.id,
      type: plane.type || null,
      owner: plane.owner || null,
      native_first: Boolean(plane.native_first),
    })),
    observations: {
      storage_targets_declared: storage.length,
      missing_storage_targets: missing,
      manifest_loaded: Object.keys(runtime).length > 0,
    },
  };

  if (detail === "resolved") {
    payload.resolved = {
      runtime_manifest: runtimeManifestPath,
      storage_targets: storage.map((item) => ({
        id: item.id,
        label: item.label || null,
        path: item.path,
        exists: Boolean(item.path && existing(item.path)),
        resolved_path: item.path ? resolved(item.path) : null,
      })),
      projects: projects.map((project) => ({
        id: project.id,
        repo: project.repo || null,
        repo_exists: Boolean(project.repo && existing(project.repo)),
      })),
      control_planes: controlPlanes.map((plane) => ({
        id: plane.id,
        root: plane.root || null,
        root_exists: Boolean(plane.root && existing(plane.root)),
      })),
    };
  }

  return payload;
}

export function attachSharedContext(inventory, overview) {
  return {
    ...inventory,
    guide: overview.guide,
    handoff: overview.handoff,
    worktree_alerts: overview.worktree_alerts ?? [],
    lookup: overview.lookup,
  };
}
