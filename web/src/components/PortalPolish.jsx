import React, { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";

const SPOTLIGHT_SELECTOR = ".post.feed-card.content-card, .project-card, .admin-card";

export function PortalPolish({ hideFloating = false }) {
  const [progress, setProgress] = useState(0);
  const [showTop, setShowTop] = useState(false);

  // GPU-friendly scroll progress hairline & back-to-top visibility
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const doc = document.documentElement;
      const max = Math.max(0, doc.scrollHeight - window.innerHeight);
      const y = window.scrollY || doc.scrollTop || 0;
      setProgress(max > 24 ? Math.min(1, Math.max(0, y / max)) : 0);
      setShowTop(y > 420);
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  // Lightweight container-delegated cursor spotlight on first-party cards only
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fine = window.matchMedia("(pointer: fine)");
    if (reduced.matches || !fine.matches) return undefined;

    const onMove = (event) => {
      if (event.pointerType && event.pointerType !== "mouse" && event.pointerType !== "pen") return;
      const target = event.target instanceof Element ? event.target.closest(SPOTLIGHT_SELECTOR) : null;
      if (!target) return;
      const rect = target.getBoundingClientRect();
      target.style.setProperty("--mx", `${(event.clientX - rect.left).toFixed(1)}px`);
      target.style.setProperty("--my", `${(event.clientY - rect.top).toFixed(1)}px`);
    };
    document.addEventListener("pointermove", onMove, { passive: true });
    return () => document.removeEventListener("pointermove", onMove);
  }, []);

  return (
    <>
      {!hideFloating && (
        <div
          className={`sa-scroll-progress${progress > 0.005 ? " is-visible" : ""}`}
          aria-hidden="true"
        >
          <span style={{ transform: `scaleX(${progress})` }} />
        </div>
      )}
      {!hideFloating && (
        <button
          type="button"
          className={`sa-back-to-top${showTop ? " is-visible" : ""}`}
          aria-label="回到顶部"
          title="回到顶部"
          tabIndex={showTop ? 0 : -1}
          onClick={() => {
            const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
            window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
          }}
        >
          <ArrowUp size={18} strokeWidth={2.2} />
        </button>
      )}
    </>
  );
}
