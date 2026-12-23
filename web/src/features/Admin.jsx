import React, { useEffect, useState } from "react";
import { useApp, useResource } from "../lib/state";
import { instance } from "../config/instance";
import { projects } from "../config/site";
import { api, date, num, route, NAVIGATION_EVENT } from "../lib/api";
import { Button, Empty, Modal, PageNav, PageShell, Status, Tabs } from "../components/ui";

const roles = { user: "成员", admin: "管理员" };
const SYSTEM_SECTIONS = [
  ["site", "用户与内容"],
  ["insights", "运营数据"],
];

// Keep historical news audit labels readable after the old Super Agent news product was retired.
const actions = {
  "account.register": "账号注册",
  "news.source.auto-retire": "自动停用资讯来源",
  "posts.hide": "隐藏动态",
  "comments.hide": "隐藏评论",
  "account.permissions": "修改账号权限",
  "account.family": "变更家人标注",
  "capacity.update": "调整同时使用人数",
  "mail.send": "发送站内邮件",
  "bond.end": "解除关系",
  "news.source.create": "添加资讯来源",
  "news.source.update": "修改资讯来源",
  "news.source.poll": "手动轮询来源",
  "news.ai.process": "处理资讯摘要",
  "news.score.profile": "调整评分权重",
  "news.score.retry": "重试评分失败条目",
  "news.score.recompute": "按当前权重重算综合分",
  "news.ai.vision-backfill": "复核历史资讯封面",
  "news.workflow.update": "调整领域规则",
  "news.discovery.run": "扫描候选资讯来源",
  "news.discovery.submit": "提交候选资讯来源",
  "news.source.verify-candidate": "验证候选来源",
  "news.source.auto-verify": "自动验证候选来源",
  "news.source.reject-candidate": "忽略候选来源",
  "news.source.auto-prune-detail": "自动清理详情页候选",
  "news.source-hint.ignore": "忽略信源线索",
  "news.source-hint.promote": "线索加入候选来源",
};

function normalizedAdminTab() {
  const raw = new URLSearchParams(location.search).get("tab");
  const legacy = { overview: "site", operations: "insights", users: "site", content: "site", governance: "site" };
  const candidate = legacy[raw] || raw;
  return SYSTEM_SECTIONS.some(([id]) => id === candidate) ? candidate : SYSTEM_SECTIONS[0][0];
}

