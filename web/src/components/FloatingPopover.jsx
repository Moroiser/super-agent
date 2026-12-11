import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const ANCHOR_GAP = 6;
const VIEWPORT_GAP = 8;
const MENU_ITEM_SELECTOR = [
  '[role="menuitem"]:not([aria-disabled="true"]):not(:disabled)',
  '[role="menuitemradio"]:not([aria-disabled="true"]):not(:disabled)',
  '[role="menuitemcheckbox"]:not([aria-disabled="true"]):not(:disabled)',
].join(", ");

export default function FloatingPopover({
  trigger,
  children,
  className = "",
  triggerClassName = "",
  panelClassName = "",
  matchTriggerWidth = false,
  minPanelWidth = 0,
  align = "start",
  hover = true,
  label,
  role = "dialog",
}) {
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const closeTimer = useRef(null);
  const hoverOpenTimer = useRef(null);
  const pendingMenuFocus = useRef(null);
  const openedAtRef = useRef(0);
  const suppressHoverRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [panelStyle, setPanelStyle] = useState(null);

  const cancelClose = () => clearTimeout(closeTimer.current);
  const cancelHoverOpen = () => clearTimeout(hoverOpenTimer.current);

  const focusMenuItem = (target) => {
    const items = [...(panelRef.current?.querySelectorAll(
      MENU_ITEM_SELECTOR,
    ) || [])];
    if (!items.length) return;
    const current = items.indexOf(document.activeElement);
    const index = target === "first" ? 0
      : target === "last" ? items.length - 1
      : (current + target + items.length) % items.length;
    items[index].focus();
  };

  useLayoutEffect(() => {
    if (!open || role !== "menu" || !pendingMenuFocus.current || !panelStyle) return undefined;
    const target = pendingMenuFocus.current;
    pendingMenuFocus.current = null;
    // Wait until the positioning pass has committed its visible style. Running
    // this effect on `open` alone can consume the pending focus while the portal
    // is still hidden, leaving keyboard users on the trigger with no menu focus.
    focusMenuItem(target);
    return undefined;
  }, [open, role, panelStyle]);


  const close = ({ focus = false } = {}) => {
    cancelClose();
    cancelHoverOpen();
    pendingMenuFocus.current = null;
    setOpen(false);
    if (focus) requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const openFromHover = (event) => {
    if (!hover || event.pointerType !== "mouse") return;
    if (suppressHoverRef.current) return;
    cancelClose();
    cancelHoverOpen();
    // Defer hover opening slightly so quick pointer transit does not flash menus.
    hoverOpenTimer.current = setTimeout(() => {
      openedAtRef.current = Date.now();
      setOpen(true);
    }, 130);
  };

  const closeFromHover = (event) => {
    if (!hover || event.pointerType !== "mouse") return;
    suppressHoverRef.current = false;
    cancelHoverOpen();
    cancelClose();
    closeTimer.current = setTimeout(() => setOpen(false), 140);
  };

  useEffect(() => () => {
    cancelClose();
    cancelHoverOpen();
  }, []);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent(open ? "super-agent:popover-open" : "super-agent:popover-close"));
    return () => {
      if (open) window.dispatchEvent(new CustomEvent("super-agent:popover-close"));
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const outside = (event) => {
      if (rootRef.current?.contains(event.target)) return;
      if (panelRef.current?.contains(event.target)) return;
      close();
    };
    const escape = (event) => {
      if (role === "menu" && event.key === "Tab") {
        close();
        return;
      }
      if (event.key !== "Escape") return;
      event.preventDefault();
      close({ focus: true });
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open, role]);

  useLayoutEffect(() => {
    if (!open) {
      setPanelStyle(null);
      return undefined;
    }

    const position = () => {
      const triggerNode = triggerRef.current;
      const panel = panelRef.current;
      if (!triggerNode || !panel) return;

      const triggerRect = triggerNode.getBoundingClientRect();
      const panelRect = panel.getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = document.documentElement.clientHeight;
      // A short label does not dictate a narrow menu: preserve readable rows.
      const measuredWidth = matchTriggerWidth
        ? Math.min(viewportWidth - VIEWPORT_GAP * 2, Math.max(triggerRect.width, minPanelWidth))
        : panelRect.width;
      const desiredLeft = align === "end"
        ? triggerRect.right - measuredWidth
        : triggerRect.left;
      const maxLeft = Math.max(
        VIEWPORT_GAP,
        viewportWidth - VIEWPORT_GAP - measuredWidth,
      );
      const left = Math.min(Math.max(desiredLeft, VIEWPORT_GAP), maxLeft);
      // Measure the full content even when the current panel is already
      // scrolling, so a later resize can expand it again.
      const naturalHeight = panel.scrollHeight + panel.offsetHeight - panel.clientHeight;
      const availableBelow = Math.max(0, viewportHeight - VIEWPORT_GAP - triggerRect.bottom - ANCHOR_GAP);
      const availableAbove = Math.max(0, triggerRect.top - ANCHOR_GAP - VIEWPORT_GAP);
      const openAbove = naturalHeight > availableBelow && availableAbove > availableBelow;
      const availableHeight = Math.floor(openAbove ? availableAbove : availableBelow);
      const displayedHeight = Math.min(naturalHeight, availableHeight);
      const top = openAbove
        ? Math.max(VIEWPORT_GAP, triggerRect.top - ANCHOR_GAP - displayedHeight)
        : Math.max(VIEWPORT_GAP, triggerRect.bottom + ANCHOR_GAP);
      const triggerCenter = triggerRect.left + triggerRect.width / 2;
      const anchorX = Math.min(92, Math.max(8, ((triggerCenter - left) / measuredWidth) * 100));

      setPanelStyle({
        position: "fixed",
        ...(matchTriggerWidth ? { width: Math.round(measuredWidth) + "px" } : {}),
        left: `${Math.round(left)}px`,
        top: `${Math.round(top)}px`,
        maxHeight: availableHeight + "px",
        right: "auto",
        bottom: "auto",
        visibility: "visible",
        transformOrigin: `${anchorX.toFixed(2)}% ${openAbove ? "100%" : "0%"}`,
      });
    };

    const closeOnScroll = (event) => {
      if (panelRef.current?.contains(event.target)) return;
      close();
    };

    const frame = requestAnimationFrame(position);
    // Menu content may change without viewport resize (facet options, auth).
    // Reposition when the actual panel size changes as well.
    const panelObserver = typeof ResizeObserver === "undefined"
      ? null : new ResizeObserver(position);
    if (panelRef.current) panelObserver?.observe(panelRef.current);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", closeOnScroll, true);
    return () => {
      cancelAnimationFrame(frame);
      panelObserver?.disconnect();
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", closeOnScroll, true);
    };
  }, [align, open, matchTriggerWidth, minPanelWidth]);

  const panel = open ? (
    <div
      ref={panelRef}
      className={`floating-popover-panel floating-popover-portal align-${align} ${panelClassName}`.trim()}
      role={role}
      aria-label={label}
      style={panelStyle || {
        position: "fixed",
        left: 0,
        top: 0,
        visibility: "hidden",
      }}
      onPointerEnter={cancelClose}
      onPointerLeave={closeFromHover}
      onKeyDown={(event) => {
        if (role !== "menu") return;
        const items = [...(panelRef.current?.querySelectorAll(
          MENU_ITEM_SELECTOR,
        ) || [])];
        if (!items.length) return;
        const current = items.indexOf(document.activeElement);
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          focusMenuItem(event.key === "ArrowDown" ? (current < 0 ? "first" : 1)
            : (current < 0 ? "last" : -1));
        } else if (event.key === "Home" || event.key === "End") {
          event.preventDefault();
          focusMenuItem(event.key === "Home" ? "first" : "last");
        }
      }}
    >
      {typeof children === "function" ? children({ close }) : children}
    </div>
  ) : null;

  return (
    <div
      className={`floating-popover ${open ? "is-open" : ""} ${className}`.trim()}
      ref={rootRef}
      onPointerEnter={openFromHover}
      onPointerLeave={closeFromHover}
    >
      <button
        type="button"
        ref={triggerRef}
        className={`floating-popover-trigger ${triggerClassName}`.trim()}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup={role === "menu" ? "menu" : "dialog"}
        onKeyDown={(event) => {
          if (role !== "menu" || !["ArrowDown", "ArrowUp"].includes(event.key)) return;
          event.preventDefault();
          cancelHoverOpen();
          const target = event.key === "ArrowUp" ? "last" : "first";
          if (open) focusMenuItem(target);
          else {
            pendingMenuFocus.current = target;
            setOpen(true);
          }
        }}
        onClick={(event) => {
          cancelHoverOpen();
          if (!open) {
            suppressHoverRef.current = false;
            openedAtRef.current = Date.now();
            if (role === "menu" && event.detail === 0)
              pendingMenuFocus.current = "first";
            setOpen(true);
          } else if (event.detail === 0 || Date.now() - openedAtRef.current >= 150) {
            // Clicking an already-open trigger dismisses it cleanly and holds hover
            // suppressed until the pointer leaves, matching native macOS/Apple menus.
            suppressHoverRef.current = true;
            close();
          }
        }}
      >
        {trigger}
      </button>
      {panel && createPortal(panel, document.body)}
    </div>
  );
}
