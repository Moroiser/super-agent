import React, { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { MessageCircle, PenLine } from "lucide-react";
import { Provider, useApp } from "./lib/state";
import { route, NAVIGATION_EVENT } from "./lib/api";
import { canonicalPath, resolveView } from "./lib/view-resolver";
import { Button, PageShell, Status } from "./components/ui";
import Auth from "./components/Auth";
import AccountMenu from "./components/AccountMenu";
import { PortalPolish } from "./components/PortalPolish";
import VerticalMenu from "./components/VerticalMenu";
import CommunityMenu from "./components/CommunityMenu";
import Feed, { Compose, PostDetail } from "./features/Feed";
import ProjectDirectory from "./features/ProjectDirectory";
import {
  projectByPath,
  projectRoute,
  projects,
  primarySections,
  portalHref,
  NATIVE_NEWS_MOBILE_QUERY,
  sections,
  site,
} from "./config/site";
import { instance } from "./config/instance";
import "./theme.css";
import "./styles.css";
import "./portal.css";
import "./immersive.css";
import "./theme-variants.css";
import "./portal-light.css";

const MemberSearch = lazy(() => import("./features/MemberSearch"));
const Workbench = lazy(() => import("./features/Workbench"));
const Tools = lazy(() => import("./features/Tools"));
const Messages = lazy(() => import("./features/Messages"));
const Account = lazy(() => import("./features/Account"));
const Store = lazy(() =>
  import("./features/Account").then((module) => ({ default: module.Store })),
);
const Person = lazy(() =>
  import("./features/Account").then((module) => ({ default: module.Person })),
);
const Admin = lazy(() => import("./features/Admin"));
const Sources = lazy(() => import("./features/Sources"));
const HotControl = lazy(() => import("./features/HotControl"));
const NativeSection = lazy(() => import("./features/NativeSection"));
const AppSsoHandoff = lazy(() => import("./features/AppSsoHandoff"));
const OidcAuthorize = lazy(() => import("./features/OidcAuthorize"));

const { home, onlineProjects } = site.sections;
const nuclearPlaza = site.sections.nuclearPlaza || null;
const nuclearNews = site.sections.nuclearNews || null;
const nuclearAdmin = site.sections.nuclearAdmin || null;

function clearRetiredWorkbenchStorage() {
  try {
    const prefix = "super_agent_recent_work_v1:";
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index);
      if (key?.startsWith(prefix)) localStorage.removeItem(key);
    }
  } catch {
    // Storage may be unavailable in restricted browser contexts.
  }
}

function readRoute() {
  const path = canonicalPath(location.pathname);
  if (path !== location.pathname)
    history.replaceState({}, "", path + location.search + location.hash);
  return {
    path,
    params: new URLSearchParams(location.search),
  };
}

function migrateLegacyHash() {
  const raw = location.hash.slice(1);
  if (!raw.startsWith("/")) return;
  const [path, query = ""] = raw.split("?");
  let next = path;
  if (path === "/square" || path === "/overview" || path === "/community") next = home.path;
  if (path === "/nuclear") next = nuclearPlaza?.path || home.path;
  if (path === "/projects") next = onlineProjects.path;
  if (path.startsWith("/workbench/")) {
    const project = projects.find((item) => item.id === path.split("/")[2]);
    next = projectRoute(project) || home.path;
  }
  if (path === "/tools") {
    next = query.includes("tab=editor")
      ? projectRoute(projects.find((item) => item.id === "transport"))
      : nuclearPlaza?.path || onlineProjects.path;
  }
  if (path === "/research") {
    next = query.includes("tab=dsa")
      ? projectRoute(projects.find((item) => item.id === "dsa"))
      : nuclearNews?.path || home.path;
  }
  history.replaceState(
    {},
    "",
    next + (query && path === "/square" ? `?${query}` : ""),
  );
}


function SiteLink({ href, onClick, ...props }) {
  return (
    <a
      href={href}
      onClick={(event) => {
        onClick?.(event);
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        if (new URL(href, location.origin).origin !== location.origin) return;
        event.preventDefault();
        route(href);
      }}
      {...props}
    />
  );
}

