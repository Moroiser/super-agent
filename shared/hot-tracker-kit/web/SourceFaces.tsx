import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { HOT_FACE_LIMIT } from "@aihot/contracts/site";
import { SourceAvatar } from "@aihot/web/components/ui/SourceAvatar";
import { Presence } from "@aihot/web/components/ui/Presence";
import { useT } from "@aihot/web/lib/i18n";
import { Link } from "@aihot/web/lib/link";
import type { SourceFace } from "../core";

/**
 * Upstream-aligned source provenance faces (mirrors apps/web/app/features/hot/Faces.tsx):
 * overlapping circular avatars ranked by authority + "+N" overflow pill.
 * When interactive, clicking opens a portal dialog linking directly to internal items or official documents.
 */
export function SourceFaces({
  faces,
  size = 18,
  limit = HOT_FACE_LIMIT,
  interactive = true,
}: {
  faces: SourceFace[];
  size?: number;
  limit?: number;
  interactive?: boolean;
}) {
  const t = useT();
  if (!faces.length) return null;
  const shown = faces.slice(0, limit);
  const rest = faces.length - shown.length;
  const names = faces.map((f) => f.name).join(t("、", ", "));
  const strip = (
    <>
      {shown.map((face, i) => (
        <span
          key={(face.sourceId ?? face.name) + ":" + i}
          className={`rounded-full ring-2 ring-surface ${i ? "-ml-1.5" : ""}`}
        >
          <SourceAvatar
            id={face.sourceId}
            name={face.name}
            iconUrl={face.iconUrl}
            iconSrcSet={face.iconSrcSet}
            size={size}
          />
        </span>
      ))}
      {rest > 0 && (
        <span
          className="-ml-1.5 inline-flex items-center justify-center rounded-full bg-bg-sunk px-1.5 text-ui-micro-8 font-medium text-ink-3 ring-2 ring-surface dark:bg-bg-muted"
          style={{ height: size, minWidth: size }}
        >
          +{rest}
        </span>
      )}
    </>
  );

  if (!interactive) {
    return (
      <span className="relative z-10 inline-flex shrink-0 items-center" title={names}>
        {strip}
      </span>
    );
  }

  return (
    <SourceFacesButton faces={faces} names={names}>
      {strip}
    </SourceFacesButton>
  );
}

function SourceFacesButton({
  faces,
  names,
  children,
}: {
  faces: SourceFace[];
  names: string;
  children: React.ReactNode;
}) {
  const t = useT();
  const [at, setAt] = useState<{ top?: number; bottom?: number; left: number; below: boolean } | null>(null);
  const open = at !== null;
  const shownAt = useRef(at);
  if (at) shownAt.current = at;
  const root = useRef<HTMLSpanElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const close = () => setAt(null);
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node) && !popup.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, { passive: true });
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  return (
    <span ref={root} className="relative z-10 inline-flex shrink-0">
      <button
        type="button"
        title={names}
        aria-expanded={open}
        aria-controls={id}
        aria-label={t(`${faces.length} 个来源，查看清单`, `${faces.length} ${faces.length === 1 ? "source" : "sources"}, show list`)}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (open) return setAt(null);
          const r = e.currentTarget.getBoundingClientRect();
          const width = Math.min(300, document.documentElement.clientWidth - 16);
          const below = window.innerHeight - r.bottom > 260;
          setAt({
            ...(below ? { top: r.bottom + 6 } : { bottom: window.innerHeight - r.top + 6 }),
            left: Math.min(Math.max(8, r.left), document.documentElement.clientWidth - width - 8),
            below,
          });
        }}
        className="-m-1 flex items-center rounded-full p-1 outline-offset-2 hover:opacity-90"
      >
        {children}
      </button>
      {shownAt.current &&
        createPortal(
          <Presence show={open} motion="pop">
            <div
              ref={popup}
              id={id}
              role="dialog"
              aria-label={t("来源", "Sources")}
              style={
                shownAt.current
                  ? { top: shownAt.current.top, bottom: shownAt.current.bottom, left: shownAt.current.left }
                  : undefined
              }
              className={`fixed z-50 max-h-[280px] w-[min(300px,calc(100vw-16px))] overflow-y-auto rounded-tile border border-line bg-raised p-2.5 text-ui-caption shadow-[var(--shadow-pop)] ${
                shownAt.current?.below === false ? "origin-bottom-left" : "origin-top-left"
              }`}
            >
              <div className="mb-1.5 flex items-center justify-between px-1 text-ui-caption-sm font-semibold text-ink-4">
                <span>{t("来源", "Sources")}</span>
                <span className="num">{faces.length}</span>
              </div>
              <ul className="divide-y divide-line-soft">
                {faces.map((face, i) => {
                  const content = (
                    <>
                      <SourceAvatar
                        id={face.sourceId}
                        name={face.name}
                        iconUrl={face.iconUrl}
                        iconSrcSet={face.iconSrcSet}
                        size={18}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate font-semibold text-ink">{face.name}</span>
                          {face.date && (
                            <time className="num shrink-0 text-[10px] text-ink-4" dateTime={face.date}>
                              {face.date.slice(0, 10)}
                            </time>
                          )}
                        </span>
                        {face.title && face.title !== face.name && (
                          <span className="mt-0.5 line-clamp-2 block text-[11px] leading-snug text-ink-3">
                            {face.title}
                          </span>
                        )}
                      </span>
                    </>
                  );
                  return (
                    <li key={(face.sourceId ?? face.name) + ":" + face.href + ":" + i}>
                      {face.internal ? (
                        <Link
                          to={face.href}
                          onClick={() => setAt(null)}
                          className="flex items-start gap-2 rounded-control px-1.5 py-1.5 transition-colors hover:bg-well/70"
                        >
                          {content}
                        </Link>
                      ) : (
                        <a
                          href={face.href}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() => setAt(null)}
                          className="flex items-start gap-2 rounded-control px-1.5 py-1.5 transition-colors hover:bg-well/70"
                        >
                          {content}
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </Presence>,
          document.body,
        )}
    </span>
  );
}
