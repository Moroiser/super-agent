// Canonical route-to-view resolution; no navigation side effects.
import { externalSectionTarget, projectByPath, publicNativeNewsTarget, sections, site } from "../config/site.js";

const LEGACY_FEED_PATHS = new Set(["/overview", "/"]);

export function canonicalPath(pathname) {
  const original = String(pathname || "/");
  let normalized = original;
  while (normalized.length > 1 && normalized.endsWith("/")) normalized = normalized.slice(0, -1);
  return LEGACY_FEED_PATHS.has(normalized) ? site.sections.home.path : normalized;
}

export function resolveView(current, { mobileNativeNews = false } = {}) {
  const pathname = canonicalPath(current.path);
  const project = projectByPath(pathname);
  if (project) {
    return {
      key: project.area + ":" + project.id,
      type: project.view || "workbench",
      section: project.area,
      sectionConfig: site.sections[project.area] || null,
      project,
    };
  }
  const externalUrl = externalSectionTarget(pathname);
  if (externalUrl) {
    const section = sections.find((item) => pathname === item.path || item.legacyPaths?.includes(pathname));
    return {
      key: "external:" + (section?.key || pathname),
      type: ((section?.adminOnly && section?.view === 'admin') || externalUrl.startsWith('/') || Boolean(section?.nativeHotPath)) && !publicNativeNewsTarget(section, mobileNativeNews) ? 'native-section' : 'external',
      externalUrl, section: section?.key || null, sectionConfig: section || null,
    };
  }
  const section = sections.find(
    (item) => pathname === item.path || (item.key === "home" && pathname === "/square"),
  );
  if (section) {
    return {
      key: section.key,
      type: section.view || (section.key === "home" ? "home" : "directory"),
      section: section.key,
      sectionConfig: section,
    };
  }
  if (pathname === "/account/sso-handoff") {
    return { key: "sso-handoff", type: "sso-handoff", section: null };
  }
  if (pathname === "/account/oidc-authorize") {
    return { key: "oidc-authorize", type: "oidc-authorize", section: null };
  }
  const [, segment, id, extra] = pathname.split("/");
  const fixed = {
    account: "account", store: "store", messages: "messages",
    admin: "admin", sources: "sources",
  };
  const type = !id && fixed[segment]
    || (!extra && id && (segment === "post" || segment === "people") ? segment : null);
  return {
    key: type || "not-found",
    type: type || "not-found",
    section: segment === "post" ? "home" : null,
  };
}
