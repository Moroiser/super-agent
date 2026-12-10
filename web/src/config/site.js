// Public framework site & application directory configuration.
// Field sections are derived dynamically from installed Field Packs and
// SUPER_AGENT_FIELDS. Replace or extend PROJECTS for your own instance.
import { includesCatalogProject } from "../../../shared/catalog-projects.js";
import { enabledVerticals, verticalSections, verticalModuleBySectionKey } from "../../../shared/verticals.js";
import { instance } from "./instance.js";
import instanceCatalog from "./instance-catalog.json" with { type: "json" };

const activeVerticals = enabledVerticals(instance.fieldIds, instance.hotOrigins);
const verticalSectionMap = Object.fromEntries(
  verticalSections(instance.fieldIds, instance.hotOrigins).map((section) => [section.key, section]),
);

const customSections = instanceCatalog?.sections && typeof instanceCatalog.sections === "object" ? instanceCatalog.sections : {};
const isZhLocale = instance.uiLocale.startsWith("zh");
export const site = {
  brand: instance.brand,
  sections: {
    home: {
      key: "home",
      label: customSections.home?.label || (isZhLocale ? "社区" : "Community"),
      path: "/community",
      view: "feed",
      description: "Community posts, notes, and shared updates.",
    },
    ...verticalSectionMap,
    onlineProjects: {
      key: "onlineProjects",
      label: customSections.onlineProjects?.label || (isZhLocale ? "应用" : "Applications"),
      path: "/online-projects",
      view: "directory",
      area: "onlineProjects",
      directoryMode: "grouped",
      cardLayout: "uniform-grid",
      ...(Array.isArray(customSections.onlineProjects?.projectIds) ? { projectIds: customSections.onlineProjects.projectIds } : {}),
      description: customSections.onlineProjects?.description || (isZhLocale ? "跨领域工具与独立升级的原生应用目录。" : "Cross-domain tools and independently upgradeable native applications."),
      groups: customSections.onlineProjects?.groups || [
        ["all", isZhLocale ? "全部" : "All"],
        ["analysis", isZhLocale ? "分析" : "Analysis"],
        ["creative", isZhLocale ? "创作" : "Creative"],
        ["tools", isZhLocale ? "工具" : "Tools"],
      ],
    },
  },
  media: {
    imageCount: 6,
    imageFileMegabytes: 8,
    imageTotalMegabytes: 20,
    videoFileMegabytes: 20,
    videoMaxSeconds: 180,
    videoUploadTimeoutMilliseconds: 240_000,
  },
};

export const portal = {
  brand: site.brand,
  home: site.sections.home,
  onlineProjects: site.sections.onlineProjects,
};

export const kinds = isZhLocale ? {
  native: "原生应用",
  system: "内置工具",
  official: "官方服务",
} : {
  native: "Native App",
  system: "Built-in",
  official: "Official Service",
};

export const projectSorts = Object.freeze(isZhLocale ? [
  { id: "recommended", label: "推荐" },
  { id: "updated", label: "最近更新" },
  { id: "name", label: "名称" },
] : [
  { id: "recommended", label: "Recommended" },
  { id: "updated", label: "Updated" },
  { id: "name", label: "Name" },
]);

const PROJECTS = [
  {
    id: "example-reference",
    name: "Example Upstream Reference",
    area: "examplePlaza",
    kind: "official",
    author: "Example Upstream",
    domains: [],
    subdomains: [],
    applications: [],
    resources: ["platform-service"],
    group: "references",
    updated: "2026-12-08",
    icon: "library",
    description: "Links an external authoritative reference without duplicating upstream UI.",
    detail: "Configured via your Instance Profile catalog list.",
    href: "https://example.org/",
    source: "https://example.org/",
    keywords: "example reference upstream",
    action: "Open",
    featured: true,
  },
  {
    id: "example-tool",
    name: "Example Native Workbench",
    area: "examplePlaza",
    kind: "native",
    author: "Open Source Upstream",
    domains: [],
    subdomains: [],
    applications: [],
    resources: ["analysis-software"],
    group: "tools",
    updated: "2026-12-08",
    icon: "activity",
    description: "Illustrates mounting an independently upgradeable native web tool in a Field Pack.",
    detail: "Retains upstream identity, license, and native upgrade path.",
    href: "https://example.org/",
    externalApp: true,
    source: "https://example.org/",
    keywords: "example native tool workbench",
    action: "Open",
    featured: true,
  },
  {
    id: "example-app",
    name: "Example Standalone App",
    area: "onlineProjects",
    kind: "official",
    author: site.brand,
    domains: [],
    subdomains: [],
    applications: [],
    resources: ["platform-service"],
    group: "tools",
    updated: "2026-12-08",
    icon: "layers",
    description: "Sample application card for the Core-only Applications directory.",
    detail: "Published only when explicitly listed in your Instance Profile.",
    href: "https://example.org/",
    source: "https://example.org/",
    keywords: "example app directory",
    action: "Open",
    featured: true,
  },
];

