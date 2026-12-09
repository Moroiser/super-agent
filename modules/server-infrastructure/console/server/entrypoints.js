export function projectEntrypoints(config, registry, generatedAt = new Date().toISOString()) {
  const labels = new Map((registry.projects || []).map(p => [p.id, p.label]));
  return {
    schema_version: 1,
    generated_at: generatedAt,
    entries: (config.entries || []).map(entry => ({
      ...entry,
      label: entry.label ?? labels.get(entry.id) ?? entry.id,
      available: entry.available ?? Boolean(entry.url),
    })),
  };
}
