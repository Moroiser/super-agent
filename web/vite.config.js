import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { hotOriginsFromEnv } from "../shared/verticals.js";
import { PRODUCT_BRAND, PRODUCT_NAME } from "../shared/identity.js";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

export default defineConfig(({ mode }) => {
  const repoRoot = resolve(import.meta.dirname, "..");
  const env = loadEnv(mode, repoRoot, "");
  const configured = (name, fallback) =>
    Object.hasOwn(process.env, name)
      ? process.env[name]
      : (Object.hasOwn(env, name) ? env[name] : fallback);
  const publicOrigin = new URL(
    configured("SUPER_AGENT_PUBLIC_ORIGIN", "https://www.example.org"),
  ).origin;

  const brand = configured("SUPER_AGENT_BRAND", PRODUCT_BRAND).trim() || PRODUCT_BRAND;
  const cookieDomain = configured("SUPER_AGENT_COOKIE_DOMAIN", "").trim().toLowerCase().replace(/^\./, "");
  if (cookieDomain && !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(cookieDomain)) {
    throw new Error("SUPER_AGENT_COOKIE_DOMAIN must be a DNS domain");
  }
  const basePath = "/desktop/";
  const faviconVersion = createHash("sha256")
    .update(readFileSync(resolve(import.meta.dirname, "public/favicon.svg")))
    .digest("hex").slice(0, 12);
  return {
    plugins: [
      react(),
      {
        name: "brand-html",
        transformIndexHtml(html) {
          const escaped = brand.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
          return html.replaceAll("__SITE_BRAND__", escaped).replaceAll("__PRODUCT_NAME__", PRODUCT_NAME).replaceAll("__PUBLIC_BASE__", basePath).replaceAll("__FAVICON_VERSION__", faviconVersion).replaceAll("__COOKIE_DOMAIN__", cookieDomain);
        },
      },
    ],
    base: basePath,
    define: {
      __SUPER_AGENT_FAVICON_VERSION__: JSON.stringify(faviconVersion),
      __SUPER_AGENT_INSTANCE__: JSON.stringify({
        brand,
        icpFiling: configured("SUPER_AGENT_ICP_FILING", "").trim(),
        publicSecurityFiling: configured("SUPER_AGENT_PUBLIC_SECURITY_FILING", "").trim(),
        catalogProjects: configured("SUPER_AGENT_CATALOG_PROJECTS", null),
        fields: configured("SUPER_AGENT_FIELDS", ""),
        externalProjects: { mcsm: configured("SUPER_AGENT_MCSM_URL", ""), mcskin: configured("SUPER_AGENT_MCSKIN_URL", "") },
        forumOrigin: configured("SUPER_AGENT_HOST_MAIN_COMMUNITY", ""),
        mainCommunityOrigin: configured("SUPER_AGENT_HOST_MAIN_COMMUNITY", "").trim()
          || configured("SUPER_AGENT_MAIN_COMMUNITY_ORIGIN", "").trim(),
        publicOrigin,
        uiLocale: configured("SUPER_AGENT_UI_LOCALE", "en"),
        legacySessionKeys: configured("SUPER_AGENT_LEGACY_SESSION_KEYS", ""),
        hotOrigins: hotOriginsFromEnv({...env, ...process.env}),
      }),
    },
    server: {
      // 领域分类等共享定义放在仓库的 shared/ 目录，开发服务器需要放行上层目录。
      fs: { allow: [resolve(import.meta.dirname), repoRoot] },
      proxy: {
        "/api/v2": { target: "http://127.0.0.1:3011" },
        "/media": { target: "http://127.0.0.1:3011" },
        ...Object.fromEntries(
          ["/platform", "/tools"].map((p) => [
            p,
            { target: publicOrigin, changeOrigin: true },
          ]),
        ),
      },
    },
    build: { target: "es2022" },
  };
});
