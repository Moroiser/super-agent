export function attachAgentManagement(document, {serviceId, load, failureHint = "请检查原生服务"}) {
  const $ = (selector) => document.querySelector(selector);
  const statusEl = $("#agentServiceState");
  const updated = $("#agentUpdated");
  const summary = $("#agentRuntime");

  function row(label, value) {
    const item = document.createElement("div");
    item.className = "row";
    const name = document.createElement("span");
    name.textContent = label;
    const data = document.createElement("strong");
    data.textContent = String(value ?? "—");
    item.append(name, data);
    return item;
  }

  function paintStatus(node, value, tone) {
    node.textContent = value;
    node.className = "state ui-status " + tone;
  }

  function renderAgentManagement(data) {
    const system = data?.system || {};
    const services = Array.isArray(system.services) ? system.services : [];
    const gateway = services.find((entry) => entry.id === serviceId);
    const running = gateway?.active_state === "active";
    paintStatus(statusEl, gateway ? (running ? "运行中" : "未运行") : "未采集", running ? "ok" : gateway ? "bad" : "neutral");
    summary.replaceChildren(
      row("原生服务", gateway?.unit || "未采集"),
      row("网络边界", gateway?.visibility === "loopback" ? "仅本机访问" : gateway?.visibility || "未知")
    );
    updated.textContent = system.generated_at ? "采集于 " + new Date(system.generated_at).toLocaleString("zh-CN") : "尚未采集";
  }

  async function refreshAgentManagement() {
    paintStatus(updated, "读取中", "neutral");
    try {
      renderAgentManagement(await load());
    } catch {
      paintStatus(updated, "状态暂不可用", "warn");
      paintStatus(statusEl, "读取失败", "warn");
      summary.replaceChildren(row("运行状态", failureHint));
    }
  }
  return {refresh: refreshAgentManagement};
}
