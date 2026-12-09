import React from "react";

// Shared visual skeleton for community posts, vertical news and field cards.
// Domain-specific content stays in callers; spacing/title/meta/action rhythm lives here.
export function ContentCard({ children, className = "", ...props }) {
  return (
    <article className={`post feed-card content-card ${className}`.trim()} {...props}>
      {children}
    </article>
  );
}

export function ContentCardTitle({ children, className = "", ...props }) {
  return (
    <button type="button" className={`post-title content-card-title ${className}`.trim()} {...props}>
      {children}
    </button>
  );
}

export function ContentCardMeta({ identity, actions, className = "" }) {
  return (
    <footer className={`card-meta content-card-meta ${className}`.trim()}>
      <div className="content-card-identity">{identity}</div>
      <div className="content-card-actions">{actions}</div>
    </footer>
  );
}

export function ContentCardAction({ icon: Icon, active = false, count, label, className = "", ...props }) {
  return (
    <button
      type="button"
      className={`card-like content-card-action${active ? " active" : ""} ${className}`.trim()}
      {...props}
    >
      {Icon ? <Icon className="action-glyph" size={16} /> : null}
      {count != null ? <span>{count}</span> : label ? <span className="content-card-action-label">{label}</span> : null}
    </button>
  );
}
