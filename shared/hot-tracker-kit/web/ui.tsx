import { useEffect, useRef, useState, type ReactNode } from "react";
import { IconCheck, IconChevronDown } from "@aihot/web/components/icons";
import { Presence } from "@aihot/web/components/ui/Presence";
import { useT } from "@aihot/web/lib/i18n";
import type { HighlightChip } from "../core";

export type PopOption = { value: string; label: string; count?: number };

export interface StageKpiItem {
  key: string;
  label: string;
  count: number;
  accentColor: string;
}

export interface TrackerSourceLink {
  label: string;
  href: string;
  title?: string;
}

export interface LandscapeItem {
  key: string;
  label: string;
  chipSummary: string;
  primary: number;
  secondary: number;
  tertiary: number;
  detail: ReactNode;
}

export interface LandscapeLegend {
  primary: string;
  secondary: string;
  tertiary: string;
}

/** 1. Unified tracker page header: left H1 title + right count & tracking badge + 1-line subtitle. */
export function TrackerHeader({
  title,
  description,
  totalLabel,
  aiTracker,
}: {
  title: string;
  description: string;
  totalLabel: string;
  aiTracker?: { signalCount: number; label?: string; checkedLabel?: string } | null;
}) {
  const t = useT();
  return (
    <header className="mb-3 space-y-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 data-page-title="" className="text-ui-heading-lg font-semibold leading-[1.3] text-ink">
          {title}
        </h1>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ui-caption-sm text-ink-4">
          <span className="num">{totalLabel}</span>
          {aiTracker && (
            <span
              className="inline-flex items-center gap-1 font-medium text-ok"
              title={
                aiTracker.checkedLabel
                  ? `${t("站内公开报道自动追踪，最近更新", "Automated live tracking, last updated")}: ${aiTracker.checkedLabel}`
                  : t("站内公开报道自动追踪", "Automated live tracking")
              }
            >
              <span className="size-1.5 rounded-full bg-ok" />
              {aiTracker.label ?? t("AI 线索", "AI leads")} {aiTracker.signalCount}
            </span>
          )}
        </div>
      </div>
      <p className="text-ui-caption leading-relaxed text-ink-3">{description}</p>
    </header>
  );
}

export function TrackerSearch({
  value,
  onChange,
  onSubmit,
  label,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (query: string) => void;
  label: string;
  placeholder: string;
}) {
  const t = useT();
  return (
    <form
      role="search"
      className="flex min-w-[180px] flex-1 items-center gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(value.trim());
      }}
    >
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="h-8 w-full min-w-0 rounded-full border border-line-strong bg-surface px-3 text-ui-caption text-ink outline-none placeholder:text-ink-4 focus:border-accent"
      />
      <button
        type="submit"
        className="h-8 shrink-0 rounded-full bg-accent px-3 text-ui-caption font-semibold text-accent-contrast transition-colors hover:bg-accent-ink press"
      >
        {t("搜索", "Search")}
      </button>
    </form>
  );
}

/** 2. Unified 4-card clickable stage KPI summary grid. */
export function StageKpiGrid({
  items,
  activeKey,
  onSelect,
  ariaLabel,
}: {
  items: readonly StageKpiItem[];
  activeKey: string;
  onSelect: (key: string) => void;
  ariaLabel?: string;
}) {
  const t = useT();
  return (
    <section
      className="mb-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4"
      aria-label={ariaLabel ?? t("全量阶段总览", "Stage summary")}
    >
      {items.map((item) => {
        const active = activeKey === item.key;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onSelect(active ? "" : item.key)}
            aria-pressed={active}
            className={`card flex items-baseline justify-between px-3.5 py-2 text-left transition-colors hover:border-line-strong ${
              active ? "ring-1 ring-accent" : ""
            }`}
          >
            <span className="text-ui-caption-sm text-ink-3">{item.label}</span>
            <span className="num text-ui-heading font-bold" style={{ color: item.accentColor }}>
              {item.count}
            </span>
          </button>
        );
      })}
    </section>
  );
}

