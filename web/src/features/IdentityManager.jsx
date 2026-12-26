import React, { useMemo, useState } from "react";
import { api, date, route } from "../lib/api";
import { useApp, useResource } from "../lib/state";
import { Button, Empty, Status } from "../components/ui";

const POLICY_LABELS = {
  auto: "自动（管理员仅 ASCII / 成员允许汉字或 ASCII）",
  ascii_only: "仅限英文/数字/ASCII 符号",
  unicode_cn: "允许汉字或 ASCII",
};

const ROLE_LEVEL_LABELS = {
  admin: "应用管理员",
  family_admin: "家庭管理员",
  editor: "编辑者",
  member: "普通成员",
  viewer: "只读成员",
};

const CRED_KIND_LABELS = {
  secondary: "备用密码",
  app_password: "应用专用（纯 ASCII）",
  temp_reset: "一次性临时密码",
};

function utf8Bytes(str) {
  return new TextEncoder().encode(String(str || "").normalize("NFC")).length;
}

export function SelfIdentityPanel({ onChanged }) {
  const { session, save, notify } = useApp();
  const [ver, setVer] = useState(0);
  const [busy, setBusy] = useState(false);
  const [newPwDraft, setNewPwDraft] = useState("");
  const state = useResource("/api/me/identity", ver);
  const idRec = state.data;

  const effectivePolicy = idRec?.effective_password_policy || (session?.role === "admin" ? "ascii_only" : "unicode_cn");
  const isAsciiOnly = effectivePolicy === "ascii_only";
  const pwBytes = utf8Bytes(newPwDraft);
  const hasNonAscii = /[^\x20-\x7E]/.test(newPwDraft);

  async function runAction(fn) {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      setVer((x) => x + 1);
      onChanged?.();
      try {
        if (typeof window !== "undefined" && window.parent && window.parent !== window) {
          window.parent.postMessage({ type: "sa:identity-updated" }, "*");
        }
      } catch {
        // ignore cross-origin postMessage restrictions
      }
    } catch (err) {
      notify(err.message || "操作失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel settings settings-identity">
      <div className="person-row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        <div>
          <h3 className="section-card-title" style={{ marginBottom: 4 }}>统一身份、多别名与密码策略</h3>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            主登录 ID：<strong>{idRec?.login_name || session?.username || "—"}</strong>
            {" · "}
            {idRec?.is_admin ? "全站管理员" : (idRec?.is_family ? "家庭成员" : "普通成员")}
            {" · "}
            策略：<strong>{isAsciiOnly ? "强制仅 ASCII" : "允许汉字或 ASCII"}</strong>
          </p>
        </div>
        {session?.role === "admin" && (
          <Button secondary onClick={() => route("/admin?tab=identities")}>
            全站权限控制台 →
          </Button>
        )}
      </div>

      <Status {...state} />

      {idRec?.must_change_password && (
        <p className="muted" style={{ margin: "8px 0 0", color: "var(--danger, #c2410c)" }}>
          当前账号标记为「待修改初始/临时密码」，建议立即设置新的主密码。
        </p>
      )}

      <form
        style={{ marginTop: 14 }}
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const fd = Object.fromEntries(new FormData(form));
          runAction(async () => {
            const res = await api("/api/me/credentials", { method: "PUT", body: fd });
            if (res?.data?.login_name) {
              save({ ...session, login_name: res.data.login_name });
            }
            form.reset();
            setNewPwDraft("");
            notify(res?.data?.password_changed ? "主账号与密码已统一更新，其他设备已下线" : "主登录 ID 已统一更新");
          });
        }}
      >
        <label>
          当前主密码或临时重置密码（验证身份）
          <input name="current_password" type="password" autoComplete="current-password" required />
        </label>
        <label>
          新主登录 ID（选填，留空不改）
          <input name="new_login_name" type="text" placeholder={idRec?.login_name || "2-24位汉字/字母/数字"} maxLength="24" />
        </label>
        <label>
          新主密码（选填，留空不改）
          <input
            name="new_password"
            type="password"
            minLength="8"
            maxLength="72"
            autoComplete="new-password"
            value={newPwDraft}
            onChange={(e) => setNewPwDraft(e.target.value)}
            placeholder={isAsciiOnly ? "管理员账号仅限英文、数字或 ASCII 符号（≥8位）" : "支持汉字、英文、数字或符号（≥8位，≤72字节）"}
          />
        </label>
        {newPwDraft && (
          <small className="muted" style={{ display: "block", marginBottom: 8 }}>
            当前长度：{newPwDraft.length} 字符 / {pwBytes} 字节（上限 72 字节）
            {isAsciiOnly && hasNonAscii ? " · ⚠ 当前策略仅允许 ASCII 字符" : ""}
          </small>
        )}
        <Button disabled={busy || (isAsciiOnly && hasNonAscii) || pwBytes > 72}>保存主账号与密码</Button>
      </form>

      <div style={{ marginTop: 18, paddingTop: 14, borderTop: "1px solid var(--border, rgba(15,23,42,0.08))" }}>
        <h4 style={{ margin: "0 0 8px", fontSize: 14 }}>登录别名（可用任一别名登录同一身份）</h4>
        {idRec?.aliases?.length ? (
          idRec.aliases.map((al) => (
            <div className="service-row" key={al.id}>
              <span>
                <strong>{al.alias}</strong>
                <small style={{ marginLeft: 8 }}>{al.can_login ? "可登录" : "仅展示"}</small>
              </span>
              <Button
                secondary
                disabled={busy}
                onClick={() =>
                  runAction(async () => {
                    await api(`/api/me/aliases/${al.id}`, { method: "DELETE" });
                    notify("已移除别名");
                  })
                }
              >
                移除
              </Button>
            </div>
          ))
        ) : (
          <p className="muted" style={{ margin: "0 0 8px", fontSize: 13 }}>尚未添加额外登录别名。</p>
        )}
        <form
          className="inline-field-form"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const fd = Object.fromEntries(new FormData(form));
            runAction(async () => {
              await api("/api/me/aliases", { method: "POST", body: { alias: fd.alias, alias_type: "login", can_login: true } });
              form.reset();
              notify("登录别名已添加");
            });
          }}
        >
          <input name="alias" type="text" placeholder="新增登录别名（2-24位）" minLength="2" maxLength="24" required />
          <Button secondary disabled={busy}>添加别名</Button>
        </form>
      </div>

      <div style={{ marginTop: 18, paddingTop: 14, borderTop: "1px solid var(--border, rgba(15,23,42,0.08))" }}>
        <h4 style={{ margin: "0 0 8px", fontSize: 14 }}>备用密码 / 应用专用密码（多凭证独立哈希存储）</h4>
        {idRec?.credentials?.length ? (
          idRec.credentials.map((cr) => (
            <div className="service-row" key={cr.id}>
              <span>
                <strong>{cr.label}</strong>
                <small style={{ marginLeft: 8 }}>
                  {CRED_KIND_LABELS[cr.kind] || cr.kind} · {cr.charset_policy === "ascii_only" ? "仅 ASCII" : "汉字/ASCII"}
                  {cr.last_used_at ? ` · 最近使用 ${date(cr.last_used_at)}` : ""}
                </small>
              </span>
              <Button
                secondary
                disabled={busy}
                onClick={() =>
                  runAction(async () => {
                    await api(`/api/me/credentials-extra/${cr.id}`, { method: "DELETE" });
                    notify("已吊销该凭证");
                  })
                }
              >
                吊销
              </Button>
            </div>
          ))
        ) : (
          <p className="muted" style={{ margin: "0 0 8px", fontSize: 13 }}>暂无备用密码或应用专用密码。</p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const fd = Object.fromEntries(new FormData(form));
            runAction(async () => {
              await api("/api/me/credentials-extra", { method: "POST", body: fd });
              form.reset();
              notify("新凭证已添加并启用");
            });
          }}
        >
          <label>
            验证当前主密码
            <input name="current_password" type="password" autoComplete="current-password" required />
          </label>
          <label>
            凭证名称
            <input name="label" type="text" placeholder="例如：备用登录密码 / 外部客户端纯英文密码" maxLength="48" required />
          </label>
          <label>
            凭证类型
            <select name="kind" defaultValue="secondary">
              <option value="secondary">备用密码（跟随当前账号字符策略）</option>
              <option value="app_password">应用专用密码（强制纯 ASCII）</option>
            </select>
          </label>
          <label>
            新凭证密码
            <input name="password" type="password" minLength="8" maxLength="72" required />
          </label>
          <Button secondary disabled={busy}>新增可用密码</Button>
        </form>
      </div>
    </section>
  );
}