const DECLARATIVE_PROJECTS = Array.isArray(instanceCatalog?.projects) && instanceCatalog.projects.length > 0
  ? instanceCatalog.projects.map((item) => {
      const next = { ...item };
      if (next.externalProjectKey) {
        const resolved = instance.externalProjects[next.externalProjectKey];
        if (resolved) next.href = resolved;
        else if (next.requireExternalProject) return null;
      }
      return next;
    }).filter(Boolean)
  : PROJECTS;

export const projects = DECLARATIVE_PROJECTS.flatMap((project) => {
  if ((project.externalApp && !project.href) || !includesCatalogProject(instance.catalogProjectIds, project.id)) return [];
  const directoryAreas = [...new Set([
    project.area,
    ...Object.values(site.sections)
      .filter((section) => section.view === "directory" && section.projectIds?.includes(project.id))
      .map((section) => section.key),
  ])].filter((area) => site.sections[area]?.view === "directory");
  if (!directoryAreas.length) return [];
  return [{ ...project, primaryArea: project.area, area: directoryAreas[0], directoryAreas: Object.freeze(directoryAreas) }];
});

export function projectsForArea(area) {
  return projects.filter((project) => project.directoryAreas.includes(area));
}

const firstApplicationModule = activeVerticals
  .flatMap((vertical) => vertical.modules)
  .find((module) => module.enabled !== false && module.view === "directory");

export const defaultApplicationSection = firstApplicationModule
  ? site.sections[firstApplicationModule.sectionKey]
  : site.sections.onlineProjects;

export const sections = Object.values(site.sections);

export function portalHref(path, baseOrigin) {
  return baseOrigin ? new URL(path, new URL(baseOrigin).origin).href : path;
}

export const NATIVE_NEWS_MOBILE_QUERY = "(max-width: 960px)";
export function publicNativeNewsTarget(section, _mobile = true) {
  return section?.view === "news" && !section.adminOnly &&
    (/^\/(?!\/)/.test(section.externalUrl || "") || (Boolean(section.nativeHotPath) && /^https:\/\//i.test(section.externalUrl || "")))
    ? section.externalUrl
    : null;
}

export function externalSectionTarget(pathname) {
  for (const section of sections) {
    if (!section.externalUrl) continue;
    if (pathname === section.path || section.legacyPaths?.includes(pathname))
      return section.externalUrl;
  }
  return null;
}

export const primarySections = [
  site.sections.home,
  ...activeVerticals
    .filter((vertical) => vertical.modules.some((module) => module.enabled !== false))
    .map((vertical) => {
      const first = vertical.modules.find((module) => module.enabled !== false);
      return {
        key: `vertical:${vertical.id}`,
        label: vertical.label,
        shortLabel: vertical.shortLabel || vertical.label,
        path: first?.path || "/",
        verticalId: vertical.id,
        sectionKeys: vertical.modules
          .filter((module) => module.enabled !== false)
          .map((module) => module.sectionKey),
      };
    }),
  site.sections.onlineProjects,
];

export function sectionForArea(area) {
  return site.sections[area];
}

export function projectRoute(project) {
  if (!project || project.kind === "official" || project.externalApp === true) return null;
  return `${sectionForArea(project.area).path}/${project.routeId || project.id}`;
}

export function visibleProjectsForSession(list, session) {
  return list.filter((project) => !project.adminOnly || session?.role === "admin");
}

export function projectByPath(pathname) {
  return projects.find((project) => {
    const current = projectRoute(project);
    if (!current) return false;
    if (current === pathname) return true;
    if (project.primaryArea === project.area) return false;
    const former = verticalModuleBySectionKey(project.primaryArea)?.module;
    return former?.view === "directory" &&
      pathname === former.path + "/" + (project.routeId || project.id);
  });
}


export const projectDisplayNames = Object.freeze(
  instanceCatalog?.projectDisplayNames && typeof instanceCatalog.projectDisplayNames === "object"
    ? instanceCatalog.projectDisplayNames
    : {},
);
