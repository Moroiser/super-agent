import React, { useEffect, useState } from "react";
import { ArrowUpRight, Award, Coins, Crown, Flame, Gem, Gift, Heart, Sparkles, Star } from "lucide-react";
import { api, date, num, route } from "../lib/api";
import { useApp, useResource } from "../lib/state";
import {
  AuthGate,
  Avatar,
  Button,
  Empty,
  PageNav,
  PageSection,
  PageShell,
  Status,
  Tabs,
} from "../components/ui";
import { PostCard } from "./Feed";
import { projects } from "../config/site";
import Masonry from "../components/Masonry";

const ledgerNames = {
  welcome: "注册积分",
  gift: "赠送礼物",
  mail_reward: "邮件奖励",
  mail_reward_claim: "邮件奖励",
  project_ranked_entry: "项目入场",
  gift_rose: "赠送玫瑰",
  project_slot_purchase: "项目服务",
  monthly_benefit: "月度福利",
};
export default function Account({ tab = "wallet" }) {
  const { session } = useApp();
  const activeTab = ["wallet", "saves", "records", "relations", "settings"].includes(tab)
    ? tab
    : tab === "services"
      ? "records"
      : "wallet";
  const tabs = [
    ["wallet", "狗狗币"],
    ["saves", "收藏"],
    ["records", "使用记录"],
    ["relations", "关系"],
    ["settings", "账号与安全"],
  ];
  return (
    <PageShell
      title="个人中心"
      description={session?.token ? session.username : undefined}
      className="account-page"
    >
      {session?.token && (
        <PageNav>
          <Tabs items={tabs} value={activeTab} onChange={(v) => route("/account?tab=" + v)} />
        </PageNav>
      )}
      <div className="page-start">
        <AuthGate key={session?.id}>
        {activeTab === "wallet" ? (
          <Wallet />
        ) : activeTab === "relations" ? (
          <Relations />
        ) : activeTab === "settings" ? (
          <Settings />
        ) : activeTab === "records" ? (
          <ProjectRecords />
        ) : (
          <Saved />
        )}
        </AuthGate>
      </div>
    </PageShell>
  );
}

const storeTabs = [
  ["gifts", "亲密礼物"],
  ["souvenirs", "纪念品"],
];

export function Store({ tab = "gifts" }) {
  const { session } = useApp();
  const activeTab = storeTabs.some(([id]) => id === tab) ? tab : "gifts";
  return (
    <PageShell title="狗狗币商店" className="store-page" showHead={!session?.token}>
      <AuthGate key={session?.id}>
        <StoreContent activeTab={activeTab} />
      </AuthGate>
    </PageShell>
  );
}

function storeGiftVisual(id, product, index) {
  const name = String(product?.name || id || "");
  const cost = Number(product?.coin_cost || 0);
  if (/皇冠|冠|王|尊/.test(name) || cost >= 200) return { Icon: Crown, tone: "gold", tier: "臻选礼遇" };
  if (/钻|宝石|星钻/.test(name) || cost >= 100) return { Icon: Gem, tone: "indigo", tier: "璀璨好礼" };
  if (/玫瑰|花|心|爱|糖/.test(name)) return { Icon: Heart, tone: "rose", tier: "心动礼物" };
  if (/火|燃|火箭|灯/.test(name)) return { Icon: Flame, tone: "amber", tier: "人气热礼" };
  if (product?.category === "souvenirs") return { Icon: Award, tone: "sky", tier: "限定纪念" };
  const palette = [
    { Icon: Gift, tone: "cobalt", tier: "精选礼物" },
    { Icon: Sparkles, tone: "violet", tier: "闪耀礼遇" },
    { Icon: Star, tone: "amber", tier: "星光好礼" },
  ];
  return palette[index % palette.length];
}

