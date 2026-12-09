import React, { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { projectRoute, projects, site } from "../config/site";
import { guestAccessLinks } from "../lib/guest-access";
import { api } from "../lib/api";
import { useApp } from "../lib/state";
import { AuthGate, Button, Status } from "../components/ui";
import { ImmersiveRevealZone, useImmersiveChrome } from "../components/ImmersiveChrome";

export default function Workbench({ id }) {
  const { session } = useApp();
  const project = projects.find((item) => item.id === id);
  const publicLinks = guestAccessLinks(project, projects, site.sections, projectRoute);
  const [frameUrl, setFrameUrl] = useState("");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const frameRef = useRef(null);

  useImmersiveChrome({
    active: ready,
    frameRef,
    controlSelectors: [".portal-header"],
  });

  useEffect(() => {
    let active = true;
    let heartbeat;
    setReady(false);
    setError("");
    if (project?.guestAccess) {
      // Browser-local/read-only native tools do not need a person, bearer
      // credential or a capacity lease. Their URLs are provided by the native
      // project registry and served directly by nginx, not a new proxy.
      setFrameUrl(project.href);
      setReady(true);
    } else if (project?.session && (!(project.adminOnly || project.requiresAdmin) || session?.role === "admin")) {
      // Both registered members and guests use the same native session API.
      // The guest identity is a Secure HttpOnly cookie, not a second login UI.
      (async () => {
        if (!session?.token) await api("/api/guest/session", { method: "POST" });
        if (!active) return null;
        return api(`/api/native/${project.session}/session`, { method: "POST" });
      })()
        .then((result) => {
          if (!result) return;
          if (!active) return;
          setFrameUrl(result.path);
          setReady(true);
          heartbeat = setInterval(() => {
            api(`/api/native/${project.session}/heartbeat`, { method: "POST" }).catch((requestError) => {
              if (!active) return;
              clearInterval(heartbeat);
              setReady(false);
              setError(requestError.message);
            });
          }, 30000);
        })
        .catch((requestError) => active && setError(requestError.message));
    }
    return () => {
      active = false;
      clearInterval(heartbeat);
    };
  }, [id, project?.session, project?.guestAccess, project?.adminOnly, project?.requiresAdmin, session?.role, session?.token, attempt]);

  useEffect(() => {
    if (!ready || project?.guestAccess || !project?.session) return undefined;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      fetch(`/api/v2/native/${project.session}/leave`, {
        method: "POST",
        headers: session?.token ? { Authorization: `Bearer ${session.token}` } : {},
        keepalive: true,
      }).catch(() => {});
    };
    window.addEventListener("pagehide", release);
    return () => {
      window.removeEventListener("pagehide", release);
      release();
    };
  }, [project?.session, project?.guestAccess, ready, session?.token]);

  if (!project) return <Status error="找不到这个项目。" />;

  return (
    <div className={`workbench${ready ? " is-ready" : ""}`}>
      <ImmersiveRevealZone active={ready} />
      {ready && (
        <iframe
          ref={frameRef}
          title={`${project.name} 原生网页`}
          src={frameUrl}
          className="native-frame"
        />
      )}

      {!ready && (project?.adminOnly || project?.requiresAdmin) && session?.role !== "admin" ? (
        <div className="native-gate">
          {session?.token
            ? <Status error="此项目当前仅向管理员开放" />
            : <AuthGate description={project.guestLoginReason} />}
          {publicLinks.length > 0 && (
            <nav className="native-guest-links" aria-label="无需登录的公开内容">
              <span>也可以不登录，继续使用公开内容：</span>
              {publicLinks.map(link => (
                <a key={link.id} href={link.href}>{link.label}</a>
              ))}
            </nav>
          )}
        </div>
      ) : !ready ? (
        <div className="native-gate">
          <Status loading={!error} error={error} />
          {error && (
            <Button onClick={() => setAttempt((value) => value + 1)}>
              <RefreshCw size={16} />重试
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}
