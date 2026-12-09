function bytesFromKb(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number * 1024 : null;
}

function nonNegativeBytes(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function percent(used, total) {
  return total > 0 && used !== null
    ? Math.round((used / total) * 1000) / 10
    : null;
}

export function parseMemInfo(content, {
  fallbackTotalBytes = null,
  fallbackAvailableBytes = null,
} = {}) {
  const values = new Map();

  for (const line of String(content || "").split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z_()]+):\s*(\d+)\s+kB$/);
    if (match) values.set(match[1], bytesFromKb(match[2]));
  }

  const memoryTotal = values.get("MemTotal") ?? nonNegativeBytes(fallbackTotalBytes);
  const procAvailable = values.get("MemAvailable");
  const memoryAvailable = procAvailable
    ?? values.get("MemFree")
    ?? nonNegativeBytes(fallbackAvailableBytes);
  const memoryFree = values.get("MemFree")
    ?? nonNegativeBytes(fallbackAvailableBytes);
  const memoryUsed = memoryTotal !== null && memoryAvailable !== null
    ? Math.max(0, memoryTotal - memoryAvailable)
    : null;

  const swapTotal = values.get("SwapTotal") ?? null;
  const swapFree = values.get("SwapFree") ?? null;
  const swapUsed = swapTotal !== null && swapFree !== null
    ? Math.max(0, swapTotal - swapFree)
    : null;

  return {
    memory_total_bytes: memoryTotal,
    memory_available_bytes: memoryAvailable,
    memory_free_bytes: memoryFree,
    memory_used_bytes: memoryUsed,
    memory_used_percent: percent(memoryUsed, memoryTotal),
    memory_available_source: procAvailable !== undefined
      ? "MemAvailable"
      : memoryAvailable !== null
        ? "fallback"
        : "unavailable",
    swap_total_bytes: swapTotal,
    swap_free_bytes: swapFree,
    swap_used_bytes: swapUsed,
    swap_used_percent: percent(swapUsed, swapTotal),
  };
}

export function sampleCpu(cpus) {
  if (!Array.isArray(cpus) || cpus.length === 0) return null;
  let total = 0;
  let idle = 0;
  let valid = false;

  for (const cpu of cpus) {
    const times = cpu?.times;
    if (!times || typeof times !== "object") continue;
    const values = ["user", "nice", "sys", "idle", "irq"].map(key => Number(times[key]));
    if (values.some(value => !Number.isFinite(value) || value < 0)) continue;
    total += values.reduce((sum, value) => sum + value, 0);
    idle += values[3];
    valid = true;
  }

  return valid ? { total, idle } : null;
}

export function cpuUsagePercent(previous, current) {
  if (!previous || !current) return null;
  const previousTotal = Number(previous.total);
  const currentTotal = Number(current.total);
  const previousIdle = Number(previous.idle);
  const currentIdle = Number(current.idle);
  if (![previousTotal, currentTotal, previousIdle, currentIdle].every(Number.isFinite)) return null;

  const totalDelta = currentTotal - previousTotal;
  const idleDelta = currentIdle - previousIdle;
  if (totalDelta <= 0 || idleDelta < 0) return null;

  const busyPercent = Math.max(0, Math.min(100, (totalDelta - idleDelta) / totalDelta * 100));
  return Math.round(busyPercent * 10) / 10;
}
