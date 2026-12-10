import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Atom,
  ChartNoAxesColumn,
  CircuitBoard,
  Database,
  FileText,
  FlaskConical,
  HeartPulse,
  LibraryBig,
  Layers,
  Link,
  Monitor,
  Newspaper,
  Radiation,
  ScanLine,
  Server,
  Paintbrush,
  Warehouse,
} from "lucide-react";
import { instance } from "../config/instance";
import {
  kinds,
  projectsForArea,
  projectRoute,
  sectionForArea,
  projectSorts,
  visibleProjectsForSession,
} from "../config/site";
import { Empty, PageNav, PageShell, Tabs } from "../components/ui";
import Masonry from "../components/Masonry";
import { FacetToolbar } from "../components/FacetToolbar";
import { taxonomyById } from "../../../shared/taxonomy-registry.js";
import { route, api, readSession, NAVIGATION_EVENT } from "../lib/api";
import { useApp } from "../lib/state";

const icons = {
  atom: Atom,
  spectrum: ChartNoAxesColumn,
  activity: Activity,
  database: Database,
  layers: Layers,
  xray: ScanLine,
  face: ScanLine,
  skin: Paintbrush,
  server: Server,
  file: FileText,
  news: Newspaper,
  chart: ChartNoAxesColumn,
  circuit: CircuitBoard,
  flask: FlaskConical,
  medicine: HeartPulse,
  library: LibraryBig,
  safety: Radiation,
  reactor: Warehouse,
};

const FACET_KEYS = ["domain", "subdomain", "application", "resource", "sort"];
const DEFAULT_SELECTION = {
  domain: "all",
  subdomain: "all",
  application: "all",
  resource: "all",
  sort: "recommended",
};

// 与核资讯同一套做法：分面状态放在地址栏，刷新和分享都能恢复同一组条件。
function readSelection() {
  const params = new URLSearchParams(location.search);
  const next = { ...DEFAULT_SELECTION };
  for (const key of FACET_KEYS) next[key] = params.get(key) || DEFAULT_SELECTION[key];
  return next;
}

function selectionUrl(selection) {
  const params = new URLSearchParams();
  for (const key of FACET_KEYS)
    if (selection[key] !== DEFAULT_SELECTION[key]) params.set(key, selection[key]);
  const search = params.toString();
  return location.pathname + (search ? "?" + search : "");
}

function projectOpensNewTab(project) {
  return !projectRoute(project) && !project.ssoTicketPath && project.id !== "example-sso";
}

function ProjectAction({ project, fallback = instance.uiLocale.startsWith("zh") ? "打开" : "Open", size = 15 }) {
  const newTab = projectOpensNewTab(project);
  const Icon = newTab ? ArrowUpRight : ArrowRight;
  return <>{project.action || fallback}<Icon size={size} aria-hidden="true" />{newTab && <span className="sr-only">（在新标签页打开）</span>}</>;
}

export function ProjectLink({ project, children, className = "project-open" }) {
  const internal = projectRoute(project);
  const href = internal || project.href;
  const gym = project.id === "example-sso";
  const newTab = projectOpensNewTab(project);
  const ssoTicketPath = project.ssoTicketPath || (project.id === "example-sso" ? "/api/example-sso/ticket" : "");
  const ssoTicketParam = project.ssoTicketParam || "super-agent-ticket";
  const navigate = internal ? (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      route(internal);
    }
    : gym ? async (event) => {
        if (event.defaultPrevented) return;
        // Do not put the Super Agent bearer token into a link, cookie or third-party code.
        // The short-lived one-time ticket is carried only in the destination fragment.
        event.preventDefault();
        if (!readSession()?.token) { location.assign(href); return; }
        try {
          const issued = await api(ssoTicketPath, { method: "POST" });
          location.assign(href + "#" + ssoTicketParam + "=" + encodeURIComponent(issued.data.ticket));
        } catch {
          location.assign(href);
        }
      } : undefined;
  return (
    <a
      className={className}
      href={href}
      target={newTab ? "_blank" : undefined}
      rel={newTab ? "noopener noreferrer" : undefined}
      onClick={navigate}
    >
      {children || <ProjectAction project={project} fallback={instance.uiLocale.startsWith("zh") ? "打开项目" : "Open Project"} size={17} />}
    </a>
  );
}