export default function Admin() {
  const { session, notify } = useApp();
  const [tab, setTab] = useState(normalizedAdminTab);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [recipient, setRecipient] = useState(null);
  const activeTab = SYSTEM_SECTIONS.some(([id]) => id === tab) ? tab : SYSTEM_SECTIONS[0][0];

  useEffect(() => {
    const restore = () => setTab(normalizedAdminTab());
    restore();
    window.addEventListener("popstate", restore);
    window.addEventListener(NAVIGATION_EVENT, restore);
    return () => {
      window.removeEventListener("popstate", restore);
      window.removeEventListener(NAVIGATION_EVENT, restore);
    };
  }, []);

  function selectTab(next) {
    setTab(next);
    const params = new URLSearchParams(location.search);
    if (next === SYSTEM_SECTIONS[0][0]) params.delete("tab");
    else params.set("tab", next);
    const search = params.toString();
    route(location.pathname + (search ? "?" + search : ""));
  }

  async function mutate(path, method, body) {
    if (busy) return false;
    setBusy(true);
    try {
      await api("/api/admin/" + path, { method, body });
      setVersion((value) => value + 1);
      notify("已保存");
      return true;
    } catch (error) {
      notify(error.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (instance.forumOrigin === location.origin)
    return <PageShell title="站点管理" className="admin-page"><Empty>公共社区不提供站主管理接口。<a href={new URL("/admin", instance.publicOrigin).href}>前往站主管理</a></Empty></PageShell>;
  if (session?.role !== "admin") {
    return <PageShell title="站点管理" className="admin-page"><Empty>此页面仅向管理员开放。</Empty></PageShell>;
  }

  return (
    <PageShell title="站点管理" className="admin-page">
      <PageNav className="admin-nav">
        <Tabs items={SYSTEM_SECTIONS} value={activeTab} onChange={selectTab} label="站点管理页面" />
      </PageNav>
      <div className="admin-workspace page-start">
        {activeTab === "site" ? (
          <Governance
            version={version}
            busy={busy}
            mutate={mutate}
            session={session}
            setRecipient={setRecipient}
          />
        ) : (
          <Insights version={version} />
        )}
      </div>
      {recipient && <ComposeLetter recipient={recipient} onClose={() => setRecipient(null)} />}
    </PageShell>
  );
}

function CombinedStatus({ states }) {
  return (
    <Status
      loading={states.some((state) => state.loading)}
      error={states.map((state) => state.error).find(Boolean)}
    />
  );
}

function OpsState({ state = "neutral", children }) {
  return <span className={"ops-state " + state}>{children}</span>;
}

function Insights({ version }) {
  const state = useResource("/api/admin/insights", version);
  const data = state.data;
  const noResultRate = Number(data?.summary?.no_result_rate_7d);
  const rows = (items, empty = "尚无数据", name = item => item.id || item.query || item.name || "—") =>
    items?.length ? (
      <div className="operations-provider-list">
        {items.map((item, index) => (
          <div key={(item.id || item.query || item.name || index) + "-" + index}>
            <span><strong>{name(item)}</strong></span>
            <span className="operations-provider-counts"><em>{num(item.count)} 次</em></span>
          </div>
        ))}
      </div>
    ) : <p className="muted">{empty}</p>;

  return (
    <div className="admin-panel operations-center">
      <Status {...state} />
      {data && (
        <>
          <div className="operations-metrics">
            <div><small>7 天事件</small><strong>{num(data.summary?.events_7d)}</strong><OpsState state="neutral">24h {num(data.summary?.events_24h)}</OpsState></div>
            <div><small>7 天活跃用户</small><strong>{num(data.summary?.active_users_7d)}</strong><OpsState state="neutral">24h {num(data.summary?.active_users_24h)}</OpsState></div>
            <div><small>7 天搜索</small><strong>{num(data.summary?.searches_7d)}</strong><OpsState state="neutral">无结果 {num(data.summary?.no_result_7d)}</OpsState></div>
            <div><small>无结果率</small><strong>{Number.isFinite(noResultRate) ? (noResultRate * 100).toFixed(1) + "%" : "—"}</strong><OpsState state={noResultRate > 0.25 ? "warning" : "ok"}>资源覆盖反馈</OpsState></div>
          </div>
          <div className="operations-grid">
            <section className="admin-card operations-card">
              <header><div><h2>工具 / 项目</h2><p className="muted">最近 7 天项目实际打开次数。</p></div></header>
              {rows(data.top_projects_7d, "尚无数据", item => projects.find(project => project.id === item.id)?.name || item.name || item.id || "—")}
            </section>
            <section className="admin-card operations-card">
              <header><div><h2>搜索需求</h2><p className="muted">最近 7 天高频查询。</p></div></header>
              {rows(data.top_searches_7d)}
            </section>
            <section className="admin-card operations-card">
              <header><div><h2>资源缺口</h2><p className="muted">有搜索需求但没有结果的查询。</p></div></header>
              {rows(data.no_result_queries_7d, "暂未发现无结果查询")}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function Governance({ version, busy, mutate, session, setRecipient }) {
  const [view, setView] = useState("users");
  const audit = useResource(view === "audit" ? "/api/admin/audit" : null, version);
  return (
    <div className="admin-panel governance-center">
      <div className="governance-toolbar">
        <Tabs
          items={[
            ["users", "成员管理"],
            ["content", "内容审核"],
            ["audit", "操作审计"],
          ]}
          value={view}
          onChange={setView}
          label="站点管理"
        />
      </div>
      {view === "users" ? (
        <div className="admin-guest-workspace">
          <GuestRetention version={version} busy={busy} mutate={mutate} />
          <Users
          version={version}
          busy={busy}
          mutate={mutate}
          session={session}
          setRecipient={setRecipient}
          />
        </div>
      ) : view === "content" ? (
        <Content version={version} busy={busy} mutate={mutate} />
      ) : (
        <AuditTrail state={audit} />
      )}
    </div>
  );
}


function AuditTrail({ state }) {
  return (
    <section className="admin-card admin-audit-card governance-audit">
      <Status {...state} />
      <div className="admin-audit-list">
        {state.data?.map((item) => (
          <div key={item.id}>
            <span>
              <strong>{actions[item.action] || item.action}</strong>
              <small>{item.username || "系统"}</small>
            </span>
            <time>{date(item.created_at)}</time>
          </div>
        ))}
        {!state.loading && !state.error && !state.data?.length && <Empty>暂无管理操作。</Empty>}
      </div>
    </section>
  );
}

function GuestRetention({ version, busy, mutate }) {
  const policy = useResource("/api/admin/guest-policy", version);
  const [days, setDays] = useState("180");
  useEffect(() => {
    if (policy.data?.retention_days) setDays(String(policy.data.retention_days));
  }, [policy.data?.retention_days]);
  return (
    <section className="admin-card admin-guest-policy">
      <header><div><h2>游客数据保留</h2><p className="muted">临时身份与科研记录在最后使用后自动清理，不影响正式账号。</p></div></header>
      <Status {...policy} />
      <form onSubmit={(event) => { event.preventDefault(); mutate("guest-policy", "PUT", {retention_days:Number(days)}); }}>
        <label htmlFor="guest-retention-days">未活动自动清理（天）</label>
        <input id="guest-retention-days" type="number" min="1" max="3650" step="1" value={days} onChange={event => setDays(event.target.value)} required />
        <Button disabled={busy || policy.loading || Boolean(policy.error) || !policy.data}>保存</Button>
        <span className="admin-guest-pill">当前游客 {num(policy.data?.active_guests)} 位</span>
      </form>
    </section>
  );
}

function Users({ version, busy, mutate, session, setRecipient }) {
  const state = useResource("/api/admin/users", version);
  return (
    <div className="admin-panel admin-users admin-card">
      <Status {...state} />
      {state.data && <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>用户</th>
              <th>身份</th>
              <th>状态</th>
              <th>内容</th>
              <th>加入时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {state.data?.map((user) => (
              <tr key={user.id}>
                <td data-label="用户"><a href={"/people/" + user.id}>{user.username}</a></td>
                <td data-label="身份">{user.is_guest ? "游客" : roles[user.role]}{user.is_family ? " · 家人" : ""}</td>
                <td data-label="状态">{user.disabled ? "已停用" : "正常"}</td>
                <td data-label="内容">{user.post_count} 动态 / {user.comment_count} 评论</td>
                <td data-label="加入时间">{date(user.created_at)}</td>
                <td data-label="操作">
                  <div className="actions">
                    <Button secondary disabled={busy || Boolean(user.disabled) || Boolean(user.is_guest)} onClick={() => setRecipient(user)}>
                      站内邮件
                    </Button>
                    {!user.is_guest && (
                      <Button
                        secondary
                        disabled={busy}
                        onClick={() => {
                          const nextFamily = user.is_family ? 0 : 1;
                          if (confirm((nextFamily ? "将 " : "取消 ") + user.username + (nextFamily ? " 标注为家人（可自动登录家庭空间与相册）？" : " 的家人标注？")))
                            mutate("users/" + user.id, "PUT", { is_family: nextFamily });
                        }}
                      >
                        {user.is_family ? "取消家人" : "标为家人"}
                      </Button>
                    )}
                    {user.id !== session.id && !user.is_guest && (
                      <>
                        <Button
                          secondary
                          disabled={busy}
                          onClick={() => {
                            if (confirm((user.disabled ? "恢复" : "停用") + "账号 " + user.username + "？"))
                              mutate("users/" + user.id, "PUT", { disabled: user.disabled ? 0 : 1 });
                          }}
                        >
                          {user.disabled ? "恢复账号" : "停用"}
                        </Button>
                        <Button
                          secondary
                          disabled={busy}
                          onClick={() => {
                            const role = user.role === "admin" ? "user" : "admin";
                            if (confirm("将 " + user.username + " 的身份改为" + roles[role] + "？"))
                              mutate("users/" + user.id, "PUT", { role });
                          }}
                        >
                          {user.role === "admin" ? "撤销管理" : "设为管理"}
                        </Button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>}
      {!state.loading && !state.error && !state.data?.length && <Empty>暂无成员。</Empty>}
    </div>
  );
}

function Content({ version, busy, mutate }) {
  const posts = useResource("/api/admin/posts", version);
  const comments = useResource("/api/admin/comments", version);
  return (
    <div className="admin-panel admin-content">
      <CombinedStatus states={[posts, comments]} />
      <div className="admin-content-grid">
        <ContentList title="动态" type="posts" items={posts.data} busy={busy} mutate={mutate} />
        <ContentList title="评论" type="comments" items={comments.data} busy={busy} mutate={mutate} />
      </div>
    </div>
  );
}

function ContentList({ title, type, items = [], busy, mutate }) {
  const rows = items || [];
  return (
    <section className="admin-card admin-content-list">
      <header>
        <h2>{title}</h2>
        <span>{rows.length}</span>
      </header>
      <div>
        {rows.map((item) => (
          <article className="admin-content-item" key={item.id}>
            <div>
              <p><strong>{item.username}</strong><small> · {date(item.created_at)}</small></p>
              {item.title && <h3>{item.title}</h3>}
              <p className="preserve-text">{item.content}</p>
              <a href={"/post/" + (item.post_id || item.id)}>查看上下文</a>
            </div>
            <Button
              secondary
              disabled={busy}
              onClick={() => {
                if (confirm("隐藏这条" + (type === "posts" ? "动态" : "评论") + "？操作将记录在管理日志中。"))
                  mutate(type + "/" + item.id, "DELETE");
              }}
            >
              隐藏
            </Button>
          </article>
        ))}
        {!rows.length && <Empty>没有待查看的内容。</Empty>}
      </div>
    </section>
  );
}

function ComposeLetter({ recipient, onClose }) {
  const { notify } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    const reward = Number(values.get("reward"));
    if (!confirm("向 " + recipient.username + " 发送此站内邮件" + (reward ? "，附带 " + reward + " 狗狗币" : "") + "？")) return;
    setBusy(true);
    setError("");
    try {
      await api("/api/admin/mail", {
        method: "POST",
        body: {
          recipient_user_id: recipient.id,
          subject: values.get("subject"),
          body: values.get("body"),
          reward_amount: reward,
        },
      });
      notify("站内邮件已发送");
      onClose();
    } catch (caught) {
      setError(caught.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={"站内邮件 · " + recipient.username} onClose={onClose}>
      <form onSubmit={submit}>
        <label>主题<input name="subject" required maxLength={100} /></label>
        <label>正文<textarea name="body" required rows={7} maxLength={5000} /></label>
        <label>附带狗狗币<input name="reward" type="number" min={0} max={1000} step={1} defaultValue={0} /></label>
        <p className="muted">奖励由收件人领取，每封邮件仅能领取一次。</p>
        {error && <p className="error">{error}</p>}
        <Button disabled={busy}>发送邮件</Button>
      </form>
    </Modal>
  );
}
