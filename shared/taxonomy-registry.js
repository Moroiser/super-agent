// Public framework taxonomy adapter registry.
// Register custom Field Pack taxonomy adapters here when adding domain packs.
export const TAXONOMIES = Object.freeze({});

export function taxonomyById(id) {
  return id ? TAXONOMIES[id] || null : null;
}