/** 3. Unified collapsible global landscape strip with 3-color stacked progress bars across all Super Agent HOT facility trackers. */
export function LandscapeStrip({
  title,
  ariaLabel,
  items,
  activeKey,
  onSelect,
  legend,
  expanded,
  onToggle,
  maxCollapsedChips = 5,
  labelWidthClass = "grid-cols-[64px_1fr_auto]",
}: {
  title: string;
  ariaLabel?: string;
  items: readonly LandscapeItem[];
  activeKey: string;
  onSelect: (key: string) => void;
  legend: LandscapeLegend;
  expanded: boolean;
  onToggle: () => void;
  maxCollapsedChips?: number;
  labelWidthClass?: string;
}) {
  if (!items.length) return null;
  const maxTotal = Math.max(1, ...items.map((r) => r.primary + r.secondary + r.tertiary));

  return (
    <section className="card mb-2.5 px-3 py-2" aria-label={ariaLabel ?? title}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            className="inline-flex shrink-0 items-center gap-1 text-ui-caption-sm font-semibold text-ink hover:text-accent"
          >
            <span>{title}</span>
            <IconChevronDown size={12} className={`text-ink-4 transition-transform ${expanded ? "rotate-180" : ""}`} />
          </button>
          {!expanded && (
            <div className="flex flex-wrap items-center gap-1">
              {items.slice(0, maxCollapsedChips).map((r) => {
                const active = activeKey === r.key;
                return (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => onSelect(r.key)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-ui-micro-8 transition-colors ${
                      active
                        ? "border-accent/40 bg-accent-soft font-semibold text-accent"
                        : "border-line-soft bg-well/70 text-ink-2 hover:border-line-strong hover:text-ink"
                    }`}
                  >
                    <span>{r.label}</span>
                    <span className="num text-ink-3">{r.chipSummary}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        {expanded && (
          <div className="flex items-center gap-3 text-ui-caption-sm text-ink-3">
            <span className="inline-flex items-center gap-1">
              <i className="inline-block size-2 rounded-full" style={{ background: "#15803d" }} />
              {legend.primary}
            </span>
            <span className="inline-flex items-center gap-1">
              <i className="inline-block size-2 rounded-full" style={{ background: "#2563eb" }} />
              {legend.secondary}
            </span>
            <span className="inline-flex items-center gap-1">
              <i className="inline-block size-2 rounded-full" style={{ background: "#38bdf8" }} />
              {legend.tertiary}
            </span>
          </div>
        )}
      </div>
      {expanded && (
        <div className="mt-2 grid gap-x-5 gap-y-1 md:grid-cols-2">
          {items.map((r) => {
            const active = activeKey === r.key;
            return (
              <button
                key={r.key}
                type="button"
                onClick={() => onSelect(r.key)}
                className={`grid ${labelWidthClass} items-center gap-2 rounded-md px-1.5 py-0.5 text-left transition-colors ${
                  active ? "bg-accent-soft text-accent" : "hover:bg-well/70"
                }`}
              >
                <span className="truncate text-ui-caption font-semibold text-current">{r.label}</span>
                <div className="flex h-2.5 overflow-hidden rounded-full bg-well ring-1 ring-inset ring-line-soft">
                  {r.primary > 0 && (
                    <span style={{ width: `${(r.primary / maxTotal) * 100}%`, background: "linear-gradient(90deg, #059669, #15803d)" }} />
                  )}
                  {r.secondary > 0 && (
                    <span style={{ width: `${(r.secondary / maxTotal) * 100}%`, background: "linear-gradient(90deg, #3b82f6, #1d4ed8)" }} />
                  )}
                  {r.tertiary > 0 && (
                    <span style={{ width: `${(r.tertiary / maxTotal) * 100}%`, background: "#38bdf8" }} />
                  )}
                </div>
                <span className="num whitespace-nowrap text-right text-ui-micro-8 text-ink-3">{r.detail}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

/** 4. Standard single-select filter popover shared by all Super Agent facility tracker dashboards. */
export function FilterPopover({
  label,
  value,
  options,
  onChange,
  align = "left",
}: {
  label: string;
  value: string;
  options: PopOption[];
  onChange: (value: string) => void;
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const current = options.find((o) => o.value === value) ?? options[0];
  const isFiltered = value !== "" && value !== "all" && value !== "stage";

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-ui-caption-sm transition-colors ${
          isFiltered
            ? "border-accent/40 bg-accent-soft text-accent font-medium"
            : "border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink"
        }`}
      >
        <span className="text-ink-4">{label}</span>
        <span className="max-w-[116px] truncate font-medium text-current">{current?.label ?? value}</span>
        <IconChevronDown size={12} className={`shrink-0 text-ink-4 transition-transform duration-150 ${open ? "rotate-180" : ""}`} />
      </button>
      <div className="pointer-events-none">
        <Presence show={open} motion="pop">
          <div
            role="listbox"
            className={`popover-panel pointer-events-auto absolute top-full z-40 mt-1.5 max-h-72 min-w-[176px] overflow-y-auto rounded-tile border border-line bg-surface py-1 shadow-lg ${
              align === "right" ? "right-0" : "left-0"
            }`}
          >
            {options.map((opt) => {
              const selected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-ui-caption-lg transition-colors hover:bg-bg-sunk ${
                    selected ? "font-semibold text-accent" : "text-ink-2 hover:text-ink"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="inline-flex size-3.5 shrink-0 items-center justify-center">
                      {selected && <IconCheck size={12} strokeWidth={2.5} />}
                    </span>
                    <span className="truncate">{opt.label}</span>
                  </span>
                  {opt.count !== undefined && <span className="num text-ui-caption-sm text-ink-4">{opt.count}</span>}
                </button>
              );
            })}
          </div>
        </Presence>
      </div>
    </div>
  );
}

/** 5. Standard 24px right-aligned capsule progress bar shared across all facility trackers. */
export function ProgressTrackBar({
  pct,
  gradient,
  label,
  outsideColor,
  ariaLabel,
  insideThreshold = 30,
}: {
  pct: number;
  gradient: string;
  label: string;
  outsideColor: string;
  ariaLabel: string;
  insideThreshold?: number;
}) {
  const inside = pct >= insideThreshold;
  return (
    <div className="relative z-10 flex h-6 items-center overflow-hidden rounded-full bg-well ring-1 ring-inset ring-line-soft">
      <div
        className="flex h-full shrink-0 items-center justify-end gap-2 rounded-full px-2.5 text-white transition-[width] duration-300"
        style={{ width: `${pct}%`, background: gradient }}
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={ariaLabel}
      >
        {inside && (
          <span className="truncate text-right text-ui-micro-8 font-semibold leading-none" title={label}>
            {label}
          </span>
        )}
      </div>
      {!inside && (
        <span className="ml-2 whitespace-nowrap text-ui-micro-8 font-semibold leading-none" style={{ color: outsideColor }} title={label}>
          {label}
        </span>
      )}
    </div>
  );
}

/** Frameless typographic compliance & approval line (decoupled from linear stage progress, no heavy boxes). */
export function ComplianceChipStrip({ chips }: { chips: Array<HighlightChip & { dateKind?: "publication" | "effective" }> }) {
  const t = useT();
  if (!chips.length) return null;
  return (
    <div className="relative z-10 mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-ui-micro-7 leading-tight text-ink-4">
      {chips.map((chip, idx) => (
        <span
          key={chip.kind + chip.date}
          title={`${chip.title} · ${chip.date}`}
          className="inline-flex min-w-0 items-center gap-1 whitespace-nowrap"
        >
          {idx > 0 && <span className="mr-0.5 text-line-strong" aria-hidden="true">/</span>}
          <span className="h-2.5 w-[2px] shrink-0 rounded-full bg-[#d97706]" aria-hidden="true" />
          <span className="font-medium text-ink-3">{chip.kind}</span>
          <time dateTime={chip.date} className="num text-ink-4">
            {(chip.publication || chip.dateKind === "publication") ? t("约 ", "~") : ""}{chip.date}
          </time>
        </span>
      ))}
    </div>
  );
}

/** 6. Unified official data-sources footer shared across all facility trackers. */
export function TrackerFooter({
  sources,
  note,
}: {
  sources: readonly TrackerSourceLink[];
  note?: string;
}) {
  const t = useT();
  return (
    <footer className="mt-5 flex flex-wrap items-center gap-x-3.5 gap-y-1 border-t border-line-soft pt-3 text-ui-caption-sm text-ink-4">
      <span>{t("数据来源：", "Sources:")}</span>
      {sources.map((src) => (
        <a
          key={src.href + src.label}
          className="font-medium text-accent hover:underline"
          href={src.href}
          target="_blank"
          rel="noreferrer"
          title={src.title}
        >
          {src.label}
        </a>
      ))}
      {note && <span>{note}</span>}
    </footer>
  );
}
