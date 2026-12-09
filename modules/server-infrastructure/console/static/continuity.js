export const CONTINUITY_LABELS_EN = Object.freeze({
  summary: ({ open, alerts, done }) =>
    `${open} active · ${alerts} worktree ${alerts === 1 ? "alert" : "alerts"} · ${done} recent done`,
  cleanWorktrees: "All registered worktrees clean",
  dirtyWorktree: "Dirty worktree",
  noOpen: "No active handoffs — ready for the next scoped task.",
  active: "ACTIVE",
  paused: "PAUSED",
  done: "DONE",
  recentHeading: "Recent Completed Handoffs",
  openHeading: "Active & Paused Leases",
  commit: "commit",
  rev: "rev",
});

export const CONTINUITY_LABELS_ZH = Object.freeze({
  summary: ({ open, alerts, done }) =>
    `${open} 进行中 · ${alerts} 脏工作树告警 · ${done} 近期已完成`,
  cleanWorktrees: "所有登记工作树均干净",
  dirtyWorktree: "存在未提交工作树",
  noOpen: "当前无进行中的交接单，可随时开启新任务。",
  active: "进行中",
  paused: "已暂停",
  done: "已完成",
  recentHeading: "近期已完成交接单",
  openHeading: "当前活跃 / 暂停租约",
  commit: "提交",
  rev: "修订",
});

function stateClass(state) {
  if (state === "active") return "state-active";
  if (state === "paused") return "state-paused";
  return "state-done";
}

function stateLabel(state, labels) {
  if (state === "active") return labels.active;
  if (state === "paused") return labels.paused;
  return labels.done;
}

function renderCard(item, { html, when, labels }) {
  const sha = item.commit ? String(item.commit).slice(0, 7) : "";
  const via = String(item.via || "ssh").toUpperCase();
  const wt = item.worktree?.branch ? `<span class="meta-chip">${html(item.worktree.branch)}</span>` : "";
  const commitChip = sha ? `<span class="meta-chip mono">${html(labels.commit)} ${html(sha)}</span>` : "";
  return `<article class="handoff-card ${stateClass(item.state)}">
    <div class="handoff-head">
      <div class="handoff-title">
        <span class="state-pill ${stateClass(item.state)}">${html(stateLabel(item.state, labels))}</span>
        <strong>${html(item.project)} / ${html(item.scope || "all")}</strong>
        <code class="handoff-id">${html(item.id)}</code>
      </div>
      <div class="handoff-meta">
        <span class="via-pill">${html(via)}</span>
        <span class="meta-chip mono">${html(labels.rev)} #${html(item.revision ?? 1)}</span>
        ${commitChip}
        ${wt}
      </div>
    </div>
    <p class="handoff-note">${html(item.note || "")}</p>
    <div class="handoff-foot">
      <span>${html(item.actor || "operator")}</span>
      <span>${html(when ? when(item.updated_at || item.started_at || "") : String(item.updated_at || ""))}</span>
    </div>
  </article>`;
}

export function renderContinuity({
  snapshot,
  $,
  html,
  when,
  labels = CONTINUITY_LABELS_EN,
}) {
  const open = Array.isArray(snapshot?.open) ? snapshot.open : [];
  const recent = Array.isArray(snapshot?.recent_done) ? snapshot.recent_done : [];
  const alerts = Array.isArray(snapshot?.worktree_alerts) ? snapshot.worktree_alerts : [];

  const summaryNode = $("#continuitySummary");
  if (summaryNode) {
    summaryNode.textContent = labels.summary({
      open: open.length,
      alerts: alerts.length,
      done: recent.length,
    });
  }

  const alertNode = $("#continuityAlerts");
  if (alertNode) {
    if (!alerts.length) {
      alertNode.innerHTML = `<div class="alert-strip ok">${html(labels.cleanWorktrees)}</div>`;
    } else {
      alertNode.innerHTML = alerts
        .map(
          (a) =>
            `<div class="alert-strip warn"><strong>${html(labels.dirtyWorktree)}:</strong> <code>${html(a.path || a.project || "")}</code> ${html(a.summary || "")}</div>`,
        )
        .join("");
    }
  }

  const listNode = $("#continuityList");
  if (listNode) {
    const parts = [];
    if (open.length) {
      parts.push(`<div class="handoff-group-title">${html(labels.openHeading)}</div>`);
      parts.push(...open.map((item) => renderCard(item, { html, when, labels })));
    } else {
      parts.push(`<div class="empty-strip">${html(labels.noOpen)}</div>`);
    }
    if (recent.length) {
      parts.push(`<div class="handoff-group-title">${html(labels.recentHeading)}</div>`);
      parts.push(...recent.slice(0, 4).map((item) => renderCard(item, { html, when, labels })));
    }
    listNode.innerHTML = parts.join("");
  }
}
