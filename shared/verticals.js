import { normalizeFlywheelKinds } from "./flywheel-standard.js";
import { FIELD_PACKS } from "./fields/registry.js";

// Product-level Vertical registry derived from installed Field Packs.
// Keep this module lightweight: browser navigation imports it directly.
export const VERTICALS = Object.freeze(FIELD_PACKS.map((pack) => pack.vertical));

// Public origins are deployment facts. Never fall back to an unrelated instance.
export function hotOriginsFromEnv(env = {}) {
  const origins = {};
  for (const { id } of VERTICALS) {
    const key = "SUPER_AGENT_HOT_" + id.toUpperCase() + "_PUBLIC_ORIGIN";
    const value = String(env[key] || "").trim();
    if (!value) continue;
    let url;
    try { url = new URL(value); } catch {}
    if (!/^https:\/\//i.test(value) || !url || url.protocol !== "https:" || url.username || url.password ||
        url.pathname !== "/" || value.includes("?") || value.includes("#"))
      throw new Error(key + " must be an HTTPS origin without credentials, path, query or fragment");
    origins[id] = url.origin;
  }
  return Object.freeze(origins);
}

function resolveVertical(vertical, origins) {
  const origin = origins[vertical.id];
  const native = vertical.modules.some(item => item.nativeHotPath);
  if (!native) return vertical;
  return {...vertical, modules: vertical.modules.map(item => {
    if (item.nativeHotPath) {
      if (!origin) return {...item, enabled: false};
      return {...item, externalUrl: origin + (item.nativeHotPath === "/" ? "" : item.nativeHotPath),
        ...(item.nativeFeedPath ? {feedUrl: origin + item.nativeFeedPath} : {})};
    }
    if (!origin && item.view === "hot-control") return {...item, enabled: false};
    return item;
  })};
}

function selectedIds(selection) {
  if (selection == null || selection === "") return null;
  const values = Array.isArray(selection)
    ? selection
    : String(selection).split(",");
  return new Set(values.map((value) => String(value).trim()).filter(Boolean));
}

export function enabledVerticals(selection = null, origins = {}) {
  const selected = selectedIds(selection);
  return VERTICALS.filter(
    (vertical) => vertical.enabled !== false && (!selected || selected.has(vertical.id)),
  ).map(vertical => resolveVertical(vertical, origins));
}

export function verticalById(id, origins = {}) {
  const vertical = VERTICALS.find((vertical) => vertical.id === id);
  return vertical ? resolveVertical(vertical, origins) : null;
}

export function verticalModuleBySectionKey(sectionKey) {
  for (const vertical of VERTICALS) {
    const module = vertical.modules.find((item) => item.sectionKey === sectionKey);
    if (module) return { vertical, module };
  }
  return null;
}

export function verticalSections(selection = null, origins = {}) {
  const rows = [];
  for (const vertical of enabledVerticals(selection, origins)) {
    for (const module of vertical.modules) {
      if (module.enabled === false) continue;
      rows.push({
        ...module,
        key: module.sectionKey,
        verticalId: vertical.id,
        verticalLabel: vertical.label,
        taxonomy: vertical.taxonomy,
      });
    }
  }
  return rows;
}

export function verticalAdminSections(id) {
  const vertical = verticalById(id);
  if (!vertical) return [];
  const adminModule = vertical.modules.find((item) => item.view === "admin");
  if (adminModule?.nativeHotPath || adminModule?.externalUrl) return [];
  const flywheels = normalizeFlywheelKinds(vertical.flywheels?.kinds || []);
  const flywheelById = new Map(flywheels.map((item) => [item.id, item]));
  const sequence = vertical.admin?.sequence;
  if (Array.isArray(sequence) && sequence.length) {
    return sequence.flatMap((entry) => {
      if (!entry.flywheel) {
        const parent = entry.parentFlywheel ? flywheelById.get(entry.parentFlywheel) : null;
        return [{
          ...entry,
          parentId: parent?.tab || null,
          parentLabel: parent?.label || null,
        }];
      }
      const item = flywheelById.get(entry.flywheel);
      if (!item) return [];
      return [{
        id: item.tab,
        label: item.label,
        view: "flywheel",
        flywheelKind: item.id,
        grammar: item.grammar,
      }];
    });
  }
  return flywheels.map((item) => ({
    id: item.tab,
    label: item.label,
    view: "flywheel",
    flywheelKind: item.id,
    grammar: item.grammar,
  }));
}