function StoreContent({ activeTab }) {
  const state = useResource("/api/store");
  const allProducts = Object.values(state.data?.products || {});
  return (
    <>
      <section className="store-hero" aria-label="狗狗币商店概览">
        <div className="store-hero-copy">
          <h2>挑选送给好友的礼物</h2>
          <p>使用站内狗狗币兑换。赠送亲密礼物可提升双方亲密值。</p>
        </div>
        <div className="store-hero-wallet">
          <div className="store-wallet-label">
            <Coins size={15} aria-hidden="true" />
            <span>当前可用余额</span>
          </div>
          <output className="store-balance studio-readout" aria-label="狗狗币余额">
            {state.data ? `${num(state.data.balance)} 狗狗币` : "读取中…"}
          </output>
          <div className="store-wallet-foot">
            <span>在售礼遇 {allProducts.length} 款</span>
            <a
              href="/account"
              onClick={(event) => {
                event.preventDefault();
                route("/account");
              }}
            >
              钱包明细 <ArrowUpRight size={13} aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>
      <PageNav className="store-nav">
        <Tabs
          items={storeTabs}
          value={activeTab}
          onChange={(value) => route("/store?tab=" + value)}
          label="商店分类"
        />
      </PageNav>
      <Storefront state={state} category={activeTab} />
    </>
  );
}
// Keep the same values in the comparison table and narrow-screen reading list.
// The inactive representation is hidden from both display and accessibility tree.
function RecordTable({ label, columns, rows, primaryColumn }) {
  return (
    <>
      <div className="table-scroll">
        <table aria-label={label}>
          <thead><tr>{columns.map(column => <th scope="col" key={column}>{column}</th>)}</tr></thead>
          <tbody>
            {rows.map(row => <tr key={row.id}>{row.values.map((value, index) => <td key={columns[index]}>{value}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
      <ul className="record-list" aria-label={label}>
        {rows.map(row => (
          <li key={row.id}>
            <strong>{row.values[primaryColumn]}</strong>
            <dl>
              {columns.map((column, index) => index === primaryColumn ? null : (
                <React.Fragment key={column}><dt>{column}</dt><dd>{row.values[index]}</dd></React.Fragment>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}

function ProjectRecords() {
  const state = useResource("/api/me/project-records");
  const legacy = useResource("/api/me/legacy-slots");
  const names = {
    "example-app": "Example Standalone App",
    "example-tool": "Example Native Workbench",
  };
  const projectName = (id) => projects.find((project) => project.id === id)?.name || projectDisplayNames[id] || names[id] || id;
  const kinds = {
    visit: "进入项目",
    "game-record": "比赛记录",
    "history-record": "历史记录",
    "analysis-query": "查询记录",
    "analysis-task": "分析任务",
    operation: "操作记录",
  };
  return (
    <section className="panel account-records account-surface">
      <Status {...state} />
      {Boolean(state.data?.length) && (
        <RecordTable label="使用记录" columns={["时间", "项目", "记录", "类型"]} primaryColumn={1}
          rows={state.data.map(r => ({
            id:r.id, values:[date(r.created_at), projectName(r.service),
              r.kind === "visit" && r.title === "进入 " + r.service ? "进入 " + projectName(r.service) : r.title || "历史记录",
              kinds[r.kind] || "项目记录"]
          }))} />
      )}
      {!state.loading && !state.error && !state.data?.length && (
        <Empty>还没有使用记录。进入项目后会自动记录。</Empty>
      )}
      {Boolean(legacy.data?.length) && (
        <div className="legacy-records">
          <h3 className="section-card-title">旧站服务记录</h3>
          <p className="muted">迁移保留的原账号起止日期，仅本人可见。</p>
          {legacy.data.map((item) => (
            <div className="service-row" key={item.id}>
              <span>{date(item.starts_at)} — {date(item.expires_at)}</span>
              <small>{new Date(item.expires_at) > new Date() ? "有效期内" : "已到期"}</small>
            </div>
          ))}
        </div>
      )}
      <Status {...legacy} />
    </section>
  );
}
function Wallet() {
  const state = useResource("/api/wallet");
  return (
    <section className="panel wallet-page account-surface">
      <Status {...state} />
      {state.data && (
        <div className="wallet-layout">
          <div className="wallet-summary">
            <div className="wallet-summary-main">
              <span className="wallet-label">
                <Coins size={14} aria-hidden="true" />
                <span>当前余额</span>
              </span>
              <div className="balance">
                <strong>{num(state.data.balance)}</strong>
                <small>狗狗币 · 站内积分</small>
              </div>
              <p className="muted">
                用于站内礼物与互动，原账号余额与历史流水均已迁移对账。
              </p>
            </div>
            <a
              className="studio-button wallet-store-link"
              href="/store"
              onClick={(event) => {
                event.preventDefault();
                route("/store");
              }}
            >
              <Gift size={15} aria-hidden="true" />
              <span>前往礼遇商店</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
          <div className="wallet-ledger">
            <h3 className="section-card-title">账本记录</h3>
            {Boolean(state.data.transactions?.length) && (
              <RecordTable label="账本记录" columns={["日期", "事项", "变动", "余额"]} primaryColumn={1}
                rows={state.data.transactions.map(t => ({
                  id:t.id, values:[
                    date(t.created_at),
                    ledgerNames[t.transaction_type] || "历史记录 · " + t.transaction_type,
                    <span className={t.amount > 0 ? "ledger-delta is-pos" : "ledger-delta is-neg"}>
                      {(t.amount > 0 ? "+" : "") + num(t.amount)}
                    </span>,
                    <span className="ledger-balance">{num(t.balance_after)}</span>,
                  ]
                }))} />
            )}
            {!state.data.transactions?.length && <Empty>暂无账本记录。</Empty>}
          </div>
        </div>
      )}
    </section>
  );
}
function Storefront({ state, category }) {
  const products = Object.entries(state.data?.products || {}).filter(
    ([, product]) => (product.category || "gifts") === category,
  );
  return (
    <section className="panel storefront studio-surface">
      <Status {...state} />
      <div className="store-products" data-count={products.length}>
        {products.map(([id, product], index) => {
          const { Icon, tone, tier } = storeGiftVisual(id, product, index);
          return (
            <article className="store-product studio-card" key={id} data-tone={tone}>
              <div className={`store-product-stage tone-${tone}`} aria-hidden="true">
                <span className="store-tier-pill">{tier}</span>
                <span className="store-product-emblem">
                  <Icon size={30} strokeWidth={1.7} />
                </span>
                <span className="store-affection-pill">亲密值 +{product.affection_value}</span>
              </div>
              <div className="store-product-body">
                <h3>{product.name}</h3>
                <p className="store-product-desc">赠予好友即时送达，双方亲密值同步 +{product.affection_value}</p>
              </div>
              <div className="store-product-foot">
                <p className="store-price">
                  <Coins size={15} aria-hidden="true" />
                  <strong>{num(product.coin_cost)}</strong>
                  <span>狗狗币</span>
                </p>
                <a
                  className="studio-button studio-button--neutral store-product-action"
                  href="/messages?tab=friends"
                  onClick={(event) => {
                    event.preventDefault();
                    route("/messages?tab=friends");
                  }}
                >
                  <span>赠送好友</span>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              </div>
            </article>
          );
        })}
      </div>
      {!state.loading && !products.length && (
        <Empty>
          {category === "souvenirs" ? "纪念品暂未上架，敬请期待。" : "亲密礼物暂未上架，敬请期待。"}
        </Empty>
      )}
    </section>
  );
}
function Saved() {
  const [version, setVersion] = useState(0);
  const postsState = useResource("/api/me/saves", version);
  const posts = postsState.data || [];
  const refresh = () => setVersion((value) => value + 1);
  return (
    <section className="account-surface account-saves">
      <Status {...postsState} />
      {Boolean(posts.length) && <Masonry>
        {posts.map((post) => (
          <PostCard key={post.id} post={post} onChange={refresh} />
        ))}
      </Masonry>}
      {!postsState.loading && !postsState.error && !posts.length && <Empty>还没有收藏的社区动态。</Empty>}
    </section>
  );
}

function Relations() {
  const { session, notify } = useApp(),
    [v, setV] = useState(0),
    [busy, setBusy] = useState(false),
    state = useResource("/api/relationships", v);
  async function act(path, method, body) {
    setBusy(true);
    try {
      await api(path, { method, body });
      setV((v) => v + 1);
      notify("关系状态已更新");
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel account-relations account-surface">
      <p className="account-intro">
        双方互相关注且亲密值达到 100 后可以申请，由对方决定是否接受。
      </p>
      <Status {...state} />
      {state.data?.accepted?.map((p) => (
        <div className="service-row" key={p.id}>
          <a className="person-row" href={"/people/" + p.user_id}>
            <Avatar user={p} size="md" />
            <span>
              <strong>{p.username}</strong>
              <small>
                {p.relationship_type === "lover" ? "恋人" : "挚友"} ·{" "}
                {date(p.created_at)}
              </small>
            </span>
          </a>
          <Button
            secondary
            disabled={busy}
            onClick={() => {
              if (confirm("确认解除这段关系？"))
                act("/api/relationships/" + p.id, "DELETE");
            }}
          >
            解除关系
          </Button>
        </div>
      ))}
      {!state.loading && !state.data?.accepted?.length && (
        <Empty>尚未建立亲密关系。</Empty>
      )}
      {state.data?.requests?.map((r) => (
        <div className="service-row" key={r.id}>
          <span>
            {r.requester_username} → {r.recipient_username} ·{" "}
            {r.relationship_type === "lover" ? "恋人" : "挚友"}
          </span>
          {r.recipient_user_id === session.id ? (
            <div className="actions">
              <Button
                disabled={busy}
                onClick={() =>
                  act(
                    "/api/relationships/requests/" + r.id + "/respond",
                    "POST",
                    { accept: true },
                  )
                }
              >
                接受
              </Button>
              <Button
                secondary
                disabled={busy}
                onClick={() =>
                  act(
                    "/api/relationships/requests/" + r.id + "/respond",
                    "POST",
                    { accept: false },
                  )
                }
              >
                婉拒
              </Button>
            </div>
          ) : (
            <small>等待对方回应</small>
          )}
        </div>
      ))}
    </section>
  );
}
function Settings() {
  const { session, save, notify } = useApp(),
    [version, setVersion] = useState(0),
    [status, setStatus] = useState(null),
    [busy, setBusy] = useState(false);
  const state = useResource("/api/presence/preferences"),
    devices = useResource("/api/me/sessions", version),
    blocks = useResource("/api/me/blocks", version);
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState("");
  useEffect(() => {
    if (!avatarFile) {
      setAvatarPreview("");
      return;
    }
    const preview = URL.createObjectURL(avatarFile);
    setAvatarPreview(preview);
    return () => URL.revokeObjectURL(preview);
  }, [avatarFile]);
  async function perform(fn) {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      setVersion((v) => v + 1);
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    await api("/api/logout", { method: "POST", body: {} });
    save(null);
    route("/");
  }
  return (
    <div className="account-settings-page account-surface">
      <div className="account-settings-grid">
        <section className="panel settings settings-profile">
        <div className="person-row">
          {avatarPreview ? (
            <img className="avatar avatar-lg" src={avatarPreview} alt="待保存的头像" />
          ) : <Avatar user={session} size="lg" />}
          <div className="settings-profile-identity">
            <h2 className="section-card-title">公开资料</h2>
            <p className="muted" aria-live="polite">{avatarPreview ? "预览 · 尚未保存" : session.username}</p>
          </div>
        </div>
        <form onSubmit={event=>{
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          perform(async ()=>{
            const result = await api("/api/me/avatar",{method:"PUT",body:data});
            save({...session,avatar:result.avatar});
            form.reset();
            setAvatarFile(null);
            notify("本社区头像已更新");
          });
        }}>
          <label>
            本社区头像
            <input
              type="file"
              name="media"
              accept="image/png,image/jpeg,image/webp"
              onChange={(event) => setAvatarFile(event.currentTarget.files?.[0] ?? null)}
              disabled={busy}
              required
            />
          </label>
          <Button disabled={busy}>保存头像</Button>
        </form>
        <form
          className="inline-field-form"
          onSubmit={(e) => {
            e.preventDefault();
            const body = Object.fromEntries(new FormData(e.currentTarget));
            perform(async () => {
              const r = await api("/api/me/profile", { method: "PUT", body });
              save({ ...session, ...r.user });
              notify("本社区昵称已更新");
            });
          }}
        >
          <label>
            本社区昵称
            <input
              name="username"
              defaultValue={session.username}
              minLength="1"
              maxLength="24"
              required
            />
          </label>
          <Button disabled={busy}>保存昵称</Button>
        </form>
        <details className="settings-disclosure">
          <summary>在线状态（可选）</summary>
        <form
          className="inline-field-form"
          onSubmit={(e) => {
            e.preventDefault();
            perform(async () => {
              await api("/api/presence/preferences", {
                method: "PUT",
                body: { status: status || state.data?.status || "online" },
              });
              notify("在线状态已更新");
            });
          }}
        >
          <label>
            向好友显示的状态
            <select
              value={status || state.data?.status || "online"}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="online">在线</option>
              <option value="busy">忙碌</option>
              <option value="hidden">隐身</option>
            </select>
          </label>
          <Button disabled={busy}>保存状态</Button>
        </form>
        </details>
      </section>
        <section className="panel settings settings-security">
        <h3 className="section-card-title">密码与设备</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget,
              body = Object.fromEntries(new FormData(form));
            perform(async () => {
              await api("/api/me/password", { method: "PUT", body });
              form.reset();
              notify("密码已更新，其他设备已退出");
            });
          }}
        >
          <label>
            当前密码
            <input
              name="current_password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          <label>
            新密码
            <input
              name="new_password"
              type="password"
              minLength="8"
              maxLength="72"
              autoComplete="new-password"
              required
            />
          </label>
          <Button disabled={busy}>修改密码</Button>
        </form>
        <details className="settings-disclosure">
          <summary>已登录设备</summary>
        <Status {...devices} />
        {devices.data?.map((d) => (
          <div className="service-row" key={d.id}>
            <span>
              <strong>{d.current ? "当前设备" : "其他设备"}</strong>
              <small className="device-name">{d.device}</small>
              <small>登录于 {date(d.created_at)}</small>
            </span>
            {!d.current && (
              <Button
                secondary
                disabled={busy}
                onClick={() =>
                  perform(async () => {
                    await api("/api/me/sessions/" + d.id, { method: "DELETE" });
                    notify("已结束设备会话");
                  })
                }
              >
                退出此设备
              </Button>
            )}
          </div>
        ))}
        </details>
        <Button secondary disabled={busy} onClick={() => perform(logout)}>
          退出当前账号
        </Button>
      </section>
        {Boolean(blocks.data?.length) && (
        <section className="panel settings settings-blocks account-settings-advanced">
        <details className="settings-disclosure">
          <summary>屏蔽名单</summary>
        {blocks.data?.map((p) => (
          <div className="service-row" key={p.id}>
            <span>{p.username}</span>
            <Button
              secondary
              disabled={busy}
              onClick={() =>
                perform(async () => {
                  await api("/api/users/" + p.id + "/block", {
                    method: "DELETE",
                  });
                  notify("已解除屏蔽");
                })
              }
            >
              解除屏蔽
            </Button>
          </div>
        ))}
        </details>
        </section>
        )}
      </div>
    </div>
  );
}
export function Person({ id }) {
  const { session, requireUser, notify } = useApp(),
    [v, setV] = useState(0),
    [busy, setBusy] = useState(false);
  const state = useResource("/api/users/" + id, v);
  const p = state.error ? null : state.data;
  const posts = useResource(p ? "/api/feed?user_id=" + id : null, v);
  async function action(path, body = {}, method = "POST") {
    requireUser(async () => {
      if (busy) return;
      setBusy(true);
      try {
        const r = await api(path, { method, body });
        if (r.conversation_id)
          route("/messages?tab=chat&id=" + r.conversation_id);
        else {
          setV((x) => x + 1);
          notify("操作已完成");
        }
      } catch (e) {
        notify(e.message);
      } finally {
        setBusy(false);
      }
    });
  }
  return (
    <PageShell
      title={p?.username || "个人主页"}
      description={
        p
          ? "加入于 " + date(p.created_at) + (p.is_online ? " · 在线" : "")
          : "查看成员公开资料与动态。"
      }
      className="person-page"
    >
      <Status {...state} />
      {p && (
        <PageSection className="person-profile">
          <div className="person-header">
            <Avatar user={p} size="xl" />
            {String(session?.id) !== String(id) && (
              <div className="actions">
                <Button
                  disabled={busy}
                  onClick={() =>
                    action(
                      "/api/users/" + id + "/follow",
                      {},
                      p.is_following ? "DELETE" : "POST",
                    )
                  }
                >
                  {p.is_following ? "取消关注" : "关注"}
                </Button>
                {p.is_friend && (
                  <>
                    <Button
                      secondary
                      disabled={busy}
                      onClick={() => action("/api/conversations/direct/" + id)}
                    >
                      私信
                    </Button>
                    <Button
                      secondary
                      disabled={busy}
                      onClick={() => {
                        if (confirm("赠送一朵玫瑰，使用 5 狗狗币，亲密值增加 5？"))
                          action("/api/users/" + id + "/gift", {
                            product: "rose",
                            confirmed_cost: 5,
                          });
                      }}
                    >
                      赠送玫瑰 · 5 币
                    </Button>
                    <Button
                      secondary
                      disabled={busy || p.affection < 100}
                      onClick={() =>
                        action("/api/relationships/" + id + "/request", {
                          relationship_type: "brother",
                        })
                      }
                    >
                      申请挚友
                    </Button>
                    <Button
                      secondary
                      disabled={busy || p.affection < 100}
                      onClick={() =>
                        action("/api/relationships/" + id + "/request", {
                          relationship_type: "lover",
                        })
                      }
                    >
                      申请恋人
                    </Button>
                  </>
                )}
                <Button
                  secondary
                  disabled={busy}
                  onClick={() => {
                    if (confirm("屏蔽后将隐藏双方内容，并阻止私信。继续？"))
                      action("/api/users/" + id + "/block");
                  }}
                >
                  屏蔽
                </Button>
              </div>
            )}
          </div>
          {String(session?.id) !== String(id) && (
            <p className="muted">
              {p.is_friend
                ? "已互相关注 · 亲密值 " + p.affection
                : "互相关注后可私信、送礼与申请关系。"}
            </p>
          )}
        </PageSection>
      )}
      {p && <PageSection title="动态" className="person-posts">
        <Status {...posts} />
        <Masonry>
          {posts.data?.map((post) => (
            <PostCard key={post.id} post={post} onChange={() => setV((x) => x + 1)} />
          ))}
        </Masonry>
        {!posts.loading && !posts.error && !posts.data?.length && <Empty>还没有公开动态。</Empty>}
      </PageSection>}
    </PageShell>
  );
}