function SiteFooter() {
  const { icpFiling, publicSecurityFiling } = instance;
  if (!icpFiling && !publicSecurityFiling) return null;
  const code = publicSecurityFiling.match(/([0-9]+)号?$/u)?.[1];
  const policeUrl = "https://beian.mps.gov.cn/" + (code ? "#/query/webSearch?code=" + code : "");

  return (
    <footer className="site-footer">
      <div>
        {icpFiling && <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener">{icpFiling}</a>}
        {publicSecurityFiling && <a href={policeUrl} target="_blank" rel="noopener">{publicSecurityFiling}</a>}
      </div>
    </footer>
  );
}

function ExternalRedirect({ href }) {
  useEffect(() => {
    window.location.replace(href);
  }, [href]);
  return <Status loading />;
}

function App() {
  const { session, auth, setAuth, compose, setCompose, requireUser, toast } =
    useApp();
  const [current, setCurrent] = useState(readRoute);
  const [background, setBackground] = useState(null);
  const routeRef = useRef(current);
  const feedScroll = useRef(0);
  const primaryNavRef = useRef(null);

  useEffect(() => {
    const change = () => {
      const next = readRoute();
      const previous = routeRef.current;
      if (next.path.startsWith("/post/") && previous.path === home.path) {
        feedScroll.current = window.scrollY;
        setBackground(previous);
      } else if (!next.path.startsWith("/post/")) {
        setBackground(null);
        requestAnimationFrame(() =>
          window.scrollTo({
            top:
              previous.path.startsWith("/post/") && next.path === home.path
                ? feedScroll.current
                : 0,
            behavior: "instant",
          }),
        );
      }
      routeRef.current = next;
      setCurrent(next);
    };
    window.addEventListener("popstate", change);
    window.addEventListener(NAVIGATION_EVENT, change);
    return () => {
      window.removeEventListener("popstate", change);
      window.removeEventListener(NAVIGATION_EVENT, change);
    };
  }, []);

  useEffect(() => {
    clearRetiredWorkbenchStorage();
    migrateLegacyHash();
    if (location.hash) {
      history.replaceState({}, "", location.pathname + location.search);
      window.dispatchEvent(new Event(NAVIGATION_EVENT));
    }
    if (current.params.has("login") || current.params.has("register"))
      setAuth(true);
    if (current.params.has("post"))
      route(`/post/${current.params.get("post")}`, { replace: true });
  }, []);

  const visibleRoute =
    background && current.path.startsWith("/post/") ? background : current;
  const feedSort = visibleRoute.params.get("sort") || "latest";
  const view = resolveView(visibleRoute, { mobileNativeNews: window.matchMedia(NATIVE_NEWS_MOBILE_QUERY).matches });
  const mainForum = instance.forumOrigin === location.origin;
  const isZh = instance.uiLocale.startsWith("zh");
  const communityLabel = mainForum ? (isZh ? "公共社区" : "Public Community") : (isZh ? "自建社区" : "Community");
  const navigation = primarySections;
  const activeSection = view.section;
  const activePrimarySection = view.sectionConfig?.verticalId
    ? `vertical:${view.sectionConfig.verticalId}`
    : activeSection;
  useLayoutEffect(() => {
    const nav = primaryNavRef.current;
    if (!nav) return undefined;
    const updateNavOverflow = () => {
      const maxScroll = Math.max(0, nav.scrollWidth - nav.clientWidth);
      const hasOverflow = maxScroll > 2;
      nav.parentElement?.toggleAttribute("data-nav-more-left", hasOverflow && nav.scrollLeft > 2);
      nav.parentElement?.toggleAttribute("data-nav-more-right", hasOverflow && nav.scrollLeft < maxScroll - 2);
      nav.setAttribute("aria-label", hasOverflow ? "主要导航，可横向滚动查看更多领域" : "主要导航");
    };
    const alignSelectedNavigation = () => {
      if (nav.scrollWidth > nav.clientWidth) {
        const selected = nav.querySelector(
          ":scope > a.selected, :scope > .vertical-menu.selected > .floating-popover-trigger, :scope > .community-menu.selected > .floating-popover-trigger",
        );
        if (selected) {
          const navRect = nav.getBoundingClientRect();
          const selectedRect = selected.getBoundingClientRect();
          // Move the inner navigation rail only. Never scroll the document.
          if (selectedRect.right > navRect.right) {
            nav.scrollLeft += selectedRect.right - navRect.right + 8;
          } else if (selectedRect.left < navRect.left) {
            nav.scrollLeft += selectedRect.left - navRect.left - 8;
          }
        }
      }
      updateNavOverflow();
    };
    alignSelectedNavigation();
    nav.addEventListener("scroll", updateNavOverflow, { passive: true });
    window.addEventListener("resize", alignSelectedNavigation);
    return () => {
      nav.removeEventListener("scroll", updateNavOverflow);
      window.removeEventListener("resize", alignSelectedNavigation);
    };
  }, [activePrimarySection, current.path]);

  const currentProject = projectByPath(current.path);
  const title =
    currentProject?.name ||
    sections.find((item) => item.key === activeSection)?.label ||
    {
      sources: "关于与来源",
      admin: "站点管理",
      post: "动态详情",
      people: "个人主页",
      account: "个人中心",
      "sso-handoff": "账号连接",
      "oidc-authorize": "家人账号授权",
      store: "商店",
      messages: "消息",
    }[view.type] ||
    (view.type === "not-found" ? "页面不存在" : "首页");

  useEffect(() => {
    document.title = `${site.brand} · ${view.type === "feed" ? communityLabel : title}`;
  }, [title, communityLabel, view.type]);

  useEffect(() => {
    const legacyAdminTab = current.path === "/admin" ? current.params.get("tab") : null;
    if (["sources", "workflow"].includes(legacyAdminTab))
      route(`${nuclearAdmin?.path || "/admin"}?tab=${legacyAdminTab}`, { replace: true });
  }, [current.path, current.params.toString()]);

  const isEmbed = view.type === "account" && visibleRoute.params.get("embed") === "1";

  return (
    <>
      <div
        className={`app-body${["workbench", "native-section"].includes(view.type) ? " native-open" : ""}${isEmbed ? " embed-mode" : ""}`}
      >
        {!isEmbed && <a className="portal-skip-link" href="#main-content">跳到正文</a>}
        {!isEmbed && (
        <header className="portal-header">
          <div className="portal-header-inner">
              <div className="portal-navigation-island glass-island">
                <SiteLink
                  className="portal-brand"
                  href={mainForum ? "/community" : home.path}
                  aria-label={site.brand}
                >
                  <img className="portal-brand-icon" src={import.meta.env.BASE_URL + "favicon.svg?v=" + __SUPER_AGENT_FAVICON_VERSION__} width="32" height="32" alt="" aria-hidden="true" />
                  <span className="brand-full">{site.brand}</span>
                </SiteLink>
                <div className="portal-nav-rail">
                  <nav ref={primaryNavRef} className="portal-nav" aria-label="主要导航">
                    {navigation.map((item) =>
                      item.key === "home" ? (
                        <CommunityMenu label={communityLabel} publicCommunity={instance.mainCommunityOrigin} localCommunity={instance.publicOrigin} mainForum={mainForum} key={item.key} current={feedSort} active={activePrimarySection === item.key} />
                      ) : item.verticalId ? (
                        <VerticalMenu
                          key={item.key}
                          verticalId={item.verticalId}
                          currentSectionKey={activeSection}
                          active={activePrimarySection === item.key}
                          baseOrigin={mainForum ? instance.publicOrigin : undefined}
                        />
                      ) : (
                        <SiteLink
                          key={item.key}
                          href={portalHref(item.path, mainForum ? instance.publicOrigin : undefined)}
                          className={activePrimarySection === item.key ? "selected" : ""}
                          aria-label={item.label}
                          aria-current={
                            activePrimarySection === item.key ? "page" : undefined
                          }
                        >
                          <span className="nav-label-long">{item.key === "onlineProjects" ? (isZh ? "应用" : "Apps") : item.label}</span>
                          <span className="nav-label-short" aria-hidden="true">
                            {item.key === "onlineProjects" ? (isZh ? "应用" : "Apps") : item.shortLabel || item.label}
                          </span>
                        </SiteLink>
                      ),
                    )}
                  </nav>
                </div>
              </div>
              <div className="portal-actions glass-island">
                <SiteLink
                  className="icon"
                  href="/messages"
                  aria-label="消息与好友"
                  title="消息与好友"
                >
                  <MessageCircle size={19} />
                </SiteLink>
                <Button
                  aria-label="发布动态"
                  onClick={() => requireUser(() => setCompose({}))}
                >
                  <PenLine size={15} />
                  <span className="publish-label">{isZh ? "发布" : "New Post"}</span>
                </Button>
                <AccountMenu key={session?.id || "guest"} />
              </div>
          </div>
        </header>
        )}
        <main className="main-content" id="main-content" data-view={view.type} tabIndex={-1} style={isEmbed ? { paddingTop: 12, paddingBottom: 24 } : undefined}>
          <Suspense fallback={<Status loading />}>
            {view.type === "native-section" ? (
              <NativeSection url={view.externalUrl} key={view.key} title={view.sectionConfig?.label || "领域服务"} adminField={view.sectionConfig?.adminOnly && view.sectionConfig?.view === "admin" ? view.sectionConfig.verticalId : null} />
            ) : view.type === "directory" ? (
              <ProjectDirectory area={view.sectionConfig?.area || view.section} />
            ) : view.type === "workbench" ? (
              <Workbench id={view.project.id} />
            ) : view.type === "transport" ? (
              <Tools key={session?.id || "guest"} tab="editor" query="" />
            ) : view.type === "external" ? (
              <ExternalRedirect href={view.externalUrl} />
            ) : view.type === "messages" ? (
              <Messages
                key={session?.id || "guest"}
                tab={visibleRoute.params.get("tab") || "chat"}
                relation={visibleRoute.params.get("relation") || "friends"}
                id={visibleRoute.params.get("id") || ""}
              />
            ) : view.type === "sso-handoff" ? (
              <AppSsoHandoff />
            ) : view.type === "oidc-authorize" ? (
              <OidcAuthorize />
            ) : view.type === "account" ? (
              <Account tab={visibleRoute.params.get("tab") || "wallet"} />
            ) : view.type === "store" ? (
              <Store tab={visibleRoute.params.get("tab") || "gifts"} />
            ) : view.type === "admin" ? (
              <Admin scope={view.sectionConfig?.adminScope || "system"} />
            ) : view.type === "hot-control" ? (
              <HotControl fieldId={view.sectionConfig?.adminScope || view.sectionConfig?.verticalId} />
            ) : view.type === "sources" ? (
              <Sources tab={visibleRoute.params.get("tab") || "overview"} />
            ) : view.type === "post" ? (
              <PostDetail id={current.path.split("/")[2]} />
            ) : view.type === "people" ? (
              <Person id={current.path.split("/")[2]} />
            ) : view.type === "not-found" ? (
              <PageShell title="页面不存在" className="not-found-page">
                <p>这个地址没有对应的页面。可以返回社区动态，或通过顶栏选择领域与应用。</p>
                <SiteLink href={home.path} className="studio-button secondary">返回社区动态</SiteLink>
              </PageShell>
            ) : (
              visibleRoute.params.has("members") ? <MemberSearch /> : <Feed requestedSort={feedSort} query={visibleRoute.params.get("q") || ""} />
            )}
          </Suspense>
        </main>

        {!isEmbed && <SiteFooter />}
      </div>
      {!isEmbed && <PortalPolish hideFloating={view.type === "native-section" || view.type === "workbench"} />}
      {auth && <Auth />}
      {background && current.path.startsWith("/post/") && (
        <PostDetail
          id={current.path.split("/")[2]}
          onClose={() => history.back()}
        />
      )}
      {compose && <Compose />}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}

class Boundary extends React.Component {
  state = { error: false };

  static getDerivedStateFromError() {
    return { error: true };
  }

  componentDidMount() {
    this.resetOnNavigation = () => {
      if (this.state.error) this.setState({ error: false });
    };
    window.addEventListener("popstate", this.resetOnNavigation);
    window.addEventListener(NAVIGATION_EVENT, this.resetOnNavigation);
  }

  componentWillUnmount() {
    window.removeEventListener("popstate", this.resetOnNavigation);
    window.removeEventListener(NAVIGATION_EVENT, this.resetOnNavigation);
  }

  render() {
    return this.state.error ? (
      <div className="empty">
        <h1>页面暂时无法显示</h1>
        <p>可以返回上一页，或重新加载当前页面。</p>
        <div className="actions">
          <Button secondary onClick={() => history.back()}>返回</Button>
          <Button onClick={() => location.reload()}>重新加载</Button>
        </div>
      </div>
    ) : (
      this.props.children
    );
  }
}

createRoot(document.getElementById("root")).render(
  <Boundary>
    <Provider>
      <App />
    </Provider>
  </Boundary>,
);
