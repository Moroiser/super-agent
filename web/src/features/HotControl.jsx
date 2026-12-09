import React, { useState } from "react";
import { api, date, formatInterval, num } from "../lib/api";
import { useApp, useResource } from "../lib/state";
import { Button, Empty, PageSection, PageShell, Status } from "../components/ui";
import { verticalById } from "../../../shared/verticals.js";

const STATUS = {
  candidate: ["候选", "neutral"],
  ready: ["已验证", "ok"],
  synced: ["已同步", "ok"],
  failed: ["异常", "danger"],
  suppressed: ["已忽略", "neutral"],
  needs_adapter: ["需适配", "neutral"],
};

function State({ value }) {
  const [label, tone] = STATUS[value] || [value || "未知", "neutral"];
  return <span className={`ops-state ${tone}`}>{label}</span>;
}

export default function HotControl({ fieldId }) {
  const { session } = useApp();
  if (session?.role !== "admin") return <Empty>此页面仅向管理员开放。</Empty>;
  return <HotControlAdmin fieldId={fieldId} />;
}

function HotControlAdmin({ fieldId }) {
  const { notify } = useApp();
  const vertical = verticalById(fieldId);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(0);
  const local = useResource(`/api/admin/hot-control/${fieldId}`, version);
  const remote = useResource(`/api/admin/hot-control/${fieldId}/remote`, version);

  async function mutate(candidateId, action) {
    if (busy) return;
    setBusy(candidateId);
    try {
      await api(`/api/admin/hot-control/${fieldId}/candidates/${candidateId}/${action}`, { method: "POST" });
      setVersion((value) => value + 1);
      notify(action === "sync" ? "已同步到 HOT" : "AIHOT 原生预览验证完成");
    } catch (error) {
      notify(error.message);
    } finally {
      setBusy(0);
    }
  }

  async function runFlywheel() {
    if (busy) return;
    setBusy(-1);
    try {
      await api(`/api/admin/hot-control/${fieldId}/run`, { method: "POST" });
      setVersion((value) => value + 1);
      notify("信源飞轮运行完成");
    } catch (error) {
      notify(error.message);
    } finally {
      setBusy(0);
    }
  }

  const data = local.data;
  const target = data?.target;
  const worker = data?.worker;
  const counts = data?.counts || { candidates: 0, suppressed: 0, needsAdapter: 0, ready: 0, synced: 0, failed: 0 };
  const rows = data?.rows || [];
  const totals = remote.data?.totals;

  return (
    <PageShell
      title={`${vertical?.label || fieldId}飞轮后台`}
      description="只负责发现、验证和同步新信源；HOT 的正式信源、内容、运行与模型继续由 AIHOT 原生后台管理。"
      className="hot-control-page"
      actions={target ? (
        <div className="hot-control-actions">
          <Button secondary disabled={busy === -1} onClick={runFlywheel}>立即运行飞轮</Button>
          <a className="button secondary" href={target.adminUrl}>打开 HOT 后台</a>
        </div>
      ) : null}
    >
      <div className="hot-control page-start">
        <Status loading={local.loading} error={local.error} />
        {data && (
          <>
            <section className="operations-metrics" aria-label="信源飞轮状态">
              <div><small>待验证候选</small><strong>{num(counts.candidates)}</strong></div>
              <div><small>已忽略</small><strong>{num(counts.suppressed)}</strong></div>
              <div><small>需适配</small><strong>{num(counts.needsAdapter)}</strong></div>
              <div><small>验证通过</small><strong>{num(counts.ready)}</strong></div>
              <div><small>已同步 HOT</small><strong>{num(counts.synced)}</strong></div>
              <div><small>异常</small><strong>{num(counts.failed)}</strong></div>
            </section>

            <PageSection
              surface
              className="operations-card"
              title="运行与同步"
              description="确认目标、同步能力及正式 HOT 的信源概况。"
            >
                <dl className="operations-facts">
                  <div><dt>目标实例</dt><dd>{target?.label || "—"}</dd></div>
                  <div><dt>同步凭据</dt><dd><State value={target?.credentialConfigured ? "ready" : "failed"} /></dd></div>
                  <div><dt>自动运行</dt><dd>{worker ? (worker.running ? "运行中" : formatInterval(worker.interval_ms)) : "未启用"}</dd></div>
                  <div><dt>下次运行</dt><dd>{worker?.next_run_at ? date(worker.next_run_at) : "—"}</dd></div>
                  <div><dt>AIHOT 正式信源</dt><dd>{totals ? num(totals.total) : "—"}</dd></div>
                  <div><dt>AIHOT 启用信源</dt><dd>{totals ? num(totals.enabled) : "—"}</dd></div>
                </dl>
                <Status loading={remote.loading} error={remote.error} />
            </PageSection>

            <PageSection
              surface
              title="候选信源"
              description="同一来源可以累积多条独立发现证据；只有 AIHOT 原生 preview 返回可采集条目后才能同步。"
            >
              {!rows.length ? (
                <Empty>暂无候选。后续发现 Provider 会把新来源送到这里，不会直接写入 Hot。</Empty>
              ) : (
                <div className="hot-control-candidates">
                  {rows.map((row) => (
                    <article key={row.id} className="hot-control-candidate">
                      <header>
                        <div>
                          <strong>{row.payload.name}</strong>
                          <small>{row.payload.kind} · {row.sourceIdentity}</small>
                        </div>
                        <State value={row.suppressed ? "suppressed" : row.needsAdapter ? "needs_adapter" : row.status} />
                      </header>
                      <div className="hot-control-candidate-meta">
                        <span>证据 {row.provenance.length}</span>
                        {row.preview && <span>Preview {num(row.preview.count)} 条</span>}
                        {row.remoteSourceId && <span>Hot ID {row.remoteSourceId}</span>}
                        <span>更新 {date(row.updatedAt)}</span>
                      </div>
                      {row.provenance.length > 0 && (
                        <div className="operations-provider-list hot-control-provenance">
                          {row.provenance.slice(-4).reverse().map((item, index) => (
                            <div key={`${row.id}-${index}`}>
                              <span>
                                <strong>{item.provider_id}</strong>
                                <small>{item.evidence || item.evidence_url || "来源证据"}</small>
                              </span>
                              <span className="operations-provider-counts"><em>{item.observed_count} 次</em></span>
                            </div>
                          ))}
                        </div>
                      )}
                      {row.suppressionReason && <p className="operations-note">已忽略：{row.suppressionReason}</p>}
                      {row.adapterReason && <p className="operations-note">需适配：{row.adapterReason}</p>}
                      {row.lastError && !row.needsAdapter && <p className="operations-error-note">{row.lastError}</p>}
                      {row.status !== "synced" && !row.suppressed && (
                        <div className="hot-control-actions">
                          <Button secondary disabled={busy === row.id} onClick={() => mutate(row.id, "preview")}>AIHOT Preview</Button>
                          <Button disabled={row.status !== "ready" || row.needsAdapter || busy === row.id} onClick={() => mutate(row.id, "sync")}>同步到 HOT</Button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </PageSection>
          </>
        )}
      </div>
    </PageShell>
  );
}
