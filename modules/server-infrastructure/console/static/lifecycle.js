export function attachLifecycle(document, {load, update, reset: resetRule, storageGuardId, onError = message => globalThis.alert?.(message), confirmReset = message => globalThis.confirm?.(message) ?? false}) {
  const $ = selector => document.querySelector(selector);
  const html = (value) => String(value ?? "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
  const when = (value) => value ? new Date(value).toLocaleString("zh-CN", { hour12:false }) : "—";
  const gib = (bytes) => Number.isFinite(Number(bytes)) && Number(bytes) >= 0
    ? (Number(bytes) / 2**30).toFixed(1) + " GiB" : "—";

  function fieldHtml(item, key, field) {
    const value = item.effective?.[key];
    if (field.type === "boolean") return `<label class="lifecycle-toggle">
      <input type="checkbox" data-key="${html(key)}" ${value ? "checked" : ""} ${item.editable ? "" : "disabled"}>
      <span>${html(field.label)}</span>
    </label>`;
    if (field.type === "integer") return `<label class="lifecycle-field">
      <span>${html(field.label)}</span>
      <span class="lifecycle-input">
        <input type="number" data-key="${html(key)}" value="${html(value)}"
          ${field.min != null ? `min="${html(field.min)}"` : ""}
          ${field.max != null ? `max="${html(field.max)}"` : ""}
          ${item.editable && !field.readOnly ? "" : "disabled"}>
        <em>${html(field.unit || "")}</em>
      </span>
    </label>`;
    return "";
  }

  function resultText(item) {
    const row = item.last_result;
    if (!row) return "";
    const checkedAt = item.last_checked_at ? `上次检查 ${when(item.last_checked_at)} · ` : "";
    if (row.action === "skip") return `${checkedAt}空间充足，未执行回收`;
    if (row.action === "prune") {
      const before = Number(row.free_before_bytes);
      const after = Number(row.free_after_bytes);
      const reclaimed = Number.isFinite(before) && Number.isFinite(after) && after >= before
        ? ` · 增加可用 ${gib(after-before)}` : "";
      const images = row.removed_images ? ` · 清理旧镜像 ${row.removed_images} 个` : "";
      const failed = row.failed_images ? ` · 镜像处理失败 ${row.failed_images} 个` : "";
      return `${checkedAt}已执行空间回收${reclaimed}${images}${failed}`;
    }
    if (row.enabled === false) return `${checkedAt}已关闭`;
    const scanned = Number(row.scanned_files);
    const deleted = Number(row.deleted_files);
    if (!Number.isFinite(scanned) || !Number.isFinite(deleted)) return "";
    return `${checkedAt}扫描 ${scanned} 个 · 删除 ${deleted} 个`;
  }

  function renderStorage(storage, items) {
    const root = $("#lifecycleDiskOverview");
    if (!root) return;
    const total = Number(storage?.root_total_bytes);
    const used = Number(storage?.root_used_bytes);
    const free = Number(storage?.root_free_bytes);
    if (!storage || !Number.isFinite(total) || total <= 0 ||
        !Number.isFinite(used) || !Number.isFinite(free) ||
        typeof storage.root_free_bytes !== "number" || typeof storage.root_used_bytes !== "number") {
      root.innerHTML = '<p class="lifecycle-storage-unavailable">根分区容量数据尚未采集，保留规则仍可单独查看。</p>';
      return;
    }
    // ext4 reserves blocks that are included in total but not available to
    // ordinary processes. Match `df` usage: used / (used + available).
    const percent = Math.min(100, Math.max(0, used + free > 0 ? used / (used + free) * 100 : 0));
    const threshold = Number(items.find(item => item.id === storageGuardId)?.defaults?.trigger_free_gib);
    const pressure = Number.isFinite(threshold) && threshold > 0 && free < threshold * 2**30;
    root.innerHTML = `<div class="lifecycle-storage-top">
      <div><strong>根分区 /</strong><small>数据采集：${html(when(storage.measured_at))}</small></div>
      <span class="state ui-status ${pressure ? "warn" : "ok"}">${pressure ? "可用空间偏低" : "容量正常"}</span>
    </div>
    <div class="lifecycle-storage-metrics">
      <span><small>总容量</small><b>${html(gib(total))}</b></span>
      <span><small>已使用</small><b>${html(gib(used))} · ${html(percent.toFixed(1))}%</b></span>
      <span><small>可用</small><b>${html(gib(free))}</b></span>
      <span><small>保护阈值</small><b>${threshold > 0 ? html(String(threshold) + " GiB") : "—"}</b></span>
    </div>
    <div class="lifecycle-capacity-track" role="progressbar" aria-label="根分区已使用" aria-valuenow="${html(percent)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${html(percent)}%"></i></div>`;
  }

  function render(data) {
    const updated = $("#lifecycleUpdated");
    updated.textContent = data.has_overrides ? `已自定义 · ${when(data.updated_at)}` : "全部使用默认值";
    updated.className = `state ui-status ${data.has_overrides ? "ok" : "neutral"}`;
    renderStorage(data.storage, data.items || []);
    const root = $("#lifecycleRules");
    const openCardIds = new Set([...root.querySelectorAll("details.lifecycle-card[open]")].map(card => card.dataset.id));
    root.innerHTML = (data.items || []).map((item) => {
      const fields = Object.entries(item.fields || {}).map(([key, field]) => fieldHtml(item, key, field)).join("");
      const overridden = Object.keys(item.override || {}).length > 0;
      const lastResult = resultText(item);
      const keyValues = Object.entries(item.fields || {}).map(([key, field]) => {
        const value = item.effective?.[key];
        if (field.type === "boolean") return field.label + "：" + (value ? "开" : "关");
        if (value === null || value === undefined || value === "") return "";
        return field.label + "：" + value + (field.unit || "");
      }).filter(Boolean).slice(0, 2).join(" · ");
      return `<details class="card admin-card lifecycle-card" ${openCardIds.has(item.id) ? "open" : ""} data-id="${html(item.id)}">
        <summary class="lifecycle-summary-row">
          <div><h2>${html(item.label)}</h2><small>${html(item.group)} · ${html(item.management)}</small></div>
          <span class="lifecycle-summary is-${html(item.strategy || "native")}">${html(item.strategy_label || "原生管理")} · ${item.editable ? "可设置" : "只读"}</span>
          <small class="lifecycle-quick">${html(keyValues || item.schedule || "详细设置")}</small>
        </summary>
        <div class="lifecycle-detail-content">
        <p class="lifecycle-strategy-detail">${html(item.strategy_detail || "")}</p>
        <div class="lifecycle-metadata">
          <span><small>执行</small><b>${html(item.schedule || "—")}</b></span>
          <span><small>当前对象</small><b>${item.item_count == null ? "—" : html(item.item_count)}</b></span>
        </div>
        <code class="lifecycle-path">${html(item.path || "")}</code>
        ${fields ? `<div class="lifecycle-fields">${fields}</div>` : `<p class="lifecycle-native">由 ${html(item.management)} 负责轮转与淘汰，控制台不重复接管。</p>`}
        ${lastResult ? `<small class="lifecycle-result">${html(lastResult)}</small>` : ""}
        ${item.editable ? `<footer>
          <button class="button" data-save>保存</button>
          <button class="button secondary" data-reset ${overridden ? "" : "disabled"}>恢复默认</button>
        </footer>` : ""}
        </div>
      </details>`;
    }).join("") || '<div class="empty compact">暂无生命周期规则</div>';
  }

  async function refreshLifecycle() {
    try { render(await load()); }
    catch (error) {
      $("#lifecycleRules").innerHTML = `<div class="empty compact">读取失败：${html(error.message)}</div>`;
    }
  }

  const lifecycleBusyControlStates = new WeakMap();

  function setLifecycleCardBusy(card, busy) {
    if (busy) {
      const controls = [...card.querySelectorAll("button, input, select, textarea")];
      lifecycleBusyControlStates.set(card, controls.map((control) => [control, control.disabled]));
      controls.forEach((control) => { control.disabled = true; });
      card.classList.add("is-busy");
      card.setAttribute("aria-busy", "true");
      return;
    }
    for (const [control, disabled] of lifecycleBusyControlStates.get(card) || []) control.disabled = disabled;
    lifecycleBusyControlStates.delete(card);
    card.classList.remove("is-busy");
    card.removeAttribute("aria-busy");
  }

  async function save(card, onlyKey = null) {
    if (card.classList.contains("is-busy")) return;
    const patch = {};
    for (const input of card.querySelectorAll("[data-key]")) {
      const key = input.dataset.key;
      if (input.disabled || (onlyKey && key !== onlyKey)) continue;
      patch[key] = input.type === "checkbox" ? input.checked : Number(input.value);
    }
    setLifecycleCardBusy(card, true);
    try { render(await update(card.dataset.id, patch)); }
    catch (error) { onError(error.message); await refreshLifecycle(); }
    finally { setLifecycleCardBusy(card, false); }
  }

  async function reset(card) {
    if (card.classList.contains("is-busy")) return;
    if (!confirmReset("恢复此项的默认保留策略？已保存的自定义值将清除。")) return;
    setLifecycleCardBusy(card, true);
    try { render(await resetRule(card.dataset.id)); }
    catch (error) { onError(error.message); }
    finally { setLifecycleCardBusy(card, false); }
  }

  const click = (event) => {
    const card = event.target.closest(".lifecycle-card");
    if (!card) return;
    if (event.target.closest("[data-save]")) save(card);
    if (event.target.closest("[data-reset]")) reset(card);
  };
  const change = (event) => {
    const input = event.target.closest('input[type="checkbox"][data-key]');
    const card = input?.closest(".lifecycle-card");
    if (input && card) save(card, input.dataset.key);
  };
  const rules = $("#lifecycleRules");
  rules.addEventListener("click", click);
  rules.addEventListener("change", change);
  return { refresh: refreshLifecycle, dispose() { rules.removeEventListener("click", click); rules.removeEventListener("change", change); } };
}
