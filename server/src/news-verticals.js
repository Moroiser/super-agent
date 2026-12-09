// Server-side legacy news vertical registry for the public framework.
// Native intelligence engines (e.g. AIHOT) run independently and are connected
// via Instance Profile origins rather than embedded into the Core server.
export const NEWS_VERTICALS = Object.freeze({});

export function newsVerticalById(id) {
  return id ? NEWS_VERTICALS[id] || null : null;
}

export function requireNewsVertical(id) {
  const vertical = newsVerticalById(id);
  if (!vertical) throw new Error(`Unknown news vertical: ${id}`);
  return vertical;
}

export function newsVerticalIds() {
  return Object.keys(NEWS_VERTICALS);
}

export function localNewsProductionEnabled() {
  return false;
}
