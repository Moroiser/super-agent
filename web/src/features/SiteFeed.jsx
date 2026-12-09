import React, { useEffect, useState } from "react";
import { Button, Empty, PageSection, Status } from "../components/ui";
import { api, date } from "../lib/api";
import { useApp, useResource } from "../lib/state";

export default function SiteFeed() {
  const [version, setVersion] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const { data, loading, error } = useResource("/api/site-feed", version);
  const { session, requireUser, notify } = useApp();
  const [saving, setSaving] = useState(false);
  const state = data?.state;
  async function toggleReminder() {
    setSaving(true);
    try {
      const response = await api("/api/site-feed/subscription", { method: "PUT", body: { enabled: !data.subscribed } });
      notify(response.subscribed ? "新内容将送达站内邮件" : "已关闭订阅提醒");
      setVersion((value) => value + 1);
    } catch (error) {
      notify(error.message);
    } finally {
      setSaving(false);
    }
  }
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") setVersion((value) => value + 1);
    }, state === "pending" ? 5000 : 60000);
    return () => clearInterval(timer);
  }, [state]);
  const items = data?.items || [];
  let detail = data?.name || "";
  if (data?.observed_at) {
    const prefix = state === "stale" || error ? "上次成功采集" : "采集于";
    detail += " · " + prefix + " " + date(data.observed_at);
  }
  return (
    <PageSection title="站点订阅" description={detail} className="site-feed" surface>
      <Status loading={loading && !data} error={error} />
      {data && <Button secondary disabled={saving} aria-pressed={Boolean(session && data.subscribed)}
        onClick={() => requireUser(toggleReminder)}>{data.subscribed ? "关闭站内提醒" : "接收站内提醒"}</Button>}
      {state === "pending" && <Empty>正在等待首次采集。</Empty>}
      {state === "unavailable" && <Empty>暂时无法读取订阅，稍后会自动重试。</Empty>}
      {state === "stale" && <p className="muted">订阅更新延迟，显示上次成功采集的内容。</p>}
      {state === "ready" && !items.length && <Empty>该来源目前没有可显示的条目。</Empty>}
      {!!items.length && (
        <ul className="site-feed-list">
          {(expanded ? items : items.slice(0, 5)).map((item) => (
            <li key={item.id}>
              <a href={item.url} target="_blank" rel="noopener noreferrer">{item.title}</a>
              {item.published_at && <time dateTime={item.published_at}>{date(item.published_at)}</time>}
            </li>
          ))}
        </ul>
      )}
      {items.length > 5 && (
        <Button secondary aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? "收起" : "查看全部 " + items.length + " 条"}
        </Button>
      )}
    </PageSection>
  );
}
