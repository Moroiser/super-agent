import React, { useEffect, useState } from "react";
import { Send, Plus, ArrowLeft } from "lucide-react";
import { api, date, route } from "../lib/api";
import { useApp, useResource } from "../lib/state";
import {
  AuthGate,
  Avatar,
  Button,
  Empty,
  Modal,
  PageNav,
  PageShell,
  Status,
  Tabs,
} from "../components/ui";
export default function Messages({ tab = "chat", relation = "friends", id = "" }) {
  const legacyRelation = ["friends", "following", "followers"].includes(tab) ? tab : null;
  const tabs = [
    ["chat", "会话"],
    ["contacts", "联系人"],
    ["mail", "站内邮件"],
  ];
  const activeTab = legacyRelation
    ? "contacts"
    : tabs.some(([key]) => key === tab)
      ? tab
      : "chat";
  const contactType = ["friends", "following", "followers"].includes(relation)
    ? relation
    : legacyRelation || "friends";
  return (
    <PageShell
      title="消息"
      description="会话、联系人关系与站内邮件统一在这里处理。"
      className="messages-page"
      showHead={false}
    >
      <PageNav>
        <Tabs
          items={tabs}
          value={activeTab}
          onChange={(value) =>
            route(value === "contacts" ? "/messages?tab=contacts&relation=friends" : "/messages?tab=" + value)
          }
        />
      </PageNav>
      <AuthGate>
        {activeTab === "mail" ? (
          <Mail />
        ) : activeTab === "contacts" ? (
          <Contacts type={contactType} />
        ) : (
          <Chat initialId={id} />
        )}
      </AuthGate>
    </PageShell>
  );
}

