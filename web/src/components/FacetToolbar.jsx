import React from "react";
import { Check, ChevronDown, SlidersHorizontal } from "lucide-react";
import FloatingPopover from "./FloatingPopover";

function currentLabel(row) {
  return row.options.find(([value]) => value === row.value)?.[1] || row.value;
}

function ChoicePopover({ row }) {
  if (!row || row.options.length < 2) return null;
  return (
    <FloatingPopover
      className="choice-popover"
      panelClassName="choice-popover-panel"
      role="menu"
      label={row.label}
      trigger={
        <>
          <span>{currentLabel(row)}</span>
          <ChevronDown size={14} aria-hidden="true" />
        </>
      }
    >
      {({ close }) =>
        row.options.map(([value, label]) => {
          const selected = row.value === value;
          return (
            <button
              type="button"
              role="menuitemradio"
              aria-checked={selected}
              className={selected ? "selected" : ""}
              key={value}
              onClick={() => {
                row.onChange(value);
                close({ focus: true });
              }}
            >
              <span>{label}</span>
              {selected && <Check size={15} aria-hidden="true" />}
            </button>
          );
        })
      }
    </FloatingPopover>
  );
}

function FilterPopover({ rows }) {
  const visible = rows.filter((row) => row.options.length > 1);
  if (!visible.length) return null;
  const selectedCount = visible.filter(
    (row) => row.value !== (row.default ?? "all"),
  ).length;

  return (
    <div className="facet-toolbar-filter">
      <FloatingPopover
        className="facet-popover"
        panelClassName="facet-popover-panel"
        align="start"
        label="筛选"
        trigger={
          <>
            <SlidersHorizontal size={15} aria-hidden="true" />
            <span>筛选</span>
            {selectedCount > 0 && <b>{selectedCount}</b>}
            <ChevronDown size={14} aria-hidden="true" />
          </>
        }
      >
        <div className="facet-popover-groups">
          {visible.map((row) => (
            <section
              className={`facet-popover-group ${row.id === "subdomain" ? "is-subdomain" : ""}`.trim()}
              key={row.id}
            >
              <strong>{row.label}</strong>
              <div className="facet-popover-options">
                {row.options.map(([value, label]) => {
                  const selectedOption = row.value === value;
                  const count = row.counts?.[value];
                  return (
                    <button
                      type="button"
                      className={selectedOption ? "selected" : ""}
                      key={value}
                      onClick={() => row.onChange(value)}
                    >
                      <span>{label}</span>
                      {row.counts && value !== "all" && count ? (
                        <small>{count}</small>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </FloatingPopover>
    </div>
  );
}

export function FacetToolbar({ rows, className = "" }) {
  const sort = rows.find((row) => row.id === "sort");
  const filters = rows.filter((row) => row.id !== "sort");
  if (!sort && !filters.length) return null;
  return (
    <div className={`facet-toolbar ${className}`.trim()}>
      <ChoicePopover row={sort} />
      <FilterPopover rows={filters} />
    </div>
  );
}
