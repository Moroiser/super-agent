// Public framework Field Pack registry.
// Ships only a minimal fictional example pack; real domain packs stay in
// deployer-private extensions or instance overlays (see ADR-0015).
import { EXAMPLE_VERTICAL } from "./example/vertical.js";

export const FIELD_PACKS = Object.freeze([
  Object.freeze({
    id: EXAMPLE_VERTICAL.id,
    vertical: EXAMPLE_VERTICAL,
  }),
]);

export function fieldPackById(id) {
  return FIELD_PACKS.find((pack) => pack.id === id) || null;
}

export function fieldPackIds() {
  return FIELD_PACKS.map((pack) => pack.id);
}
