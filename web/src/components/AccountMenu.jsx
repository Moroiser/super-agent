import React from "react";
import {
  Info,
  LogIn,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ServerCog,
  BookOpen,
  Home,
  Images,
  UserRound,
} from "lucide-react";
import { Avatar } from "./ui";
import FloatingPopover from "./FloatingPopover";
import { useApp } from "../lib/state";
import { route } from "../lib/api";
import { instance } from "../config/instance";
import { portalHref } from "../config/site";

function MenuLink({ href, icon: Icon, children, close, baseOrigin }) {
  const destination = portalHref(href, baseOrigin);
  const [targetPath, targetQuery = ""] = href.split("?");
  const current = location.pathname === targetPath &&
    (targetPath !== "/account" ||
      (targetQuery ? location.search.includes("tab=settings") : !location.search.includes("tab=settings")));
  return (
    <a
      className="studio-button studio-button--neutral studio-menu-action"
      role="menuitem"
      aria-current={current ? "page" : undefined}
      href={destination}
      onClick={(event) => {
        if (
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        if (new URL(destination, location.origin).origin !== location.origin) return;
        event.preventDefault();
        close();
        route(href);
      }}
    >
      <span className="account-menu-icon" aria-hidden="true"><Icon size={14} strokeWidth={2} /></span>
      <span className="account-menu-label">{children}</span>
    </a>
  );
}

export default function AccountMenu() {
  const { session, setAuth } = useApp();
  const mainForum = instance.forumOrigin === location.origin;

  return (
    <FloatingPopover
      className="account-menu"
      triggerClassName="account-trigger"
      panelClassName="account-popover"
      role="menu"
      align="end"
      label={session ? "个人与管理菜单" : "登录与更多"}
      trigger={
        session ? <Avatar user={session} size="md" /> : <UserRound size={18} />
      }
    >
      {({ close }) =>
        session ? (
          <>
            <div className="account-popover-group" aria-label="个人空间" role="group">
              <span className="account-menu-heading">个人空间</span>
              <MenuLink close={close} href="/account" icon={UserRound}>个人中心</MenuLink>
              <MenuLink close={close} href="/store" icon={ShoppingBag}>狗狗币商店</MenuLink>
              <MenuLink close={close} href="/account?tab=settings" icon={Settings}>账号与安全</MenuLink>
              {session.isFamily && !mainForum && [
                { href: session.familyHomeUrl, label: instance.uiLocale.startsWith("zh") ? "家庭空间" : "Family Space", Icon: Home },
                { href: session.familyPhotosUrl, label: instance.uiLocale.startsWith("zh") ? "家庭相册" : "Media Gallery", Icon: Images },
              ].map(({ href, label, Icon }) => href && (
                <a
                  key={label}
                  className="studio-button studio-button--neutral studio-menu-action"
                  role="menuitem"
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={close}
                >
                  <span className="account-menu-icon" aria-hidden="true"><Icon size={14} strokeWidth={2} /></span>
                  <span className="account-menu-label">{label}</span>
                </a>
              ))}
            </div>
            {session.role === "admin" && !mainForum && (
              <div className="account-popover-group" aria-label="管理员操作" role="group">
                <span className="account-menu-heading">管理员操作</span>
                <MenuLink close={close} href="/admin" icon={ShieldCheck}>站点管理</MenuLink>
                {[
                  { href: session.ownerConsoleUrl, label: "Server 管理台" },
                  { href: session.agentConsoleUrl, label: "智能体后台" },
                ].map(({ href, label }) => href && (
                  <a key={label} className="studio-button studio-button--neutral studio-menu-action"
                    role="menuitem"
                    href={href}
                    target={href === session.ownerConsoleUrl ? undefined : "_blank"}
                    rel={href === session.ownerConsoleUrl ? undefined : "noopener noreferrer"}
                    onClick={close}>
                    <span className="account-menu-icon" aria-hidden="true"><ServerCog size={14} strokeWidth={2} /></span>
                    <span className="account-menu-label">{label}</span>
                  </a>
                ))}
              </div>
            )}
            <div className="account-popover-group account-popover-footer" aria-label="站点信息" role="group">
              <MenuLink close={close} href="/sources" icon={BookOpen} baseOrigin={mainForum ? instance.publicOrigin : undefined}>关于与来源</MenuLink>
            </div>
          </>
        ) : (
          <>
            <button
              type="button"
              className="studio-button studio-button--neutral studio-menu-action"
              role="menuitem"
              onClick={() => {
                close();
                setAuth(true);
              }}
            >
              <span className="account-menu-icon" aria-hidden="true"><LogIn size={14} strokeWidth={2} /></span>
              <span className="account-menu-label">登录 / 注册</span>
            </button>
            <MenuLink close={close} href="/sources" icon={Info}>
              关于与来源
            </MenuLink>
          </>
        )
      }
    </FloatingPopover>
  );
}
