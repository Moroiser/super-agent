import React from "react";
import { ChevronDown } from "lucide-react";
import FloatingPopover from "./FloatingPopover";
import { useApp } from "../lib/state";
import { route } from "../lib/api";
import { instance } from "../config/instance";

const modes = [["latest", "最新"], ["hot", "热门"], ["following", "关注"]];
export default function CommunityMenu({ label = instance.uiLocale.startsWith("zh") ? "社区动态" : "Community", publicCommunity, localCommunity, mainForum, active = false, current = "latest" }) {
  const { requireUser } = useApp();
  return (
    <FloatingPopover
      className={"vertical-menu community-menu" + (active ? " selected" : "")}
      panelClassName="vertical-menu-panel"
      matchTriggerWidth
      minPanelWidth={180}
      role="menu"
      label="选择社区和动态排序"
      trigger={<><span>{label}</span><ChevronDown size={12} aria-hidden="true" /></>}
    >
      {({ close }) => <>
        {publicCommunity && [[publicCommunity, "Public Community", mainForum], [localCommunity, "Community", !mainForum]].map(([origin, name, selected]) => (
          <a key={name} href={new URL("/community", origin).href} role="menuitem"
            className={"studio-button studio-button--neutral studio-menu-action" + (selected ? " selected" : "")}
            aria-current={selected ? "location" : undefined}>{name}</a>
        ))}
        {publicCommunity && <hr className="community-menu-divider" />}
        <a role="menuitem" href="/community?members=1" className="studio-button studio-button--neutral studio-menu-action">查找成员</a>
        {modes.map(([value, label]) => (
        <a key={value} href={"/community?sort=" + value} role="menuitem"
          aria-current={active && value === current ? "page" : undefined}
          className={`studio-button studio-button--neutral studio-menu-action${active && value === current ? " selected" : ""}`}
          onClick={(event) => {
            if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            close();
            const navigate = () => route(value === "latest" ? "/community" : "/community?sort=" + value);
            value === "following" ? requireUser(navigate) : navigate();
          }}
        >{label}</a>
      ))}
      </>}
    </FloatingPopover>
  );
}
