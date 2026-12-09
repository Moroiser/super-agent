import React, { useState } from "react";
import { PageShell, PageSection, Avatar, Button, Empty, Status } from "../components/ui";
import { api } from "../lib/api";

export default function MemberSearch() {
  const [results, setResults] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function search(event) {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get("name").trim();
    if (!name || busy) return;
    setBusy(true);
    setError("");
    setResults(null);
    try {
      setResults((await api("/api/members/search?q=" + encodeURIComponent(name))).data);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageShell title="查找社区成员" description="通过昵称查找成员，查看公开资料和动态。" className="member-search-page">
      <PageSection surface className="member-search-panel">
        <form className="inline-field-form" onSubmit={search} aria-busy={busy}>
          <label>昵称<input type="search" name="name" maxLength={24} placeholder="输入成员昵称" required /></label>
          <Button disabled={busy}>搜索</Button>
        </form>
        <Status loading={busy} error={error} />
        {results && (
          results.length ? (
            <ul className="member-results" aria-label="搜索结果">
              {results.map(p => (
                <li key={p.id}><a className="person-row" href={"/people/" + p.id}><Avatar user={p} size="md" /><span>{p.username}</span></a></li>
              ))}
            </ul>
          ) : <Empty>没有找到匹配的成员，请尝试其他昵称。</Empty>
        )}
      </PageSection>
    </PageShell>
  );
}
