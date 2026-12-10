import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import * as ToggleGroup from "@radix-ui/react-toggle-group";
import { ArrowLeft, ArrowUpRight, LoaderCircle } from "lucide-react";
import { useApp } from "../lib/state";
import { mediaUrl } from "../lib/api";
export function Button({ children, secondary = false, className = "", ...props }) {
  return (
    <button className={`button studio-button ${secondary ? "secondary" : "primary"} ${className}`.trim()} {...props}>
      {children}
    </button>
  );
}
export function PageHead({ title, description, children }) {
  return (
    <header className="page-head">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {children}
    </header>
  );
}
export function SectionHead({ title, description, children }) {
  return (
    <header className="section-head">
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {children}
    </header>
  );
}

export function PageShell({
  title,
  description,
  actions,
  children,
  className = "",
  ariaLabel,
  showHead = true,
}) {
  return (
    <section
      className={`page-shell ${className}`.trim()}
      aria-label={ariaLabel || title}
    >
      {showHead ? (
        <PageHead title={title} description={description}>{actions}</PageHead>
      ) : (
        <h1 className="sr-only">{title}</h1>
      )}
      <div className="page-shell-body">{children}</div>
    </section>
  );
}

export function PageNav({ children, className = "" }) {
  return <div className={`page-nav ${className}`.trim()}>{children}</div>;
}

export function PageSection({ title, description, actions, children, className = "", surface = false }) {
  return (
    <section className={`page-section${surface ? " page-section-surface" : ""} ${className}`.trim()}>
      {(title || description || actions) && (
        <SectionHead title={title} description={description}>{actions}</SectionHead>
      )}
      {children}
    </section>
  );
}
// counts 存在时，选项后面显示该维度的数量；为 0 的选项仍然保留并弱化显示，
// 保证分类体系稳定，不随当前数据多少变化。
export function Tabs({ items, value, onChange, label = "页面选项", counts }) {
  const tabsRef = useRef(null);
  useLayoutEffect(() => {
    const root = tabsRef.current;
    if (!root) return undefined;
    const align = () => {
      const active = root.querySelector('[data-state="on"]');
      if (!active || root.scrollWidth <= root.clientWidth) return;
      const box = root.getBoundingClientRect();
      const selected = active.getBoundingClientRect();
      // Reveal only the selected tab; never scroll the whole document.
      if (selected.right > box.right) {
        root.scrollLeft += selected.right - box.right + 2;
      } else if (selected.left < box.left) {
        root.scrollLeft += selected.left - box.left - 2;
      }
    };
    align();
    window.addEventListener("resize", align);
    return () => window.removeEventListener("resize", align);
  }, [value]);
  return (
    <ToggleGroup.Root
      ref={tabsRef}
      className="tabs glass-island"
      type="single"
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next);
      }}
      aria-label={label}
    >
      {items.map(([id, label]) => (
        <ToggleGroup.Item
          key={id}
          value={id}
          className={
            (value === id ? "selected" : "") +
            (counts && !counts[id] ? " is-empty" : "")
          }
        >
          <span className="tab-text">{label}</span>
          {counts && id !== "all" && counts[id] ? (
            <span className="tab-count">{counts[id]}</span>
          ) : null}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
// 卡片右上角的浮层徽标：数量、视频等提示共用一套几何规则。
// 只给图标或单个字符时接近正圆，内容变长后向右固定、向左延展成胶囊。
export function MediaBadge({ icon: Icon, iconFill = "currentColor", children, label, className = "" }) {
  return (
    <span
      className={`media-badge${Icon && !children ? " is-icon" : ""}${className ? " " + className : ""}`}
      aria-label={label}
      title={label}
    >
      {Icon && <Icon size={13} fill={iconFill} strokeWidth={iconFill === "none" ? 2.2 : 1.8} aria-hidden="true" />}
      {children != null && children !== "" && (
        <span className="media-badge-text">{children}</span>
      )}
    </span>
  );
}
export function Empty({ children = "这里还没有内容。" }) {
  return <div className="empty">{children}</div>;
}
export function Status({ loading, error }) {
  return loading ? (
    <div className="loading" role="status">
      <LoaderCircle size={18} className="spin" /> 正在读取…
    </div>
  ) : error ? (
    <p className="error" role="alert">
      {error}
    </p>
  ) : null;
}
export function AuthGate({ children, description }) {
  const { session, setAuth } = useApp();
  return session?.token ? (
    children
  ) : (
    <section className="auth-gate">
      <img className="auth-gate-brand" src={import.meta.env.BASE_URL + "favicon.svg?v=" + __SUPER_AGENT_FAVICON_VERSION__} width="52" height="52" alt="" aria-hidden="true" />
      <h2>登录后继续</h2>
      <p>{description || "浏览和公共工具无需登录；涉及个人记录、互动或专属工作区时请登录。"}</p>
      <Button onClick={() => setAuth(true)}>登录 / 注册</Button>
    </section>
  );
}
const avatarSizes = new Set(["xs", "sm", "md", "lg", "xl"]);

export function Avatar({ user, size = "sm" }) {
  const token = avatarSizes.has(size) ? size : null;
  const className = `avatar${token ? ` avatar-${token}` : ""}`;
  const style = token ? undefined : { width: size, height: size };
  return user?.avatar ? (
    <img
      className={className}
      style={style}
      src={mediaUrl(user.avatar)}
      alt=""
      decoding="async"
      draggable="false"
      onError={(e) => {
        e.currentTarget.onerror = null;
        e.currentTarget.src = "/desktop/avatar.svg";
      }}
    />
  ) : (
    <span className={`${className} letter`} style={style} aria-hidden="true">
      {user?.username?.slice(0, 1) || "墨"}
    </span>
  );
}
export function External({ href, children, ...props }) {
  return (
    <a
      className="external"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      {...props}
    >
      {children}
      <ArrowUpRight size={16} />
    </a>
  );
}
export function Modal({
  title,
  onClose,
  children,
  wide = false,
  className = "",
  closeLabel = "返回",
  compactHeader = false,
}) {
  const ref = useRef();
  const timer = useRef();
  const [closing, setClosing] = useState(false);
  function close() {
    if (closing) return;
    setClosing(true);
    timer.current = setTimeout(onClose, 160);
  }
  useEffect(() => {
    const previous = document.activeElement;
    ref.current.showModal();
    ref.current.focus({ preventScroll: true });
    return () => {
      clearTimeout(timer.current);
      previous?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      aria-label={title}
      className={
        "modal " +
        (wide ? "wide " : "") +
        className +
        (closing ? " is-closing" : "")
      }
      ref={ref}
      tabIndex={-1}
      onCancel={(e) => {
        if (e.target !== ref.current) return;
        e.preventDefault();
        e.stopPropagation();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <header className={compactHeader ? "modal-header-compact" : undefined}>
        <h2 className={compactHeader ? "sr-only" : undefined}>{title}</h2>
        <button
          className="modal-return"
          aria-label={closeLabel}
          onClick={close}
        >
          <ArrowLeft size={18} />
          <span className={compactHeader ? "sr-only" : undefined}>
            {closeLabel}
          </span>
        </button>
      </header>
      {children}
    </dialog>
  );
}
