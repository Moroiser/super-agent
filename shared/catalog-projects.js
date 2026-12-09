// A missing selection preserves the catalog of an existing installation.
export function parseCatalogProjects(value) {
  if (value == null) return null;
  const ids = value.split(",").map((id) => id.trim()).filter(Boolean);
  return Object.freeze([...new Set(ids)]);
}

export function includesCatalogProject(selection, id) {
  return selection === null || selection.includes(id);
}
