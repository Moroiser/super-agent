const html = (value) => String(value ?? "")
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;").replaceAll("'", "&#39;");

const roleLabel = {
  canonical:"主要入口",
  alias:"兼容地址",
  native:"原生面板",
};
const audienceLabel = {
  public:"公开",
  account:"站内账号",
  owner:"私有",
  machine:"内部",
};

function entryCard(entry) {
  const openHref = entry.login_url || entry.url;
  // Configured links are data, not executable code. Only HTTP(S) navigation
  // is supported by the portable panel; the copy action retains the URL.
  let safeHref = false;
  try { safeHref = ["https:", "http:"].includes(new URL(openHref, "https://example.invalid/").protocol); } catch {}
  const open = entry.available && entry.openable && openHref && safeHref
    ? `<a class="button entry-action" href="${html(openHref)}" target="_blank" rel="noopener noreferrer">打开</a>`
    : "";
  const copy = entry.available && entry.url
    ? `<button type="button" class="button secondary entry-action" data-copy="${html(entry.url)}">复制</button>`
    : "";
  const access = audienceLabel[entry.audience] || entry.audience;
  const role = roleLabel[entry.role] || entry.role;
  return `<article class="card admin-card entry-card">
    <header class="entry-heading">
      <h2>${html(entry.label)}</h2>
      <p>${html(entry.description || "")}</p>
    </header>
    <div class="entry-meta">
      <span class="entry-kind">${html(entry.kind)} · ${html(role)}</span>
      <span class="entry-access ${entry.audience === "owner" ? "is-owner" : ""}">${html(access)}</span>
    </div>
    <code class="entry-url">${html(entry.available ? (entry.url || "—") : `待启用：${entry.url || "—"}`)}</code>
    <footer class="entry-card-actions">
      ${open}${copy}
    </footer>
  </article>`;
}

export function renderEntrypointsHtml(data) {
  const groups = new Map();
  for (const entry of data.entries || []) {
    if (!groups.has(entry.group)) groups.set(entry.group, []);
    groups.get(entry.group).push(entry);
  }
  return [...groups.entries()].map(([group, entries]) => `
    <section class="entry-group">
      <h2>${html(group)}</h2>
      <div class="entry-grid">${entries.map(entryCard).join("")}</div>
    </section>`
  ).join("") || '<div class="empty compact">暂无入口</div>';
}

// The instance owns its API, authentication and navigation refresh policy.
export function attachEntrypoints(root, load, {
  clipboard = globalThis.navigator?.clipboard,
  onCopyError = value => globalThis.alert?.(value),
} = {}) {
  async function refresh() {
    try { root.innerHTML = renderEntrypointsHtml(await load()); }
    catch (error) { root.innerHTML = '<div class="empty compact">读取失败：' + html(error.message) + '</div>'; }
  }
  async function copy(event) {
    const button = event.target.closest("[data-copy]");
    if (!button) return;
    try {
      await clipboard.writeText(button.dataset.copy);
      const old = button.textContent;
      button.textContent = "已复制";
      setTimeout(() => { button.textContent = old; }, 1200);
    } catch { onCopyError(button.dataset.copy); }
  }
  root.addEventListener("click", copy);
  return {refresh, dispose: () => root.removeEventListener("click", copy)};
}
