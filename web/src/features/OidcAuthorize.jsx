import React, { useEffect, useState } from "react";
import { api, readSession, route } from "../lib/api";
import { useApp } from "../lib/state";
import { Button, PageShell, Status } from "../components/ui";

export default function OidcAuthorize() {
  const { session, save, setAuth } = useApp();
  const [error, setError] = useState("");
  const [familyDenied, setFamilyDenied] = useState(false);
  const [waitingLogin, setWaitingLogin] = useState(false);

  const params = new URLSearchParams(location.search);
  const clientId = params.get("client_id") || "";
  const redirectUri = params.get("redirect_uri") || "";
  const responseType = params.get("response_type") || "code";
  const state = params.get("state") || "";
  const nonce = params.get("nonce") || "";
  const codeChallenge = params.get("code_challenge") || "";
  const codeChallengeMethod = params.get("code_challenge_method") || "";

  useEffect(() => {
    let cancelled = false;
    async function run() {
      if (!clientId || !redirectUri) {
        setError("Missing authorization parameters. Start sign-in from the connected OIDC application.");
        return;
      }

      const token = session?.token || readSession()?.token;
      if (!token) {
        setWaitingLogin(true);
        setAuth(true);
        return;
      }

      setWaitingLogin(false);
      setError("");
      setFamilyDenied(false);
      try {
        const res = await api("/api/oidc/authorize", {
          method: "POST",
          body: {
            client_id: clientId,
            redirect_uri: redirectUri,
            response_type: responseType,
            state,
            nonce,
            code_challenge: codeChallenge,
            code_challenge_method: codeChallengeMethod,
          },
        });
        if (cancelled) return;
        const redirectTo = res?.data?.redirect_to;
        if (redirectTo) {
          window.location.replace(redirectTo);
          return;
        }
        setError("授权响应缺少回调地址，请返回重试。");
      } catch (err) {
        if (cancelled) return;
        if (err?.status === 401) {
          save(null);
          setWaitingLogin(true);
          setAuth(true);
          return;
        }
        if (err?.status === 403) {
          setFamilyDenied(true);
          setError(err?.message || "This account is not yet authorized for the connected OIDC application.");
          return;
        }
        setError(err?.message || "OIDC authorization failed. Please return and try again.");
      }
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [
    clientId,
    redirectUri,
    responseType,
    state,
    nonce,
    codeChallenge,
    codeChallengeMethod,
    session?.token,
  ]);

  return (
    <PageShell title="Super Agent 家人账号授权" className="sso-handoff-page">
      {error ? (
        <div>
          <p className="error" role="alert">{error}</p>
          <div className="actions">
            {familyDenied && (
              <Button
                secondary
                onClick={() => {
                  save(null);
                  setFamilyDenied(false);
                  setError("");
                  setWaitingLogin(true);
                  setAuth(true);
                }}
              >
                切换其他账号
              </Button>
            )}
            <Button onClick={() => route("/community")}>返回社区首页</Button>
          </div>
        </div>
      ) : waitingLogin ? (
        <div>
          <p>Sign in with an authorized Super Agent account to continue to the connected OIDC application.</p>
          <div className="actions">
            <Button onClick={() => setAuth(true)}>打开登录窗口</Button>
            <Button secondary onClick={() => route("/community")}>返回社区首页</Button>
          </div>
        </div>
      ) : (
        <Status loading />
      )}
    </PageShell>
  );
}
