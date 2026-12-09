// Cross-domain flywheel presentation contract.
//
// Every vertical uses the same four information levels and one of the three
// canonical loop grammars. A vertical supplies data through an adapter; React
// components and CSS must not branch on domain labels such as "nuclear".
export const FLYWHEEL_LEVELS = Object.freeze([
  { id: "purpose", level: "L1", label: "目的" },
  { id: "stages", level: "L2", label: "路径过程" },
  { id: "workspaces", level: "L3", label: "工作面" },
  { id: "objects", level: "L4", label: "对象 / 信号" },
]);

export const FLYWHEEL_KINDS = Object.freeze(["source", "resource", "usage"]);
export const FLYWHEEL_DEFAULT_PATH_COUNT = 4;

// Presentation cadence and preview density are part of the shared flywheel
// contract. Views consume these values instead of carrying page-local literals.
export const FLYWHEEL_PRESENTATION = Object.freeze({
  refreshMs: 10_000,
  previewItems: 3,
  nameItems: 2,
  recentRuns: 2,
  signalItems: 4,
});

export const FLYWHEEL_GRAMMARS = Object.freeze({
  source: "lifecycle",
  resource: "pipeline",
  usage: "feedback",
});

export const FLYWHEEL_DEFAULT_LABELS = Object.freeze({
  source: "信源飞轮",
  resource: "资源飞轮",
  usage: "使用飞轮",
});

export function normalizeFlywheelKinds(rows = []) {
  return rows.map((row) => ({
    id: row.id,
    tab: row.tab || `${row.id}-flywheel`,
    label: row.label || FLYWHEEL_DEFAULT_LABELS[row.id] || row.id,
    grammar: row.grammar || FLYWHEEL_GRAMMARS[row.id],
    pathCount: Number(row.pathCount || FLYWHEEL_DEFAULT_PATH_COUNT),
    flowLabel: row.flowLabel || row.label || FLYWHEEL_DEFAULT_LABELS[row.id] || row.id,
    introPrefix: row.introPrefix || "",
    stages: Array.isArray(row.stages) ? row.stages.map((stage) => ({ ...stage })) : [],
  }));
}

export function validateFlywheelConfig(config) {
  if (!config || typeof config !== "object") return false;
  if (!config.adapter || !config.operationsPath) return false;
  const kinds = normalizeFlywheelKinds(config.kinds);
  if (!kinds.length) return false;
  const ids = kinds.map((item) => item.id);
  if (new Set(ids).size !== ids.length) return false;
  return kinds.every(
    (item) =>
      FLYWHEEL_KINDS.includes(item.id) &&
      item.grammar === FLYWHEEL_GRAMMARS[item.id] &&
      item.pathCount === FLYWHEEL_DEFAULT_PATH_COUNT &&
      item.stages.length === item.pathCount &&
      new Set(item.stages.map((stage) => stage.id)).size === item.stages.length &&
      item.stages.every(
        (stage) =>
          Boolean(
            stage.id &&
              stage.label &&
              stage.unit &&
              stage.role &&
              stage.input &&
              stage.output &&
              stage.workspaceTitle &&
              stage.objectLabel,
          ) && Array.isArray(stage.workers),
      ) &&
      Boolean(item.flowLabel) &&
      Boolean(item.tab) &&
      Boolean(item.label),
  );
}
