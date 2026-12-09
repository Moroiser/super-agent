# Field Packs (`shared/fields/`)

Field Packs extend **Super Agent** with domain-specific directories, navigation sections, and optional external native intelligence engines without modifying Core internals.

- **Contract & Specification**: See [`docs/FIELD-PACK-CONTRACT.md`](../../docs/FIELD-PACK-CONTRACT.md).
- **Included Reference Pack**: [`example/vertical.js`](example/vertical.js) provides a minimal fictional Field Pack illustrating directory grouping and optional `SUPER_AGENT_HOT_EXAMPLE_PUBLIC_ORIGIN` wiring.
- **Default Mode**: Leaving `SUPER_AGENT_FIELDS=` empty boots Super Agent in blank **Core-only** mode.