export default function ProjectDirectory({ area }) {
  const { session } = useApp();
  const section = sectionForArea(area);
  const pool = useMemo(
    () => visibleProjectsForSession(projectsForArea(area), session),
    [area, session?.role],
  );
  if (!section) return <Empty>找不到这个项目目录。</Empty>;
  if (!pool.length)
    return (
      <PageShell title={section.label} description={section.description} className="directory-page">
        <Empty>这里还没有可用的应用。</Empty>
      </PageShell>
    );
  if (section.directoryMode === "faceted") {
    const taxonomy = taxonomyById(section.taxonomy);
    if (!taxonomy)
      return (
        <PageShell title={section.label} description={section.description} className="directory-page">
          <Empty>这个领域还没有注册可用的分类体系。</Empty>
        </PageShell>
      );
    return <FacetedDirectory section={section} pool={pool} taxonomy={taxonomy} />;
  }
  return <SimpleDirectory section={section} pool={pool} />;
}

// 分组目录与专业分面目录由 section.directoryMode 决定，不按领域名称写分支。
function readDirectoryGroup() {
  return new URLSearchParams(location.search).get("group") || "all";
}

function directoryGroupUrl(group) {
  const params = new URLSearchParams(location.search);
  if (group === "all") params.delete("group");
  else params.set("group", group);
  const search = params.toString();
  return location.pathname + (search ? "?" + search : "");
}

function SimpleDirectory({ section, pool }) {
  const [category, setCategory] = useState(readDirectoryGroup);
  const groups = (section.groups || [["all", "全部"]]).filter(
    ([id]) => id === "all" || pool.some((project) => project.group === id),
  );
  const selectedCategory = groups.some(([id]) => id === category) ? category : "all";
  const entries = pool.filter(
    (project) => selectedCategory === "all" || project.group === selectedCategory,
  );
  useEffect(() => {
    const restore = () => setCategory(readDirectoryGroup());
    restore();
    window.addEventListener("popstate", restore);
    window.addEventListener(NAVIGATION_EVENT, restore);
    return () => {
      window.removeEventListener("popstate", restore);
      window.removeEventListener(NAVIGATION_EVENT, restore);
    };
  }, [section.key]);
  const selectGroup = (next) => {
    setCategory(next);
    route(directoryGroupUrl(next));
  };
  return (
    <PageShell
      title={section.label}
      description={section.description}
      className="directory-page"
    >
      {groups.length > 1 && (
        <PageNav>
          <Tabs items={groups} value={selectedCategory} onChange={selectGroup} />
        </PageNav>
      )}
      <ProjectGrid entries={entries} layout={section.cardLayout} />
    </PageShell>
  );
}

