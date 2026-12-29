(function () {
  if (window.MoroisAccountSecurity && window.MoroisAccountSecurity.__v >= 5) return;
  const _scriptSrc = document.currentScript && document.currentScript.src;
  const ORIGIN = _scriptSrc ? new URL(_scriptSrc, location.href).origin : location.origin;
  const EMBED_URL = ORIGIN + "/account-security-embed";
  const PROBE_URL = EMBED_URL + "?probe=1";
  const STYLE_ID = "morois-sa-account-menu-style-v5";
  const FONT_SANS = '-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';

  const ICONS = {
    shield: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>',
    logout: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
    login: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>',
    guest: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8.5" r="3.6"/><path d="M5.5 19.2c1.4-3 4-4.5 6.5-4.5s5.1 1.5 6.5 4.5"/></svg>',
    dot: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/></svg>'
  };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function resolveAvatarUrl(src) {
    if (!src) return "";
    if (/^https?:\/\//i.test(src) || /^data:/i.test(src)) return src;
    if (src.startsWith("/")) return ORIGIN + src;
    return ORIGIN + "/" + src;
  }

  function ensureStyles() {
    ["morois-sa-account-menu-style", "morois-sa-account-menu-style-v3", "morois-sa-account-menu-style-v4"].forEach((id) => {
      document.getElementById(id)?.remove();
    });
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      .msa-wrap{position:relative;display:inline-flex;align-items:center;z-index:1200;flex-shrink:0;font-family:${FONT_SANS}}
      .msa-avatar{width:34px!important;height:34px!important;min-width:34px!important;min-height:34px!important;border-radius:999px!important;border:1.5px solid rgba(15,23,42,.14)!important;background:#F8FAFC!important;color:#0F172A!important;font:600 13px/1 ${FONT_SANS}!important;cursor:pointer!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;padding:0!important;margin:0!important;overflow:hidden!important;transition:border-color .15s,box-shadow .15s,background-color .15s!important;box-sizing:border-box!important}
      .msa-avatar img{width:100%!important;height:100%!important;object-fit:cover!important;display:block!important;border-radius:999px!important}
      .msa-avatar:hover,.msa-wrap.is-open .msa-avatar{border-color:#8B2620!important;box-shadow:0 0 0 3px rgba(139,38,32,.13)!important}
      .msa-wrap[data-theme="dark"] .msa-avatar{border-color:rgba(255,255,255,.26)!important;background:rgba(255,255,255,.14)!important;color:#F8FAFC!important}
      .msa-wrap[data-theme="dark"] .msa-avatar:hover,.msa-wrap[data-theme="dark"].is-open .msa-avatar{border-color:#D97770!important;background:rgba(255,255,255,.22)!important}
      .msa-menu{position:absolute!important;top:calc(100% + 8px)!important;right:0!important;width:244px!important;min-width:244px!important;max-width:calc(100vw - 24px)!important;background:rgba(255,255,255,.92)!important;backdrop-filter:saturate(185%) blur(22px)!important;-webkit-backdrop-filter:saturate(185%) blur(22px)!important;border:none!important;border-radius:16px!important;box-shadow:0 14px 36px rgba(15,23,42,.14),0 2px 6px rgba(15,23,42,.06)!important;padding:6px 0!important;display:none!important;flex-direction:column!important;z-index:9999!important;color:#0F172A!important;text-align:left!important}
      .msa-wrap.is-open .msa-menu{display:flex!important}
      .msa-menu::before{content:""!important;position:absolute!important;top:-10px!important;left:0!important;right:0!important;height:10px!important}
      .msa-head{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:8px!important;padding:10px 16px 11px!important;border-bottom:1px solid rgba(15,23,42,.06)!important}
      .msa-head-name{font:600 14.5px/1.45 ${FONT_SANS}!important;padding:1px 0!important;color:#0F172A!important;overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important;max-width:148px!important}
      .msa-role{font:500 11px/1 ${FONT_SANS}!important;padding:4px 8px!important;border-radius:999px!important;background:#FAF0EF!important;color:#8B2620!important;border:1px solid #E8C9C6!important;flex:none!important}
      .msa-role.is-family{background:#ECFDF5!important;color:#047857!important;border-color:#A7F3D0!important}
      .msa-role.is-guest{background:#F1F5F9!important;color:#475569!important;border-color:#E2E8F0!important}
      .msa-list{display:flex!important;flex-direction:column!important;gap:2px!important;padding:6px 8px!important}
      .msa-foot{display:flex!important;flex-direction:column!important;padding:6px 8px 4px!important;border-top:1px solid rgba(15,23,42,.06)!important}
      .msa-item{display:flex!important;align-items:center!important;gap:10px!important;width:100%!important;padding:9px 10px!important;margin:0!important;border:0!important;border-radius:10px!important;background:transparent!important;color:#1E293B!important;font:500 13.5px/1.25 ${FONT_SANS}!important;text-align:left!important;text-decoration:none!important;cursor:pointer!important;white-space:nowrap!important;min-height:0!important;height:auto!important;transition:background-color .12s,color .12s!important}
      .msa-item:hover{background:rgba(139,38,32,.07)!important;color:#8B2620!important}
      .msa-item svg{flex:none!important;color:#64748B!important;transition:color .12s!important}
      .msa-item:hover svg{color:#8B2620!important}
      .msa-item.is-danger{color:#DC2626!important}
      .msa-item.is-danger svg{color:#DC2626!important}
      .msa-item.is-danger:hover{background:rgba(220,38,38,.08)!important;color:#B91C1C!important}
      dialog.msa-dialog{width:min(840px,94vw)!important;max-width:840px!important;max-height:88vh!important;padding:0!important;border:none!important;border-radius:16px!important;background:#FFFFFF!important;box-shadow:0 24px 60px rgba(15,23,42,.24)!important;overflow:hidden!important;margin:auto!important}
      dialog.msa-dialog::backdrop{background:rgba(15,23,42,.40)!important;backdrop-filter:blur(3px)!important}
      .msa-dlg-head{display:flex!important;align-items:center!important;justify-content:space-between!important;padding:12px 16px!important;border-bottom:1px solid #E2E8F0!important;background:#FFFFFF!important;font-family:${FONT_SANS}!important}
      .msa-dlg-head strong{font:600 15px/1.2 ${FONT_SANS}!important;color:#0F172A!important;display:inline-flex!important;align-items:center!important;gap:8px!important}
      .msa-dlg-head .msa-pill{font:500 11px/1 ${FONT_SANS}!important;padding:3px 8px!important;border-radius:999px!important;background:#FAF0EF!important;color:#8B2620!important;border:1px solid #E8C9C6!important}
      .msa-dlg-close{width:28px!important;height:28px!important;min-height:28px!important;padding:0!important;border:1px solid #E2E8F0!important;border-radius:8px!important;background:#FFFFFF!important;color:#475569!important;font:500 16px/1 ${FONT_SANS}!important;cursor:pointer!important;display:inline-flex!important;align-items:center!important;justify-content:center!important}
      .msa-dlg-close:hover{border-color:#8B2620!important;color:#8B2620!important;background:#FAF2F1!important}
      .msa-dlg-frame{display:block!important;width:100%!important;height:min(74vh,600px)!important;border:0!important;background:#FFFFFF!important}
      iframe.msa-probe-frame{position:fixed!important;width:1px!important;height:1px!important;opacity:0!important;pointer-events:none!important;border:0!important;left:-9999px!important;top:-9999px!important}
    `;
    document.head.appendChild(style);
  }

  let dlg = null;
  let probeFrame = null;
  let probeResolvers = [];
  let logoutResolvers = [];
  let cachedUser = undefined;
  const mountedUpdaters = new Set();

  function pingProbe(win) {
    if (!win) return;
    const send = () => {
      try { win.postMessage({ type: "sa:probe" }, ORIGIN); } catch {}
    };
    send();
    setTimeout(send, 250);
    setTimeout(send, 900);
  }

  function ensureDialog() {
    ensureStyles();
    if (dlg && document.body.contains(dlg)) return dlg;
    dlg = document.createElement("dialog");
    dlg.className = "msa-dialog";
    dlg.setAttribute("aria-label", "账户安全");
    dlg.innerHTML = `
      <div class="msa-dlg-head">
        <strong>账户安全 <span class="msa-pill">全站统一</span></strong>
        <button type="button" class="msa-dlg-close" aria-label="关闭">×</button>
      </div>
      <iframe class="msa-dlg-frame" title="账户安全" loading="lazy"></iframe>
    `;
    const frame = dlg.querySelector(".msa-dlg-frame");
    frame.addEventListener("load", () => pingProbe(frame.contentWindow));
    dlg.querySelector(".msa-dlg-close").addEventListener("click", () => dlg.close());
    dlg.addEventListener("click", (ev) => { if (ev.target === dlg) dlg.close(); });
    document.body.appendChild(dlg);
    return dlg;
  }

  function ensureProbeFrame() {
    if (probeFrame && document.body.contains(probeFrame)) {
      pingProbe(probeFrame.contentWindow);
      return probeFrame;
    }
    probeFrame = document.createElement("iframe");
    probeFrame.className = "msa-probe-frame";
    probeFrame.setAttribute("aria-hidden", "true");
    probeFrame.tabIndex = -1;
    probeFrame.addEventListener("load", () => pingProbe(probeFrame.contentWindow));
    probeFrame.src = PROBE_URL;
    document.body.appendChild(probeFrame);
    return probeFrame;
  }

  function notifyUpdaters(user) {
    cachedUser = user || null;
    mountedUpdaters.forEach((fn) => { try { fn(cachedUser); } catch {} });
  }

  window.addEventListener("message", (ev) => {
    if (ev.origin !== ORIGIN) return;
    const d = ev.data || {};
    if (d.type === "sa:identity-state" || d.type === "sa:identity-updated") {
      notifyUpdaters(d.user || null);
      probeResolvers.splice(0).forEach((r) => r(cachedUser));
    } else if (d.type === "sa:logged-out") {
      notifyUpdaters(null);
      logoutResolvers.splice(0).forEach((r) => r(true));
    }
  });

  function triggerUnifiedLogout() {
    return new Promise((resolve) => {
      const done = () => { clearTimeout(t); resolve(true); };
      const t = setTimeout(done, 1800);
      logoutResolvers.push(done);
      const targetWin = (dlg && dlg.open && dlg.querySelector("iframe")?.contentWindow) || ensureProbeFrame().contentWindow;
      const send = () => {
        try { targetWin?.postMessage({ type: "sa:logout" }, ORIGIN); } catch { done(); }
      };
      if (probeFrame && probeFrame.contentWindow === targetWin) {
        send();
        probeFrame.addEventListener("load", send, { once: true });
      } else {
        send();
      }
    });
  }

  function open(tab) {
    const d = ensureDialog();
    const frame = d.querySelector(".msa-dlg-frame");
    const target = EMBED_URL + (tab === "accounts" ? "?tab=accounts" : "");
    if (frame.getAttribute("src") !== target) frame.setAttribute("src", target);
    else pingProbe(frame.contentWindow);
    if (!d.open) d.showModal();
  }

  function close() {
    if (dlg && dlg.open) dlg.close();
  }

  function mount(opts) {
    ensureStyles();
    const o = opts || {};
    const host = typeof o.container === "string" ? document.querySelector(o.container) : o.container;
    if (!host) return null;
    const prev = host.querySelector(".msa-wrap");
    if (prev) prev.remove();

    const wrap = document.createElement("div");
    wrap.className = "msa-wrap";
    wrap.dataset.theme = o.theme || "light";
    if (o.fixed) {
      wrap.style.position = "fixed";
      wrap.style.top = o.top || "14px";
      wrap.style.right = o.right || "16px";
    }

    const explicitAuth = typeof o.authenticated === "boolean" ? o.authenticated : Boolean(o.name && o.onLogout);
    // Always probe main origin when autoProbe !== false so even local-authed sub-sites inherit the real unified avatar & role!
    const shouldProbe = o.autoProbe !== false;

    const render = (probedUser) => {
      const isAuthed = explicitAuth || Boolean(probedUser);
      const displayName = (explicitAuth ? o.name : "") || probedUser?.username || (isAuthed ? "成员" : "访客");
      const role = (explicitAuth ? o.role : "") || (probedUser ? (probedUser.isAdmin ? "管理员" : (probedUser.isFamily ? "家人" : "")) : (isAuthed ? "" : "未登录"));
      const avatarUrl = resolveAvatarUrl(o.avatarUrl || probedUser?.avatar || "");
      const initial = (explicitAuth && o.initial ? o.initial : String(displayName || "M").slice(0, 1).toUpperCase()).slice(0, 2);

      const avatarInner = avatarUrl
        ? `<img src="${esc(avatarUrl)}" alt="${esc(displayName)}" data-fallback="${esc(initial || "M")}">`
        : (isAuthed ? esc(initial || "M") : ICONS.guest);

      const roleClass = role === "家人" ? " is-family" : (role === "未登录" ? " is-guest" : "");
      const roleBadge = role ? `<span class="msa-role${roleClass}">${esc(role)}</span>` : "";

      const extraHtml = (o.extraItems || []).map((it, idx) => {
        const ico = it.iconHtml || ICONS.dot;
        return it.href
          ? `<a class="msa-item" role="menuitem" href="${esc(it.href)}">${ico}<span>${esc(it.label)}</span></a>`
          : `<button type="button" class="msa-item" role="menuitem" data-msa-extra="${idx}">${ico}<span>${esc(it.label)}</span></button>`;
      }).join("");

      const primaryItem = isAuthed
        ? `<button type="button" class="msa-item" role="menuitem" data-msa-act="security">${ICONS.shield}<span>账户安全</span></button>`
        : `<button type="button" class="msa-item" role="menuitem" data-msa-act="login">${ICONS.login}<span>登录账号</span></button>`;

      const logoutHtml = isAuthed
        ? `<div class="msa-foot"><button type="button" class="msa-item is-danger" role="menuitem" data-msa-act="logout">${ICONS.logout}<span>退出登录</span></button></div>`
        : "";

      const wasOpen = wrap.classList.contains("is-open");
      wrap.innerHTML = `
        <button type="button" class="msa-avatar" aria-haspopup="menu" aria-expanded="${wasOpen ? "true" : "false"}" title="${esc(displayName)}">${avatarInner}</button>
        <div class="msa-menu" role="menu">
          <div class="msa-head"><span class="msa-head-name">${esc(displayName)}</span>${roleBadge}</div>
          <div class="msa-list">
            ${primaryItem}
            ${extraHtml}
          </div>
          ${logoutHtml}
        </div>
      `;

      const btn = wrap.querySelector(".msa-avatar");
      const avImg = btn.querySelector("img");
      if (avImg) avImg.addEventListener("error", () => { btn.textContent = avImg.dataset.fallback || "M"; }, { once: true });
      btn.addEventListener("click", (ev) => { ev.stopPropagation(); show(); });
      wrap.querySelector('[data-msa-act="security"]')?.addEventListener("click", () => {
        wrap.classList.remove("is-open");
        open("security");
      });
      wrap.querySelector('[data-msa-act="login"]')?.addEventListener("click", () => {
        wrap.classList.remove("is-open");
        if (typeof o.onLogin === "function") o.onLogin();
        else open("security");
      });
      wrap.querySelector('[data-msa-act="logout"]')?.addEventListener("click", async () => {
        wrap.classList.remove("is-open");
        if (typeof o.onLogout === "function") {
          await o.onLogout();
        } else {
          await triggerUnifiedLogout();
        }
      });
      (o.extraItems || []).forEach((it, idx) => {
        if (it.onClick) {
          wrap.querySelector(`[data-msa-extra="${idx}"]`)?.addEventListener("click", () => {
            wrap.classList.remove("is-open");
            it.onClick();
          });
        }
      });
    };

    let hideTimer = null;
    const show = () => {
      clearTimeout(hideTimer);
      wrap.classList.add("is-open");
      wrap.querySelector(".msa-avatar")?.setAttribute("aria-expanded", "true");
    };
    const hide = () => {
      hideTimer = setTimeout(() => {
        wrap.classList.remove("is-open");
        wrap.querySelector(".msa-avatar")?.setAttribute("aria-expanded", "false");
      }, 140);
    };
    wrap.addEventListener("pointerenter", show);
    wrap.addEventListener("pointerleave", hide);
    document.addEventListener("pointerdown", (ev) => {
      if (!wrap.contains(ev.target)) {
        wrap.classList.remove("is-open");
        wrap.querySelector(".msa-avatar")?.setAttribute("aria-expanded", "false");
      }
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        wrap.classList.remove("is-open");
        wrap.querySelector(".msa-avatar")?.setAttribute("aria-expanded", "false");
      }
    });

    render(cachedUser || null);
    host.appendChild(wrap);

    if (shouldProbe) {
      const updater = (u) => {
        if (!document.body.contains(wrap)) { mountedUpdaters.delete(updater); return; }
        render(u);
      };
      mountedUpdaters.add(updater);
      if (cachedUser === undefined) ensureProbeFrame();
    }
    return wrap;
  }

  const api = { __v: 5, open, close, mount, logout: triggerUnifiedLogout, EMBED_URL };
  window.MoroisAccountSecurity = api;
  window.SuperAgentAccountMenu = api;

  const cs = document.currentScript;
  if (cs && cs.hasAttribute("data-auto-mount")) {
    const runMount = () => {
      const targetSel = cs.getAttribute("data-target") || "";
      const theme = cs.getAttribute("data-theme") || "light";
      const target = targetSel ? document.querySelector(targetSel) : null;
      mount({ container: target || document.body, theme, fixed: !target, autoProbe: true });
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", runMount);
    else runMount();
  }
})();
