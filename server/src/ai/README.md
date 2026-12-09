# AI Runtime

Super Agent business modules depend on capabilities, not on an AI vendor.

An AI runtime implements this stable shape:

- `enabled`, `provider`, `model`
- `capabilities.text`, `capabilities.multimodal`, `capabilities.vision`
- `policy` — application-side runtime budgets
- `complete({ mode, messages, temperature, maxOutputTokens })`
- optional `analyzeImage(input)`
- `status()` and `close()`

Built-in providers are under `providers/`. `minimax` preserves the current production integration; `openai-compatible` is a generic HTTP adapter. A self-hoster can add another provider or inject a custom runtime into `createApp()` without changing community, Field Pack or news business logic.

Provider credentials remain runtime secrets. They are never part of a Field Pack or committed instance profile.
