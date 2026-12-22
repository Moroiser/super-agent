// Public framework Field Pack registry.
// Deployers provide their own domain packs declaratively in shared/fields/fields.json
// without overriding JavaScript source files (see docs/ARCHITECTURE-BOUNDARY.md).
import customFields from "./fields.json" with { type: "json" };
import { EXAMPLE_VERTICAL } from "./example/vertical.js";

function normalizePack(entry) {
  if (!entry || typeof entry !== "object") return null;
  const vertical = entry.vertical || entry;
  if (!vertical?.id) return null;
  return Object.freeze({
    id: entry.id || vertical.id,
    vertical: Object.freeze(vertical),
    taxonomy: entry.taxonomy ?? vertical.taxonomy ?? null,
    sourceModule: entry.sourceModule ?? null,
  });
}

const configuredPacks = Array.isArray(customFields)
  ? customFields.map(normalizePack).filter(Boolean)
  : [];

export const FIELD_PACKS = Object.freeze(
  configuredPacks.length > 0
    ? configuredPacks
    : [
        Object.freeze({
          id: EXAMPLE_VERTICAL.id,
          vertical: EXAMPLE_VERTICAL,
        }),
      ],
);

export function fieldPackById(id) {
  return FIELD_PACKS.find((pack) => pack.id === id) || null;
}

export function fieldPackIds() {
  return FIELD_PACKS.map((pack) => pack.id);
}
