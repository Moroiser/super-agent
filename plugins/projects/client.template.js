window.__ModuleLoader__.load({
  id: PROJECT.packageName,
  factory(require) {
    const React = require("react");
    const h = React.createElement;
    function Icon() { return h("span", { "aria-hidden": true }, PROJECT.kind === "community" ? "◉" : "↗"); }
    function Website() {
      return h("iframe", { src: PROJECT.url, title: PROJECT.label, referrerPolicy: "no-referrer",
        style: { border: 0, display: "block", width: "100%", height: "100%" } });
    }
    function apply(ctx) {
      const id = PROJECT.packageName;
      if (PROJECT.kind === "community") {
        ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: id }, Website));
        ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
          name: "sidebar.panellist", id, order: PROJECT.order, label: PROJECT.label
        }, Icon));
        ctx.slots.inject("plugins.detail.actions", () => ctx.slots.register({
          name: "plugins.detail.actions", id, order: 20, inject: () => ({ packageName: id })
        }, ({ subject }) => subject?.pkg?.name === id && (subject.kind === "bundle" || subject.row?.moduleName === id)
          ? h("button", { onClick: () => ctx.layout.selectPanel(id) }, "打开" + PROJECT.label) : null));
        return;
      }
      const target = new URL(PROJECT.url);
      const sameOrigin = target.origin === window.location.origin;
      const normalizePath = value => value.replace(/\/+$/, "") || "/";
      const isDshSelf = sameOrigin && normalizePath(target.pathname) === normalizePath(window.location.pathname);
      const canEmbed = PROJECT.embed !== false && !sameOrigin;
      const originalSite = text => h("a", {
        href: PROJECT.url, target: "_blank", rel: "noopener noreferrer"
      }, text);

      function openProject() {
        const mounted = ctx.sidebarRight?.mounted;
        if (!mounted) {
          ctx.layout.selectPanel(id);
          return;
        }

        // The plugin manager covers the conversation. Restore its surface before opening a tab.
        ctx.layout.selectPanel(null);
        const navigation = ctx.layout.beginNavigation();
        let unsubscribe = () => {};
        let timeout;
        const cleanup = () => {
          clearTimeout(timeout);
          unsubscribe();
          navigation.removeEventListener("abort", cleanup);
        };
        const showStandalone = () => {
          cleanup();
          if (!navigation.aborted) ctx.layout.selectPanel(id);
        };
        const openWhenMounted = () => {
          if (navigation.aborted || !mounted.getSnapshot()) return;
          cleanup();
          try { ctx.sidebarRight.openTab("browser", { params: { url: PROJECT.url } }); }
          catch { showStandalone(); }
        };

        navigation.addEventListener("abort", cleanup, { once: true });
        unsubscribe = mounted.subscribe(openWhenMounted);
        timeout = setTimeout(showStandalone, 1200);
        openWhenMounted();
      }

      function Panel() {
        if (canEmbed) return h(Website);
        return h("section", { style: { padding: "1.25rem", display: "grid", gap: "0.75rem" } },
          h("h2", null, PROJECT.label),
          h("p", { role: "status" }, isDshSelf
            ? "不能把 DSH 宿主自身作为项目页面，请配置网站上的项目正式地址。"
            : "该项目不能在 DSH 内嵌浏览器中显示。"),
          isDshSelf ? null : originalSite("访问原站 ↗"));
      }
      ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: id }, Panel));
      if (PROJECT.sidebar) ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
        name: "sidebar.panellist", id, order: PROJECT.order, label: PROJECT.label }, Icon));
      ctx.slots.inject("plugins.detail.actions", () => ctx.slots.register({
        name: "plugins.detail.actions", id, order: 20, inject: () => ({ packageName: id }) },
        ({ subject }) => {
          if (subject?.pkg?.name !== id || (subject.kind !== "bundle" && subject.row?.moduleName !== id)) return null;
          if (isDshSelf) return h("button", { onClick: () => ctx.layout.selectPanel(id) }, "打开" + PROJECT.label);
          if (!canEmbed) return originalSite("访问原站 ↗");
          return h("button", { onClick: openProject }, "打开" + PROJECT.label);
        }));
    }
    return { name: PROJECT.packageName, inject: PROJECT.kind === "community" ? ["slots", "layout"] : ["slots", "layout", "sidebarRight"], apply };
  },
});
