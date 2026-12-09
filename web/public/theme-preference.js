/* Super Agent first-party visual theme: single canonical modern minimalist light skin.
 * No multi-theme switcher, no dependencies, no API calls, no auth data.
 * Synchronized into independent first-party shells via controlled design snapshot.
 * Never injects styles or scripts into upstream native applications.
 */
(function (win, doc) {
  "use strict";
  const DEFAULT_THEME = "studio";
  const candidates = Object.freeze([
    { id: DEFAULT_THEME, label: "极简浅白", description: "现代极简浅色界面" }
  ]);
  const key = "super_agent_ui_theme";
  const supported = (id) => id === DEFAULT_THEME;
  // The host's instance profile may explicitly allow a shared preference cookie.
  // Without a configured, matching domain the canonical theme still works locally.
  const cookieDomain = String(doc.currentScript?.dataset?.cookieDomain || "").trim().toLowerCase().replace(/^\./, "");
  const domain = win.location.hostname.toLowerCase();
  const validDomain = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(cookieDomain);
  const firstParty = validDomain && (domain === cookieDomain || domain.endsWith("." + cookieDomain));
  const existing = (doc.cookie || "").split(";").map((part) => part.trim())
    .find((part) => part.startsWith(key + "="));
  const saved = existing ? existing.slice(key.length + 1) : "";

  function apply(theme, { persist = false } = {}) {
    if (!supported(theme)) return false;
    doc.documentElement.dataset.superAgentTheme = theme;
    if (persist && firstParty && win.location.protocol === "https:") {
      doc.cookie = key + "=" + theme +
        "; Domain=" + cookieDomain + "; Path=/; Max-Age=31536000; SameSite=Lax; Secure";
    }
    if (typeof win.dispatchEvent === "function" && typeof win.CustomEvent === "function") {
      win.dispatchEvent(new win.CustomEvent("super_agent-theme-change", { detail: { theme } }));
    }
    return true;
  }

  win.SuperAgentTheme = {
    current: () => DEFAULT_THEME,
    choose: (theme) => apply(theme, { persist: true }),
    candidates: candidates.slice()
  };

  // Coerce any legacy multi-theme cookie (linen / porcelain / midnight) back to studio.
  const hadLegacyCookie = Boolean(saved && saved !== DEFAULT_THEME);
  apply(DEFAULT_THEME, { persist: hadLegacyCookie });
})(window, document);
