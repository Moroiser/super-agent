import React, { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { useApp } from "../lib/state";
import { AuthGate, Button, Status } from "../components/ui";
import { ImmersiveRevealZone, useImmersiveChrome } from "../components/ImmersiveChrome";

// HOT remains an independent native application. Only Super Agent's existing
// revealable navigation shell surrounds the same-origin application.
export default function NativeSection({ url, title, adminField }) {
  const { session } = useApp();
  const [launch, setLaunch] = useState({ ready: false, error: null });
  const [retry, setRetry] = useState(0);
  const identity = adminField ? adminField + ":" + (session?.id || "") : "";
  const isAdmin = session?.role === "admin";
  useEffect(() => {
    if (!adminField || !isAdmin || !session?.token) return;
    let live = true;
    const controller = new AbortController();
    setLaunch({ identity, ready: false, error: null });
    const base = url.slice(0, -"/admin".length);
    const sameOrigin = new URL(url, window.location.origin).origin === window.location.origin;
    (async () => {
      const check = sameOrigin
        ? await fetch(base + "/api/admin/me", { signal: controller.signal, cache: "no-store" })
        : { ok: false };
      await api("/api/admin/hot-control/" + encodeURIComponent(adminField) + "/session", {
        method: "POST", body: { existing: check.ok }, signal: controller.signal,
      });
      if (live) setLaunch({ identity, ready: true, error: null });
    })().catch(error => { if (live) setLaunch({ identity, ready: false, error: error.message }); });
    return () => { live = false; controller.abort(); };
  }, [adminField, identity, isAdmin, session?.token, url, retry]);

  const frameRef = useRef(null);
  useImmersiveChrome({
    active: !adminField || (isAdmin && launch.identity === identity && launch.ready),
    frameRef,
    controlSelectors: [".portal-header"],
  });

  if (adminField && (!session?.token || !isAdmin)) return (
    <AuthGate description="仅管理员可进入 HOT 后台。"><Status error="需要管理员权限" /></AuthGate>
  );
  if (adminField && (launch.identity !== identity || !launch.ready)) return (
    <div className="workbench native-section">
      <Status loading={!launch.error || launch.identity !== identity} error={launch.error} />
      {launch.error && launch.identity === identity && <Button secondary onClick={() => setRetry(n => n + 1)}>重试</Button>}
    </div>
  );
  return (
    <div className="workbench is-ready native-section">
      <ImmersiveRevealZone active />
      <iframe
        ref={frameRef}
        className="native-frame"
        src={url}
        title={title + " · 原生应用"}
        allow="fullscreen"
      />
    </div>
  );
}
