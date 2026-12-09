# Background Flywheel Supervisor (`server/src/flywheel-supervisor.js`)

Super Agent uses a **unified-scheduling, business-decoupled** background runtime model. Domain SQLite tables remain the single source of truth for state and work queues; `flywheel-supervisor.js` provides deterministic cadence, single-worker mutual exclusion, exponential backoff, and observable health metrics without introducing an external message broker.

When a Field Pack's intelligence slot declares an external HTTPS origin (`externalUrl`, such as an independently deployed **AIHOT** instance), Core defers news ingestion and AI scoring entirely to the external native engine to avoid duplicate polling or duplicate token spend.

---

## 1. Registered Workers & Failure Isolation

| Worker | Responsibility | Failure Boundary |
| --- | --- | --- |
| `source-poll` | Poll enabled feeds and persist normalized items | Per-source failure updates only that source's health record |
| `resource-maintenance` | Re-queue expired AI backoffs, refresh deterministic facets, prune history | Independent backoff schedule |
| `resource-ai` | Batch summarization, classification, scoring, and multimodal enrichment | Independent backoff; failed items automatically re-enter by time window |
| `resource-vision` | Deferred image analysis and visual metadata backfill | Yields automatically whenever text enrichment is busy |
| `source-hints` | Deterministic clue aggregation + optional AI clue extraction | AI outage never blocks deterministic aggregation |
| `source-verification` | Validate candidate feeds before promotion or retirement | Per-candidate isolation; transient `429`/`5xx`/timeouts back off without penalizing retirement counts |
| `source-discovery` | Generate candidate feed leads from existing sources | Produces candidates only; never auto-activates |
| `usage-feedback` | Normalize zero-hit search queries into discovery signals | Skips cleanly when AI is disabled (`SUPER_AGENT_AI_PROVIDER=none`) |

---

## 2. Deterministic AI Guardrails

- **No Hallucinated Entities or URLs**: AI outputs must pass deterministic local validation before changing persistent state. Models never mint URLs or bypass machine verification.
- **Bisect-on-Truncation Recovery**: When a structured batch response is truncated, malformed JSON, or omits item IDs, the worker bisects the batch automatically and retries strictly; completed halves commit immediately while failed items retry in the next cycle.
- **Bounded Exponential Backoff**: Repeated per-item AI failures escalate across `15m → 1h → 6h → 24h → 72h → 7d` via `ai_retry_after` and `ai_retry_cycles`, resetting immediately upon success so no single item stalls the pipeline.

---

## 3. Fault Isolation & Recovery

- Each worker runs inside an isolated lease with strict single-flight locking—one crashing or slow worker never blocks unrelated workers or HTTP request handling.
- All backoff timers and cursor states survive process restarts cleanly because state lives in SQLite WAL tables rather than volatile in-memory queues.
