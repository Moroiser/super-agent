function finite(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function publicError(error) {
  return String(error?.message || error || "worker failed").slice(0, 320);
}

function compactResult(value) {
  if (value == null || ["string", "number", "boolean"].includes(typeof value)) return value;
  try {
    const encoded = JSON.stringify(value);
    if (encoded.length <= 1200) return JSON.parse(encoded);
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const summary = {};
      for (const key of [
        "processed", "attempted", "promoted", "triaged", "ignored", "resolved",
        "requeued", "inserted", "discovered", "pending", "failed", "run_failed",
        "retry_scheduled", "vision_processed", "vision_failed", "skipped",
      ]) {
        if (value[key] !== undefined) summary[key] = value[key];
      }
      return { ...summary, truncated: true };
    }
    return { truncated: true };
  } catch {
    return { summary: String(value).slice(0, 3900) };
  }
}

export function createFlywheelSupervisor({
  clock = () => Date.now(),
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  logger = console,
  onRun = null,
} = {}) {
  const workers = new Map();
  let started = false;

  function stateOf(worker) {
    return {
      id: worker.id,
      label: worker.label,
      running: worker.running,
      interval_ms: worker.intervalMs,
      consecutive_failures: worker.consecutiveFailures,
      last_started_at: worker.lastStartedAt,
      last_finished_at: worker.lastFinishedAt,
      last_duration_ms: worker.lastDurationMs,
      last_success_at: worker.lastSuccessAt,
      last_error_at: worker.lastErrorAt,
      last_error: worker.lastError,
      next_run_at: worker.nextRunAt,
      last_result: worker.lastResult,
    };
  }

  function schedule(worker, delayMs) {
    if (!started) return;
    if (worker.timer) clearTimer(worker.timer);
    const delay = Math.max(0, Math.round(finite(delayMs, worker.intervalMs)));
    worker.nextRunAt = new Date(clock() + delay).toISOString();
    worker.timer = setTimer(() => {
      worker.timer = null;
      void execute(worker);
    }, delay);
    worker.timer?.unref?.();
  }

  function recordRun(worker, status, result = null) {
    if (typeof onRun !== "function") return;
    try {
      onRun({
        worker_id: worker.id,
        status,
        started_at: worker.lastStartedAt,
        finished_at: worker.lastFinishedAt,
        duration_ms: worker.lastDurationMs,
        result: compactResult(result),
        error: worker.lastError,
        consecutive_failures: worker.consecutiveFailures,
      });
    } catch (error) {
      logger?.error?.("[flywheel:" + worker.id + "] run audit failed: " + publicError(error));
    }
  }

  async function execute(worker) {
    if (worker.running) return stateOf(worker);
    worker.running = true;
    worker.nextRunAt = null;
    const startedAtMs = clock();
    worker.lastStartedAt = new Date(startedAtMs).toISOString();
    try {
      const result = await worker.task();
      const finishedAtMs = clock();
      worker.lastDurationMs = Math.max(0, finishedAtMs - startedAtMs);
      worker.lastFinishedAt = new Date(finishedAtMs).toISOString();
      worker.lastSuccessAt = worker.lastFinishedAt;
      worker.lastError = null;
      worker.lastErrorAt = null;
      worker.consecutiveFailures = 0;
      worker.lastResult = compactResult(result);
      worker.running = false;
      recordRun(worker, "completed", result);
      const idle = Math.max(worker.minIdleMs, worker.intervalMs - worker.lastDurationMs);
      schedule(worker, idle);
      return stateOf(worker);
    } catch (error) {
      const finishedAtMs = clock();
      worker.lastDurationMs = Math.max(0, finishedAtMs - startedAtMs);
      worker.lastFinishedAt = new Date(finishedAtMs).toISOString();
      worker.lastErrorAt = worker.lastFinishedAt;
      worker.lastError = publicError(error);
      worker.consecutiveFailures += 1;
      worker.running = false;
      recordRun(worker, "failed");
      const multiplier = 2 ** Math.min(worker.consecutiveFailures, 6);
      const backoff = Math.min(worker.maxBackoffMs, worker.intervalMs * multiplier);
      logger?.error?.(`[flywheel:${worker.id}] ${worker.lastError}`);
      schedule(worker, backoff);
      return stateOf(worker);
    }
  }

  function register({
    id,
    label = id,
    intervalMs,
    initialDelayMs = 0,
    minIdleMs = 1000,
    maxBackoffMs,
    task,
  } = {}) {
    const key = String(id || "").trim();
    if (!key) throw Error("Flywheel worker id is required");
    if (workers.has(key)) throw Error(`Duplicate flywheel worker: ${key}`);
    if (typeof task !== "function") throw Error(`Flywheel worker task is required: ${key}`);
    const interval = Math.max(1000, Math.round(finite(intervalMs, 60_000)));
    const worker = {
      id: key,
      label: String(label || key),
      task,
      intervalMs: interval,
      initialDelayMs: Math.max(0, Math.round(finite(initialDelayMs, 0))),
      minIdleMs: Math.max(0, Math.round(finite(minIdleMs, 1000))),
      maxBackoffMs: Math.max(interval, Math.round(finite(maxBackoffMs, interval * 32))),
      running: false,
      timer: null,
      consecutiveFailures: 0,
      lastStartedAt: null,
      lastFinishedAt: null,
      lastDurationMs: null,
      lastSuccessAt: null,
      lastErrorAt: null,
      lastError: null,
      nextRunAt: null,
      lastResult: null,
    };
    workers.set(key, worker);
    if (started) schedule(worker, worker.initialDelayMs);
    return stateOf(worker);
  }

  function start() {
    if (started) return status();
    started = true;
    for (const worker of workers.values()) schedule(worker, worker.initialDelayMs);
    return status();
  }

  function stop() {
    started = false;
    for (const worker of workers.values()) {
      if (worker.timer) clearTimer(worker.timer);
      worker.timer = null;
      worker.nextRunAt = null;
    }
  }

  async function runNow(id) {
    const worker = workers.get(String(id || ""));
    if (!worker) throw Error(`Unknown flywheel worker: ${id}`);
    if (worker.timer) {
      clearTimer(worker.timer);
      worker.timer = null;
    }
    return execute(worker);
  }

  function status() {
    return {
      running: started,
      workers: [...workers.values()].map(stateOf),
    };
  }

  return Object.freeze({ register, start, stop, runNow, status });
}
