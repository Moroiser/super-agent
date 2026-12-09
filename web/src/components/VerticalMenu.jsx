import React from "react";
import { ChevronDown } from "lucide-react";
import { verticalById } from "../../../shared/verticals.js";
import { instance } from "../config/instance.js";
import { useApp } from "../lib/state";
import { route } from "../lib/api";
import { portalHref, publicNativeNewsTarget, NATIVE_NEWS_MOBILE_QUERY } from "../config/site";
import FloatingPopover from "./FloatingPopover";
import { verticalMenuEntries } from "./vertical-menu-model.js";

export default function VerticalMenu({ verticalId, currentSectionKey, active = false, baseOrigin }) {
  const { session } = useApp();
  const vertical = verticalById(verticalId, instance.hotOrigins);
  if (!vertical) return null;
  const entries = verticalMenuEntries(vertical, { admin: !baseOrigin && session?.role === "admin" });
  if (!entries.length) return null;
  return (
    <FloatingPopover
      className={`vertical-menu ${active ? "selected" : ""}`}
      panelClassName="vertical-menu-panel"
      matchTriggerWidth
      minPanelWidth={180}
      role="menu"
      label={vertical.label + "导航"}
      trigger={
        <>
          <span>{vertical.label}</span>
          <ChevronDown size={12} aria-hidden="true" />
        </>
      }
    >
      {({ close }) =>
        entries.map((entry) => {
          const module = entry.module;
          const selected = currentSectionKey === module.sectionKey;
          const nativeTarget = publicNativeNewsTarget(module, window.matchMedia(NATIVE_NEWS_MOBILE_QUERY).matches);
          const isFirstPartyNative = Boolean(
            (module.adminOnly && module.view === "admin") ||
            Boolean(module.nativeHotPath && module.externalUrl)
          );
          const href = nativeTarget
            ? portalHref(nativeTarget, baseOrigin)
            : isFirstPartyNative
              ? portalHref(module.path, baseOrigin)
              : module.externalUrl && !module.externalUrl.startsWith("/")
                ? module.externalUrl
                : portalHref(module.path, baseOrigin);
          const crossOrigin = !isFirstPartyNative && new URL(href, location.origin).origin !== location.origin;
          return (
            <a
              key={entry.slot}
              href={href}
              role="menuitem"
              aria-current={selected ? "page" : undefined}
              className={`studio-button studio-button--neutral studio-menu-action${selected ? " selected" : ""}`}
              title={entry.label}
              onClick={(event) => {
                if (
                  event.button !== 0 ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                )
                  return;
                close();
                // An externally mounted application must trigger a real navigation so the host edge
                // can hand the request to that application instead of the Super Agent SPA router.
                if (nativeTarget || (!isFirstPartyNative && (crossOrigin || (module.externalUrl && !module.externalUrl.startsWith("/"))))) return;
                event.preventDefault();
                route(module.path);
              }}
            >
              <span>{entry.label}</span>
            </a>
          );
        })
      }
    </FloatingPopover>
  );
}