export function AdminIdentityConsole() {
  const { notify } = useApp();
  const [ver, setVer] = useState(0);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [oneTimePw, setOneTimePw] = useState(null);
  const state = useResource("/api/admin/identities", ver);
  const list = state.data || [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((u) =>
      [u.login_name, u.username, u.account_key, ...(u.aliases || []).map((a) => a.alias)]
        .some((v) => String(v || "").toLowerCase().includes(q)),
    );
  }, [list, query]);

  const activeUser = useMemo(
    () => list.find((u) => u.id === selectedId) || filtered[0] || null,
    [list, filtered, selectedId],
  );

  async function runAdmin(fn) {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      setVer((x) => x + 1);
    } catch (err) {
      notify(err.message || "操作失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-panel">
      <Status {...state} />
      <div style={{ display: "grid", gridTemplateColumns: "minmax(260px, 340px) minmax(0, 1fr)", gap: 18, alignItems: "start" }}>
        <section className="admin-card">
          <header>
            <div>
              <h2>全站账号清单（{list.length}）</h2>
              <p className="muted">统一管理全站管理员、家庭管理员、成员、多别名与密码策略。</p>
            </div>
          </header>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索登录 ID、昵称或别名..."
            style={{ width: "100%", marginBottom: 12 }}
          />
          {filtered.length ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {filtered.map((u) => {
                const isSel = activeUser?.id === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(u.id);
                      setOneTimePw(null);
                    }}
                    style={{
                      textAlign: "left",
                      padding: "10px 12px",
                      borderRadius: 10,
                      border: isSel ? "1.5px solid var(--accent, #1f7a5a)" : "1px solid var(--border, rgba(15,23,42,0.08))",
                      background: isSel ? "var(--accent-soft, rgba(31,122,90,0.08))" : "transparent",
                      cursor: "pointer",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                      <strong>{u.login_name}</strong>
                      <small className="muted">
                        {u.is_admin ? "全站管理员" : (u.is_family ? "家人" : "普通用户")}
                      </small>
                    </div>
                    <small className="muted" style={{ display: "block", marginTop: 2 }}>
                      {u.effective_password_policy === "ascii_only" ? "仅 ASCII" : "汉字/ASCII"}
                      {" · "}别名 {u.aliases?.length || 0}
                      {" · "}备用密码 {u.credentials?.length || 0}
                      {u.disabled ? " · 已停用" : ""}
                    </small>
                  </button>
                );
              })}
            </div>
          ) : (
            <Empty>未找到匹配账号。</Empty>
          )}
        </section>

        {activeUser ? (
          <section className="admin-card" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <header>
              <div>
                <h2>{activeUser.login_name}（{activeUser.username}）</h2>
                <p className="muted">
                  永久锚点 <code>{activeUser.account_key}</code>
                  {" · "}
                  {activeUser.password_changed_at ? `最近改密 ${date(activeUser.password_changed_at)}` : "尚未记录主动改密"}
                  {activeUser.must_change_password ? " · 待改初始/临时密码" : ""}
                </p>
              </div>
            </header>

            {/* 1. Identity & Password Policy */}
            <form
              key={"pol-" + activeUser.id + "-" + activeUser.role + "-" + activeUser.is_family + "-" + activeUser.password_policy}
              onSubmit={(e) => {
                e.preventDefault();
                const fd = Object.fromEntries(new FormData(e.currentTarget));
                runAdmin(async () => {
                  await api(`/api/admin/identities/${activeUser.id}/policy`, {
                    method: "PATCH",
                    body: {
                      role: fd.role,
                      is_family: fd.is_family === "1",
                      password_policy: fd.password_policy,
                      disabled: fd.disabled === "1",
                      must_change_password: fd.must_change_password === "1",
                    },
                  });
                  notify("账号身份与密码策略已保存");
                });
              }}
            >
              <h3 style={{ margin: "0 0 10px", fontSize: 15 }}>1. 身份层级与密码字符策略</h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
                <label>
                  全站角色
                  <select name="role" defaultValue={activeUser.role}>
                    <option value="user">普通成员</option>
                    <option value="admin">全站管理员（强制 ASCII）</option>
                  </select>
                </label>
                <label>
                  家庭身份
                  <select name="is_family" defaultValue={activeUser.is_family ? "1" : "0"}>
                    <option value="1">家人（可进入家庭空间）</option>
                    <option value="0">普通用户</option>
                  </select>
                </label>
                <label>
                  密码字符策略
                  <select name="password_policy" defaultValue={activeUser.password_policy || "auto"}>
                    {Object.entries(POLICY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  账号状态
                  <select name="disabled" defaultValue={activeUser.disabled ? "1" : "0"}>
                    <option value="0">正常启用</option>
                    <option value="1">已停用</option>
                  </select>
                </label>
                <label>
                  改密提示
                  <select name="must_change_password" defaultValue={activeUser.must_change_password ? "1" : "0"}>
                    <option value="0">正常</option>
                    <option value="1">提醒修改初始/临时密码</option>
                  </select>
                </label>
              </div>
              <div style={{ marginTop: 10 }}>
                <Button disabled={busy}>保存身份与策略</Button>
              </div>
            </form>

            {/* 2. Scoped App / Family Admin RBAC */}
            <div style={{ paddingTop: 14, borderTop: "1px solid var(--border, rgba(15,23,42,0.08))" }}>
              <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>2. 应用与家庭组分级权限（RBAC）</h3>
              {Object.keys(activeUser.app_roles || {}).length ? (
                Object.entries(activeUser.app_roles).map(([appId, grant]) => (
                  <div className="service-row" key={appId}>
                    <span>
                      <strong>{appId}</strong>
                      <small style={{ marginLeft: 8 }}>
                        {grant.status === "approved" ? (ROLE_LEVEL_LABELS[grant.role_level] || grant.role_level) : "已吊销"}
                        {grant.scopes?.length ? ` · 作用范围：${grant.scopes.join(", ")}` : ""}
                      </small>
                    </span>
                  </div>
                ))
              ) : (
                <p className="muted" style={{ margin: "0 0 8px", fontSize: 13 }}>尚未配置独立应用角色（按默认规则生效）。</p>
              )}
              <form
                key={"role-" + activeUser.id}
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = Object.fromEntries(new FormData(e.currentTarget));
                  const scopes = String(fd.scopes || "").split(/[,\s]+/).map((x) => x.trim()).filter(Boolean);
                  runAdmin(async () => {
                    await api(`/api/admin/identities/${activeUser.id}/app-role`, {
                      method: "PUT",
                      body: {
                        app_id: fd.app_id,
                        status: fd.status,
                        role_level: fd.role_level,
                        scopes,
                        note: fd.note || "",
                      },
                    });
                    notify("应用分级权限已更新");
                  });
                }}
              >
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
                  <label>
                    应用标识
                    <input name="app_id" type="text" defaultValue="family-health" required />
                  </label>
                  <label>
                    角色级别
                    <select name="role_level" defaultValue="family_admin">
                      <option value="family_admin">家庭管理员（family_admin）</option>
                      <option value="admin">应用管理员（admin）</option>
                      <option value="member">普通成员（member）</option>
                      <option value="viewer">只读成员（viewer）</option>
                    </select>
                  </label>
                  <label>
                    授权状态
                    <select name="status" defaultValue="approved">
                      <option value="approved">已开通</option>
                      <option value="revoked">吊销</option>
                    </select>
                  </label>
                  <label>
                    作用家庭组/范围（逗号分隔，留空全组）
                    <input name="scopes" type="text" placeholder="例如：grp_origin_family" />
                  </label>
                </div>
                <div style={{ marginTop: 10 }}>
                  <Button secondary disabled={busy}>保存应用权限</Button>
                </div>
              </form>
            </div>

            {/* 3. Multi-Aliases */}
            <div style={{ paddingTop: 14, borderTop: "1px solid var(--border, rgba(15,23,42,0.08))" }}>
              <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>3. 多登录别名（多 ID 登录同一账号）</h3>
              {activeUser.aliases?.length ? (
                activeUser.aliases.map((al) => (
                  <div className="service-row" key={al.id}>
                    <span>
                      <strong>{al.alias}</strong>
                      <small style={{ marginLeft: 8 }}>{al.can_login ? "可登录" : "仅标注"}</small>
                    </span>
                    <Button
                      secondary
                      disabled={busy}
                      onClick={() =>
                        runAdmin(async () => {
                          await api(`/api/admin/identities/${activeUser.id}/aliases/${al.id}`, { method: "DELETE" });
                          notify("已删除别名");
                        })
                      }
                    >
                      删除
                    </Button>
                  </div>
                ))
              ) : (
                <p className="muted" style={{ margin: "0 0 8px", fontSize: 13 }}>暂无额外别名。</p>
              )}
              <form
                className="inline-field-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const fd = Object.fromEntries(new FormData(form));
                  runAdmin(async () => {
                    await api(`/api/admin/identities/${activeUser.id}/aliases`, {
                      method: "POST",
                      body: { alias: fd.alias, alias_type: "login", can_login: true },
                    });
                    form.reset();
                    notify("别名已添加");
                  });
                }}
              >
                <input name="alias" type="text" placeholder="新增登录别名（2-24位）" minLength="2" maxLength="24" required />
                <Button secondary disabled={busy}>添加别名</Button>
              </form>
            </div>

            {/* 4. Multi-Credentials & One-Time Temp Password */}
            <div style={{ paddingTop: 14, borderTop: "1px solid var(--border, rgba(15,23,42,0.08))" }}>
              <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>4. 多凭证密码 & 一次性重置密码（零明文落库）</h3>
              {oneTimePw && (
                <div style={{ padding: "10px 12px", borderRadius: 10, background: "rgba(31,122,90,0.1)", marginBottom: 10 }}>
                  <strong>一次性临时密码（仅显示本次，数据库仅存单向哈希）：</strong>
                  <code style={{ marginLeft: 8, fontSize: 14 }}>{oneTimePw}</code>
                </div>
              )}
              {activeUser.credentials?.length ? (
                activeUser.credentials.map((cr) => (
                  <div className="service-row" key={cr.id}>
                    <span>
                      <strong>{cr.label}</strong>
                      <small style={{ marginLeft: 8 }}>
                        {CRED_KIND_LABELS[cr.kind] || cr.kind} · {cr.charset_policy === "ascii_only" ? "仅 ASCII" : "汉字/ASCII"}
                        {cr.expires_at ? ` · 有效期至 ${date(cr.expires_at)}` : ""}
                        {cr.last_used_at ? ` · 最近使用 ${date(cr.last_used_at)}` : ""}
                      </small>
                    </span>
                    <Button
                      secondary
                      disabled={busy}
                      onClick={() =>
                        runAdmin(async () => {
                          await api(`/api/admin/identities/${activeUser.id}/credentials/${cr.id}`, { method: "DELETE" });
                          notify("已吊销凭证");
                        })
                      }
                    >
                      吊销
                    </Button>
                  </div>
                ))
              ) : (
                <p className="muted" style={{ margin: "0 0 8px", fontSize: 13 }}>暂无额外凭证。</p>
              )}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                <Button
                  secondary
                  disabled={busy}
                  onClick={() =>
                    runAdmin(async () => {
                      const res = await api(`/api/admin/identities/${activeUser.id}/credentials`, {
                        method: "POST",
                        body: { kind: "temp_reset", label: "一次性临时登录密码", auto_generate: true },
                      });
                      setOneTimePw(res?.data?.one_time_password || null);
                      notify("已生成一次性临时密码（72 小时有效）");
                    })
                  }
                >
                  生成一次性临时密码（不影响主密码）
                </Button>
                <Button
                  secondary
                  disabled={busy}
                  onClick={() =>
                    runAdmin(async () => {
                      const res = await api(`/api/admin/identities/${activeUser.id}/credentials`, {
                        method: "POST",
                        body: { kind: "temp_reset", label: "重置主密码", auto_generate: true, replace_primary: true },
                      });
                      setOneTimePw(res?.data?.one_time_password || null);
                      notify("已重置主密码并强制下线旧会话");
                    })
                  }
                >
                  重置主密码（签发一次性新密码）
                </Button>
              </div>
            </div>
          </section>
        ) : (
          <Empty>请选择左侧账号进行管理。</Empty>
        )}
      </div>
    </div>
  );
}
