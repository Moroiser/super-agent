export const HOST_LABELS_ZH = Object.freeze({
  hostUnavailable: "主机资源暂不可用。",
  readFailed: "读取失败",
  servicesUnavailable: "服务状态暂不可用。",
  memoryUnavailable: "服务内存暂不可用。",
  cpuUsage: "CPU 利用率",
  sampling: "采样中",
  waitingSample: " · 等待下一次采样",
  sampleWindow: s => " · 采样 " + s + "s",
  memory: "物理内存",
  available: v => "可用 " + v,
  memFallback: "系统回退值",
  memAvailUnavailable: "可用内存暂不可用",
  swap: "Swap",
  unconfigured: "未配置",
  free: v => "剩余 " + v,
  swapSpace: "交换空间",
  rootDisk: "系统盘 /",
  diskUnavailable: "磁盘容量暂不可用",
  host: "主机",
  os: "系统",
  uptime: "运行时间",
  refresh: "刷新频率",
  approxSeconds: s => "约 " + s + " 秒",
  updatedBanner: (t, s) => "更新于 " + t + " · 约 " + s + " 秒刷新",
  servicesHealthy: (ok, total) => ok + "/" + total + " 正常",
  uncollected: "未采集",
  snapshotPrefix: "快照 ",
  notCollected: "尚未采集",
  statusHealthy: "健康",
  statusRunning: "运行中",
  statusFailed: "异常",
  statusMissing: "缺失",
  statusStopped: "未运行",
  noServices: "暂无已登记服务。",
  noMemoryServices: "暂无可用的 systemd 内存记录。",
});

export const HOST_LABELS_EN = Object.freeze({
  hostUnavailable: "Host metrics unavailable.",
  readFailed: "Unavailable",
  servicesUnavailable: "Service status unavailable.",
  memoryUnavailable: "Service memory unavailable.",
  cpuUsage: "CPU Usage",
  sampling: "Sampling",
  waitingSample: " · awaiting next sample",
  sampleWindow: s => " · " + s + "s window",
  memory: "Memory",
  available: v => v + " available",
  memFallback: "OS fallback",
  memAvailUnavailable: "Available memory unknown",
  swap: "Swap",
  unconfigured: "Not configured",
  free: v => v + " free",
  swapSpace: "Swap space",
  rootDisk: "Root Disk /",
  diskUnavailable: "Disk metrics unavailable",
  host: "Host",
  os: "OS",
  uptime: "Uptime",
  refresh: "Refresh",
  approxSeconds: s => "~" + s + "s",
  updatedBanner: (t, s) => "Updated " + t + " · ~" + s + "s refresh",
  servicesHealthy: (ok, total) => ok + "/" + total + " healthy",
  uncollected: "Pending",
  snapshotPrefix: "Snapshot ",
  notCollected: "Not collected",
  statusHealthy: "Healthy",
  statusRunning: "Running",
  statusFailed: "Failed",
  statusMissing: "Missing",
  statusStopped: "Stopped",
  noServices: "No registered services.",
  noMemoryServices: "No systemd memory samples available.",
});