function Chat({ initialId }) {
  const { session, notify } = useApp();
  const [version, setVersion] = useState(0),
    [current, setCurrent] = useState(initialId),
    [group, setGroup] = useState(false),
    [busy, setBusy] = useState(false);
  const conversations = useResource("/api/conversations", version),
    messages = useResource(
      current ? "/api/conversations/" + current + "/messages" : null,
      version,
    );
  useEffect(() => {
    setCurrent(initialId);
  }, [initialId]);
  const lastMessage = messages.data?.at(-1)?.id;
  useEffect(() => {
    if (current && lastMessage && document.visibilityState === "visible")
      api("/api/conversations/" + current + "/read", { method: "POST" })
        .then(() => setVersion((v) => v + 1))
        .catch((e) => notify(e.message));
  }, [current, lastMessage]);
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") setVersion((v) => v + 1);
    }, 15000);
    return () => clearInterval(t);
  }, []);
  async function send(e) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    setBusy(true);
    try {
      await api("/api/conversations/" + current + "/messages", {
        method: "POST",
        body: { content: new FormData(form).get("content") },
      });
      form.reset();
      setVersion((v) => v + 1);
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  }
  const selected = conversations.data?.find(
    (c) => String(c.id) === String(current),
  );
  return (
    <div className={"chat-layout" + (current ? " has-current" : "")}>
      <aside className="chat-list">
        <header>
          <h2>会话</h2>
          <button
            className="icon"
            aria-label="创建群聊"
            onClick={() => setGroup(true)}
          >
            <Plus size={18} />
          </button>
        </header>
        <Status {...conversations} />
        {conversations.data?.map((c) => (
          <button
            key={c.id}
            className={String(c.id) === String(current) ? "selected" : ""}
            onClick={() => {
              setCurrent(c.id);
              route("/messages?tab=chat&id=" + c.id);
            }}
          >
            <Avatar user={{ ...c, username: c.display_name }} size="md" />
            <span>
              <strong>{c.display_name || "会话"}</strong>
              <small>{c.last_message || "尚无消息"}</small>
            </span>
            {Number(c.unread_count) > 0 && (
              <b className="unread">{c.unread_count}</b>
            )}
          </button>
        ))}
        {!conversations.loading && !conversations.data?.length && (
          <Empty>从好友主页发起私聊，或创建群聊。</Empty>
        )}
      </aside>
      <section className="chat-thread">
        <header>
          {current && (
            <button
              type="button"
              className="chat-back"
              aria-label="返回会话列表"
              onClick={() => {
                setCurrent(null);
                route("/messages?tab=chat");
              }}
            >
              <ArrowLeft size={17} />
              <span>会话</span>
            </button>
          )}
          <h2>{selected?.display_name || "选择一个会话"}</h2>
          <small>{selected?.type === "group" ? "群聊" : "私信"}</small>
        </header>
        <div className="messages-scroll">
          <Status {...messages} />
          {messages.data?.map((m) => (
            <div
              className={
                "message " +
                (String(m.sender_id) === String(session.id) ? "mine" : "")
              }
              key={m.id}
            >
              <Avatar user={m} size="sm" />
              <div>
                <small>
                  {m.username} · {date(m.created_at)}
                </small>
                <p>{m.content}</p>
              </div>
            </div>
          ))}
          {!current && <Empty>一场好的交流，从一句话开始。</Empty>}
        </div>
        <form className="chat-composer" onSubmit={send}>
          <textarea
            name="content"
            aria-label="消息内容"
            disabled={!current}
            required
            maxLength="2000"
            rows="2"
            placeholder="输入消息…"
          />
          <Button disabled={!current || busy}>
            <Send size={17} />
            发送
          </Button>
        </form>
      </section>
      {group && (
        <Group
          onClose={() => setGroup(false)}
          onCreated={(id) => {
            route("/messages?tab=chat&id=" + id);
            setCurrent(id);
            setVersion((v) => v + 1);
            setGroup(false);
          }}
        />
      )}
    </div>
  );
}
function Group({ onClose, onCreated }) {
  const state = useResource("/api/social/friends");
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function create(e) {
    e.preventDefault();
    setBusy(true);
    const f = new FormData(e.currentTarget);
    try {
      const r = await api("/api/conversations/groups", {
        method: "POST",
        body: {
          name: f.get("name"),
          member_ids: f.getAll("members").map(Number),
        },
      });
      onCreated(r.conversation_id);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="创建群聊" onClose={onClose}>
      <form onSubmit={create}>
        <label>
          群聊名称
          <input name="name" required maxLength="50" />
        </label>
        <p>选择好友</p>
        <Status {...state} />
        {state.data?.map((p) => (
          <label className="check-row" key={p.id}>
            <input type="checkbox" name="members" value={p.id} />
            {p.username}
          </label>
        ))}
        {!state.data?.length && (
          <Empty>互相关注成为好友后，可以邀请加入群聊。</Empty>
        )}
        {error && <p className="error">{error}</p>}
        <Button disabled={busy || !state.data?.length}>创建群聊</Button>
      </form>
    </Modal>
  );
}
function Contacts({ type }) {
  const items = [
    ["friends", "好友"],
    ["following", "关注"],
    ["followers", "关注我的"],
  ];
  return (
    <section className="contacts-section">
      <div className="contacts-toolbar">
        <Tabs
          items={items}
          value={type}
          onChange={(value) => route(`/messages?tab=contacts&relation=${value}`)}
          label="联系人分类"
        />
      </div>
      <Friends type={type} />
    </section>
  );
}

function Friends({ type }) {
  const state = useResource("/api/social/" + type);
  return (
    <section className="panel contact-list">
      <Status {...state} />
      {state.data?.map((p) => (
        <a className="person-row" key={p.id} href={"/people/" + p.id}>
          <Avatar user={p} size="md" />
          <span>
            <strong>{p.username}</strong>
            <small>{p.is_online ? "在线" : "查看主页"}</small>
          </span>
        </a>
      ))}
      {!state.loading && !state.data?.length && (
        <Empty>还没有记录。可以从广场认识感兴趣的人。</Empty>
      )}
    </section>
  );
}
function Mail() {
  const { notify } = useApp();
  const [version, setVersion] = useState(0),
    [current, setCurrent] = useState(null);
  const state = useResource("/api/mail", version);
  async function action(path) {
    try {
      await api(path, { method: "POST", body: {} });
      setVersion((v) => v + 1);
      notify("已完成");
    } catch (e) {
      notify(e.message);
    }
  }
  return (
    <div className="mail-layout">
      <section className="panel">
        <div className="actions">
          <Button secondary onClick={() => action("/api/mail/read-all")}>
            全部已读
          </Button>
          {state.data?.pending_rewards > 0 && (
            <Button onClick={() => action("/api/mail/claim-all")}>
              领取待收奖励
            </Button>
          )}
        </div>
        <Status {...state} />
        {state.data?.messages?.map((m) => (
          <button
            className={
              "mail-row " +
              (!m.read_at ? "unread-mail " : "") +
              (current?.id === m.id ? "selected" : "")
            }
            key={m.id}
            onClick={() => {
              setCurrent(m);
              if (!m.read_at) action("/api/mail/" + m.id + "/read");
            }}
          >
            <strong>{m.subject}</strong>
            <small>
              {m.sender_name_snapshot} · {date(m.created_at)}
            </small>
          </button>
        ))}
        {!state.loading && !state.data?.messages?.length && (
          <Empty>暂时没有站内邮件。</Empty>
        )}
      </section>
      <article className="panel mail-body">
        {current ? (
          <>
            <h2>{current.subject}</h2>
            <p className="muted">
              {current.sender_name_snapshot} · {date(current.created_at)}
            </p>
            <p>{current.body}</p>
            {current.source_url && <a href={current.source_url} target="_blank" rel="noopener noreferrer">打开首条原文</a>}
            {Number(current.reward_amount) > 0 && (
              <p>附带狗狗币：{current.reward_amount}</p>
            )}
          </>
        ) : (
          <Empty>选择邮件查看正文。</Empty>
        )}
      </article>
    </div>
  );
}
