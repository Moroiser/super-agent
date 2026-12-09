// Explicit example instance for navigation tests; never read a private deployment.
export const hotOrigins = Object.freeze(Object.fromEntries(
  ["example"].map(id => [id, "https://" + id + ".example.org"]),
));
export const hotEnv = Object.freeze(Object.fromEntries(
  Object.entries(hotOrigins).map(([id, origin]) => ["SUPER_AGENT_HOT_" + id.toUpperCase() + "_PUBLIC_ORIGIN", origin]),
));
globalThis.__SUPER_AGENT_INSTANCE__ = {fields: "nuclear,finance", hotOrigins};