function FacetedDirectory({ section, pool, taxonomy }) {
  const [selection, setSelection] = useState(readSelection);

  useEffect(() => {
    const next = selectionUrl(selection);
    if (next !== location.pathname + location.search) history.pushState({}, "", next);
  }, [selection]);
  useEffect(() => {
    const restore = () => setSelection(readSelection());
    window.addEventListener("popstate", restore);
    window.addEventListener(NAVIGATION_EVENT, restore);
    return () => {
      window.removeEventListener("popstate", restore);
      window.removeEventListener(NAVIGATION_EVENT, restore);
    };
  }, []);

  const matches = (project, key, value) => {
    if (value === "all") return true;
    if (key === "domain") return (project.domains || []).includes(value);
    if (key === "subdomain") return (project.subdomains || []).includes(value);
    if (key === "application") return (project.applications || []).includes(value);
    if (key === "resource") return (project.resources || []).includes(value);
    return true;
  };

  const entries = useMemo(() => {
    const filtered = pool.filter(
      (project) =>
        matches(project, "domain", selection.domain) &&
        matches(project, "subdomain", selection.subdomain) &&
        matches(project, "application", selection.application) &&
        matches(project, "resource", selection.resource),
    );
    const index = new Map(pool.map((project, order) => [project.id, order]));
    const sorted = [...filtered];
    if (selection.sort === "name") sorted.sort((a, b) => a.name.localeCompare(b.name, "zh"));
    else if (selection.sort === "updated")
      sorted.sort((a, b) =>
        String(b.updated || "").localeCompare(String(a.updated || "")) ||
        index.get(a.id) - index.get(b.id),
      );
    else
      sorted.sort(
        (a, b) => (a.featured ? 0 : 1) - (b.featured ? 0 : 1) || index.get(a.id) - index.get(b.id),
      );
    return sorted;
  }, [pool, selection]);

  // 数量按「不受当前筛选影响」的完整清单统计，导航不会随着点击跳动；
  // 数量为 0 的选项照常显示并弱化，保证两个页面的领域清单始终一致。
  const counts = useMemo(() => {
    const tally = (list, pick) => {
      const map = {};
      for (const project of pool)
        for (const id of pick(project)) map[id] = (map[id] || 0) + 1;
      return map;
    };
    return {
      domain: tally(pool, (project) => project.domains || []),
      subdomain: tally(pool, (project) => project.subdomains || []),
      application: tally(pool, (project) => project.applications || []),
      resource: tally(pool, (project) => project.resources || []),
    };
  }, [pool]);

  const change = (key) => (value) =>
    setSelection((current) =>
      key === "domain" ? { ...current, domain: value, subdomain: "all" } : { ...current, [key]: value },
    );

  const rows = useMemo(() => {
    const list = [
      {
        id: "sort",
        label: "排序",
        default: "recommended",
        options: projectSorts.map((item) => [item.id, item.label]),
        value: selection.sort,
        onChange: change("sort"),
      },
      {
        id: "application",
        label: "应用",
        options: [[taxonomy.allOption.id, "全部应用"], ...taxonomy.applications.map((item) => [item.id, item.label])],
        counts: counts.application,
        value: selection.application,
        onChange: change("application"),
      },
      {
        id: "resource",
        label: "资源",
        options: [[taxonomy.allOption.id, "全部资源"], ...taxonomy.resourceTypes.map((item) => [item.id, item.label])],
        counts: counts.resource,
        value: selection.resource,
        onChange: change("resource"),
      },
      {
        id: "domain",
        label: "领域",
        options: [[taxonomy.allOption.id, "全部领域"], ...taxonomy.domains.map((item) => [item.id, item.label])],
        counts: counts.domain,
        value: selection.domain,
        onChange: change("domain"),
      },
    ];
    // 「细分」紧跟领域，只有选中具体领域后才展开为第五行。
    if (selection.domain !== "all") {
      list.push({
        id: "subdomain",
        label: "细分",
        options: [
          [taxonomy.allOption.id, "全部细分"],
          ...taxonomy.subdomainsOf(selection.domain).map((item) => [item.id, item.label]),
        ],
        counts: counts.subdomain,
        value: selection.subdomain,
        onChange: change("subdomain"),
      });
    }
    return list;
  }, [selection, counts, change, taxonomy]);

  return (
    <PageShell
      title={section.label}
      description={section.description}
      className="directory-page"
    >
      <PageNav className="directory-toolbar">
        <FacetToolbar rows={rows} />
      </PageNav>
      <ProjectGrid entries={entries} layout="uniform-grid" />
    </PageShell>
  );
}

function ProjectCard({ project }) {
  const Icon = icons[project.icon] || Monitor;
  return (
    <ProjectLink project={project} className="project-card content-card">
      <header>
        <span className={"project-symbol " + project.icon}><Icon size={23} /></span>
        <div>
          <h2 title={project.name}>{project.name}</h2>
          <small>{project.author}</small>
        </div>
      </header>
      <p>{project.description}</p>
      {project.detail ? <p className="project-card-detail">{project.detail}</p> : null}
      <footer>
        <span className="project-kind">
          {project.kind === "official" ? <Link size={14} /> : <Monitor size={14} />}
          {kinds[project.kind]}
        </span>
        <span className="project-action"><ProjectAction project={project} /></span>
      </footer>
    </ProjectLink>
  );
}

function ProjectGrid({ entries, layout = "masonry" }) {
  if (!entries.length)
    return <p className="empty">这个组合下暂时没有项目，换个领域或应用看看。</p>;
  if (layout === "uniform-grid")
    return (
      <div className="project-grid">
        {entries.map((project) => <ProjectCard project={project} key={project.id} />)}
      </div>
    );
  return (
    <Masonry>
      {entries.map((project) => <ProjectCard project={project} key={project.id} />)}
    </Masonry>
  );
}
