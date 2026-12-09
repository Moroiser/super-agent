import React, { useState } from "react";
import { api } from "../lib/api";
import { useApp } from "../lib/state";
import { Button, Modal } from "./ui";
import { site } from "../config/site";
export default function Auth() {
  const { setAuth, save, notify } = useApp();
  const [register, setRegister] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError("");
    try {
      if (register) await api("/api/register", { method: "POST", body });
      const r = await api("/api/login", { method: "POST", body });
      save({ ...r.user, token: r.token, isAdmin: r.isAdmin });
      setAuth(false);
      notify("已登录，欢迎回来");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={register ? "创建账号" : "登录 " + site.brand}
      onClose={() => setAuth(false)}
    >
      <p className="muted">同一个账号，连接你的内容、工具与同道。</p>
      <form onSubmit={submit}>
        <label>
          用户名
          <input
            name="username"
            required
            minLength={register ? 4 : 1}
            maxLength={register ? 24 : 50}
            autoComplete="username"
            autoFocus
          />
        </label>
        <label>
          密码
          <input
            name="password"
            type="password"
            required
            minLength={register ? 8 : 1}
            maxLength="72"
            autoComplete={register ? "new-password" : "current-password"}
          />
        </label>
        {register && (
          <p className="muted">
            注册获得 100 狗狗币站内积分；密码至少 8 个字符，最多 72 字节。
          </p>
        )}
        {error && <p className="error">{error}</p>}
        <Button disabled={busy}>
          {busy ? "正在连接…" : register ? "注册并登录" : "登录"}
        </Button>
      </form>
      <button
        className="text-button"
        onClick={() => {
          setRegister(!register);
          setError("");
        }}
      >
        {register ? "已有账号，返回登录" : "还没有账号？注册"}
      </button>
    </Modal>
  );
}
