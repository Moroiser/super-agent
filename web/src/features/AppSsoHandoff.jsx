import React, { useEffect, useRef, useState } from "react";
import { api, readSession } from "../lib/api";
import { useApp } from "../lib/state";
import { Button, PageShell, Status } from "../components/ui";

function safeReturnPath(raw) {
  const s = String(raw || "/").trim();
  if (!s.startsWith("/") || s.startsWith("//") || s.includes("\\")) return "/";
  return s;
}

export default function AppSsoHandoff() {
  const { session, save, setAuth } = useApp();
  const [error, setError] = useState("");
  const [waitingLogin, setWaitingLogin] = useState(false);
  const [targetOrigin, setTargetOrigin] = useState("");
  const targetOriginRef = useRef("");

  const params = new URLSearchParams(location.search);
  const appId = String(params.get("app") || "").trim().toLowerCase();
  const mode = params.get("mode") === "interactive" ? "interactive" : "silent";
  const nextPath = safeReturnPath(params.get("next"));
  const ownerState = appId === "server-console"
    ? new URL(nextPath, location.origin).searchParams.get("state")
    : null;

  useEffect(() => {
    let cancelled = false;
    async function run() {
      if (!appId) {
        setError("缺少目标应用标识。");
        return;
      }
      if (appId === "server-console" && !/^\/_owner_sso\?state=[A-Za-z0-9_-]{43}$/.test(nextPath)) {
        setError("服务器登录请求已失效，请从控制台重试。");
        return;
      }
      let origin = targetOriginRef.current;
      if (!origin) {
        try {
          const targetRes = await api(`/api/sso/target?app=${encodeURIComponent(appId)}`);
          origin = targetRes?.data?.origin || "";
          if (origin) {
            targetOriginRef.current = origin;
            if (!cancelled) setTargetOrigin(origin);
          }
        } catch (err) {
          if (!cancelled) setError(err?.message || "未授权的应用跳转目标。");
          return;
        }
      }
      if (!origin || cancelled) return;

      const token = session?.token || readSession()?.token;
      if (token) {
        try {
          const issued = await api("/api/sso/ticket", {
            method: "POST",
            body: { app: appId, ...(ownerState ? { state: ownerState } : {}) },
          });
          if (cancelled) return;
          const ticket = issued?.data?.ticket;
          if (ticket) {
            window.location.replace(
              origin + nextPath + "#sa-sso-ticket=" + encodeURIComponent(ticket),
            );
            return;
          }
        } catch (err) {
          if (cancelled) return;
          if (err?.status === 401) {
            save(null);
          } else {
            if (mode === "silent") {
              window.location.replace(origin + nextPath + "#sa-sso-none=1");
            } else {
              setError(err?.message || "单点登录签发失败，请返回重试。");
            }
            return;
          }
        }
      }

      if (cancelled) return;
      if (mode === "silent") {
        window.location.replace(origin + nextPath + "#sa-sso-none=1");
        return;
      }
      setWaitingLogin(true);
      setAuth(true);
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [appId, mode, nextPath, ownerState, session?.token]);

  return (
    <PageShell title="Super Agent 账号连接" className="sso-handoff-page">
      {error ? (
        <div>
          <p className="error" role="alert">{error}</p>
          {targetOrigin && (
            <Button onClick={() => window.location.replace(targetOrigin + nextPath + "#sa-sso-none=1")}>
              返回原应用
            </Button>
          )}
        </div>
      ) : waitingLogin ? (
        <div>
          <p>请登录你的 Super Agent 主账号，登录成功后将自动返回目标应用。</p>
          <div className="actions">
            <Button onClick={() => setAuth(true)}>打开主账号登录</Button>
            {targetOrigin && (
              <Button secondary onClick={() => window.location.replace(targetOrigin + nextPath + "#sa-sso-none=1")}>
                返回应用原生登录
              </Button>
            )}
          </div>
        </div>
      ) : (
        <Status loading />
      )}
    </PageShell>
  );
}