export function renderHostOverview(context) {
  const {
    host, system, updatedAt, $, html, bytes, duration, when,
    usageClass, clamp, metricCard, excludedOwners = [], refreshSeconds = 30,
    labels = HOST_LABELS_ZH,
  } = context;

  const metrics = $("#hostMetrics");
  const meta = $("#hostMeta");
  const updated = $("#hostUpdated");
  const servicesNode = $("#hostServices");
  const serviceSummary = $("#hostServiceSummary");
  const serviceUpdated = $("#hostServiceUpdated");
  const memoryServicesNode = $("#hostMemoryServices");
  if (!metrics || !meta || !updated || !servicesNode || !serviceSummary || !serviceUpdated || !memoryServicesNode) return;

  if (!host) {
    metrics.innerHTML = '<p class="host-empty">' + html(labels.hostUnavailable) + '</p>';
    meta.innerHTML = "";
    updated.textContent = labels.readFailed;
    updated.className = "state ui-status warn";
    servicesNode.innerHTML = '<p class="host-empty">' + html(labels.servicesUnavailable) + '</p>';
    serviceSummary.textContent = labels.readFailed;
    serviceSummary.className = "state ui-status warn";
    serviceUpdated.textContent = labels.readFailed;
    serviceUpdated.className = "state ui-status warn";
    memoryServicesNode.innerHTML = '<p class="host-empty">' + html(labels.memoryUnavailable) + '</p>';
    return;
  }

  const number = value => value === null || value === undefined || value === ""
    ? null
    : Number.isFinite(Number(value)) ? Number(value) : null;
  const fixed = value => number(value) === null ? "—" : number(value).toFixed(2);
  const memoryTotal = number(host.memory_total_bytes);
  const memoryUsed = number(host.memory_used_bytes);
  const memoryAvailable = number(host.memory_available_bytes);
  const memoryPercent = number(host.memory_used_percent);
  const swapTotal = number(host.swap_total_bytes);
  const swapUsed = number(host.swap_used_bytes);
  const swapFree = number(host.swap_free_bytes);
  const swapPercent = number(host.swap_used_percent);
  const disk = host.disk || null;
  const diskPercent = number(disk?.used_percent);
  const load = number(host.load_1m);
  const cpuCount = number(host.cpu_count);
  const cpuUsage = number(host.cpu_usage_percent);
  const cpuSampleSeconds = number(host.cpu_sample_seconds);

  metrics.innerHTML = [
    metricCard({
      label: labels.cpuUsage,
      value: cpuUsage === null ? labels.sampling : cpuUsage.toFixed(1) + "%",
      detail: "Load 1m " + fixed(load) + " · 5m " + fixed(host.load_5m) + " · 15m " + fixed(host.load_15m) +
        " · " + (cpuCount ?? "—") + " vCPU" +
        (cpuSampleSeconds === null ? labels.waitingSample : labels.sampleWindow(cpuSampleSeconds)),
      percent: cpuUsage,
      tone: cpuUsage === null ? "neutral" : usageClass(cpuUsage),
      showPercentBadge: false,
    }),
    metricCard({
      label: labels.memory,
      value: memoryTotal !== null && memoryUsed !== null ? bytes(memoryUsed) + " / " + bytes(memoryTotal) : "—",
      detail: memoryAvailable !== null
        ? labels.available(bytes(memoryAvailable)) + " · " + (host.memory_available_source === "MemAvailable" ? "MemAvailable" : labels.memFallback)
        : labels.memAvailUnavailable,
      percent: memoryPercent,
      tone: usageClass(memoryPercent),
    }),
    metricCard({
      label: labels.swap,
      value: swapTotal > 0 && swapUsed !== null ? bytes(swapUsed) + " / " + bytes(swapTotal) : swapTotal === 0 ? labels.unconfigured : "—",
      detail: swapTotal > 0 && swapFree !== null ? labels.free(bytes(swapFree)) : labels.swapSpace,
      percent: swapTotal > 0 ? swapPercent : null,
      tone: usageClass(swapPercent),
    }),
    metricCard({
      label: labels.rootDisk,
      value: disk && number(disk.total_bytes) !== null && number(disk.used_bytes) !== null
        ? bytes(disk.used_bytes) + " / " + bytes(disk.total_bytes)
        : "—",
      detail: disk && number(disk.free_bytes) !== null ? labels.available(bytes(disk.free_bytes)) : labels.diskUnavailable,
      percent: diskPercent,
      tone: usageClass(diskPercent),
    }),
  ].join("");

  meta.innerHTML = [
    { label: labels.host, value: host.hostname || "—" },
    { label: labels.os, value: host.platform || "Linux" },
    { label: labels.uptime, value: duration(host.uptime_seconds) },
    { label: labels.refresh, value: labels.approxSeconds(refreshSeconds) },
  ].map(item => '<span><small>' + html(item.label) + '</small><strong>' + html(item.value) + '</strong></span>').join("");

  updated.textContent = labels.updatedBanner(when(updatedAt), refreshSeconds);
  updated.className = "state ui-status " + (memoryTotal !== null && disk ? "ok" : "warn");

  const excluded = new Set(excludedOwners);
  const services = (system?.services || []).filter(item => !excluded.has(item.owner));
  const active = services.filter(item => item.active_state === "active").length;
  const issues = services.length - active;
  serviceSummary.textContent = services.length ? labels.servicesHealthy(active, services.length) : labels.uncollected;
  serviceSummary.className = "state ui-status " + (issues === 0 && services.length ? "ok" : issues ? "warn" : "neutral");
  serviceUpdated.textContent = system?.generated_at ? labels.snapshotPrefix + when(system.generated_at) : labels.notCollected;
  serviceUpdated.className = "state ui-status " + (system?.generated_at ? "neutral" : "warn");

  servicesNode.innerHTML = services.map(item => {
    const healthy = item.active_state === "active";
    const tone = healthy ? "ok" : item.active_state === "failed" ? "bad" : "warn";
    const label = healthy
      ? (item.sub_state === "healthy" ? labels.statusHealthy : labels.statusRunning)
      : item.active_state === "failed" ? labels.statusFailed : item.sub_state === "missing" ? labels.statusMissing : labels.statusStopped;
    const memoryValue = number(item.memory_bytes);
    const memory = memoryValue !== null
      ? '<small>' + (item.driver === "process" ? "RSS " : "") + html(bytes(memoryValue)) + '</small>'
      : "";
    const name = item.label || item.id;
    const detail = item.unit || item.container || item.id;
    return '<div class="host-service-row">' +
      '<div class="host-service-copy"><strong>' + html(name) + '</strong><small>' + html(detail) + '</small></div>' +
      '<div class="host-service-state"><span class="state ui-status ' + tone + '">' + html(label) + '</span>' + memory + '</div>' +
      '</div>';
  }).join("") || '<p class="host-empty">' + html(labels.noServices) + '</p>';

  const memoryServices = services
    .filter(item => ["systemd", "user-systemd"].includes(item.driver) && number(item.memory_bytes) !== null)
    .sort((a, b) => number(b.memory_bytes) - number(a.memory_bytes))
    .slice(0, 6);
  const maxMemory = Math.max(1, ...memoryServices.map(item => number(item.memory_bytes)));
  memoryServicesNode.innerHTML = memoryServices.map(item => {
    const used = number(item.memory_bytes);
    const width = clamp(used / maxMemory * 100);
    return '<div class="host-memory-row">' +
      '<div><strong>' + html(item.label || item.id) + '</strong><span>' + html(bytes(used)) + '</span></div>' +
      '<div class="host-memory-track" aria-hidden="true"><progress max="100" value="' + width + '"></progress></div>' +
      '</div>';
  }).join("") || '<p class="host-empty">' + html(labels.noMemoryServices) + '</p>';
}
