import React, { useEffect, useRef } from "react";

const FALLBACK_DARK = "(prefers-color-scheme: dark)";
const IDLE_HIDE_DELAY_MS = 1800;
const UPWARD_HIDE_DELTA_PX = 4;
const TONE_SAMPLE_INTERVAL_MS = 1000;
const DARK_LUMINANCE_THRESHOLD = 0.34;

function rgba(value) {
  const match = String(value || "").match(/rgba?\(([^)]+)\)/i);
  if (!match) return null;
  const parts = match[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
  if (parts.length < 3 || parts.slice(0, 3).some((part) => !Number.isFinite(part))) return null;
  return { r: parts[0], g: parts[1], b: parts[2], a: Number.isFinite(parts[3]) ? parts[3] : 1 };
}

function luminance({ r, g, b }) {
  const channel = (value) => {
    const n = value / 255;
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function colorFromNode(win, node) {
  let current = node;
  while (current && current.nodeType === 1) {
    const color = rgba(win?.getComputedStyle(current)?.backgroundColor);
    if (color && color.a >= 0.28) return color;
    current = current.parentElement;
  }
  return null;
}

function canvasLuminanceAt(canvas, x, y) {
  try {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height || x < rect.left || x > rect.right || y < rect.top || y > rect.bottom)
      return null;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;
    const px = Math.max(0, Math.min(canvas.width - 1, Math.round(((x - rect.left) / rect.width) * canvas.width)));
    const py = Math.max(0, Math.min(canvas.height - 1, Math.round(((y - rect.top) / rect.height) * canvas.height)));
    const [r, g, b, a] = context.getImageData(px, py, 1, 1).data;
    if (a < 40) return null;
    return luminance({ r, g, b });
  } catch {
    return null;
  }
}

function sampleFrameTone(frame) {
  try {
    const doc = frame?.contentDocument;
    const win = frame?.contentWindow;
    if (!doc || !win) return null;

    const width = Math.max(1, frame.clientWidth);
    const height = Math.max(1, frame.clientHeight);
    const y = Math.max(1, Math.min(28, height - 1));
    const xs = [0.2, 0.5, 0.8].map((ratio) => Math.max(1, Math.floor(width * ratio)));
    const canvas = [...doc.querySelectorAll("canvas")]
      .filter((item) => item.width && item.height)
      .sort((a, b) => b.getBoundingClientRect().width * b.getBoundingClientRect().height - a.getBoundingClientRect().width * a.getBoundingClientRect().height)[0];

    const samples = [];
    for (const x of xs) {
      const canvasLuminance = canvas ? canvasLuminanceAt(canvas, x, y) : null;
      if (Number.isFinite(canvasLuminance)) {
        samples.push(canvasLuminance);
        continue;
      }
      const node = doc.elementFromPoint(x, y) || doc.body || doc.documentElement;
      const color = colorFromNode(win, node);
      if (color) samples.push(luminance(color));
    }

    if (!samples.length) return null;
    const average = samples.reduce((sum, value) => sum + value, 0) / samples.length;
    return { dark: average < DARK_LUMINANCE_THRESHOLD };
  } catch {
    return null;
  }
}

function applyTone(appBody, tone) {
  if (!tone) return;
  const dark = Boolean(tone.dark);
  appBody.classList.toggle("immersive-tone-dark", dark);
  document.body.classList.toggle("immersive-tone-dark", dark);
}

export function useImmersiveChrome({ active, frameRef, controlSelectors = [] }) {
  const selectorKey = controlSelectors.join("|");
  const remoteToneRef = useRef(null);

  useEffect(() => {
    const appBody = document.querySelector(".app-body");
    if (!active || !appBody) {
      appBody?.classList.remove("immersive-open", "immersive-controls-hidden", "immersive-tone-dark");
      document.body.classList.remove("immersive-tone-dark");
      return undefined;
    }

    appBody.classList.add("immersive-open");
    const frame = frameRef?.current;
    let hideTimer = 0;
    let frameDocumentCleanup = () => {};
    let lastFramePointerY = null;

    const clearHide = () => {
      if (hideTimer) window.clearTimeout(hideTimer);
      hideTimer = 0;
    };
    const showControls = () => {
      clearHide();
      appBody.classList.remove("immersive-controls-hidden");
    };
    const popoverIsOpen = () => Boolean(document.querySelector("body > .floating-popover-portal"));
    const hideControls = () => {
      clearHide();
      if (popoverIsOpen()) {
        appBody.classList.remove("immersive-controls-hidden");
        return;
      }
      appBody.classList.add("immersive-controls-hidden");
    };
    const scheduleHide = () => {
      clearHide();
      if (popoverIsOpen()) return;
      hideTimer = window.setTimeout(hideControls, IDLE_HIDE_DELAY_MS);
    };
    const onPopoverOpen = () => showControls();
    const onPopoverClose = () => scheduleHide();

    const selectors = selectorKey ? selectorKey.split("|") : [];
    const nodes = [
      ...selectors.map((selector) => document.querySelector(selector)),
      document.querySelector(".immersive-reveal-zone"),
    ].filter(Boolean);

    nodes.forEach((node) => {
      node.addEventListener("pointerenter", showControls);
      node.addEventListener("pointerleave", scheduleHide);
      node.addEventListener("focusin", showControls);
      node.addEventListener("focusout", scheduleHide);
    });

    const bindSameOriginFrameActivity = () => {
      frameDocumentCleanup();
      frameDocumentCleanup = () => {};
      lastFramePointerY = null;
      try {
        const doc = frame?.contentDocument;
        if (!doc) return;
        const onPointerMove = (event) => {
          if (
            lastFramePointerY != null &&
            event.clientY < lastFramePointerY - UPWARD_HIDE_DELTA_PX
          )
            hideControls();
          lastFramePointerY = event.clientY;
        };
        const onWheel = () => hideControls();
        doc.addEventListener("pointermove", onPointerMove, { passive: true });
        doc.addEventListener("wheel", onWheel, { passive: true });
        frameDocumentCleanup = () => {
          doc.removeEventListener("pointermove", onPointerMove);
          doc.removeEventListener("wheel", onWheel);
        };
      } catch {
        // A cross-origin integration can signal the same activity by postMessage.
      }
    };

    const onFrameEnter = () => hideControls();
    const onFrameActivity = (event) => {
      if (event.source !== frame?.contentWindow) return;
      if (event.data?.type === "super-agent:immersive-activity") hideControls();
      if (event.data?.type === "super-agent:immersive-environment") {
        const luminanceValue = Number(event.data.luminance);
        const dark = typeof event.data.dark === "boolean"
          ? event.data.dark
          : Number.isFinite(luminanceValue)
            ? luminanceValue < DARK_LUMINANCE_THRESHOLD
            : null;
        if (dark != null) {
          remoteToneRef.current = { dark };
          applyTone(appBody, remoteToneRef.current);
        }
      } else if (event.data?.type === "super-agent:immersive-tone" && typeof event.data.dark === "boolean") {
        remoteToneRef.current = { dark: event.data.dark };
        applyTone(appBody, remoteToneRef.current);
      }
    };
    frame?.addEventListener("pointerenter", onFrameEnter);
    frame?.addEventListener("pointerdown", hideControls);
    frame?.addEventListener("load", bindSameOriginFrameActivity);
    window.addEventListener("message", onFrameActivity);
    window.addEventListener("super-agent:popover-open", onPopoverOpen);
    window.addEventListener("super-agent:popover-close", onPopoverClose);
    bindSameOriginFrameActivity();

    showControls();
    scheduleHide();

    return () => {
      clearHide();
      frameDocumentCleanup();
      frame?.removeEventListener("pointerenter", onFrameEnter);
      frame?.removeEventListener("pointerdown", hideControls);
      frame?.removeEventListener("load", bindSameOriginFrameActivity);
      window.removeEventListener("message", onFrameActivity);
      window.removeEventListener("super-agent:popover-open", onPopoverOpen);
      window.removeEventListener("super-agent:popover-close", onPopoverClose);
      appBody.classList.remove("immersive-open", "immersive-controls-hidden", "immersive-tone-dark");
      document.body.classList.remove("immersive-tone-dark");
      nodes.forEach((node) => {
        node.removeEventListener("pointerenter", showControls);
        node.removeEventListener("pointerleave", scheduleHide);
        node.removeEventListener("focusin", showControls);
        node.removeEventListener("focusout", scheduleHide);
      });
    };
  }, [active, frameRef, selectorKey]);

  useEffect(() => {
    const appBody = document.querySelector(".app-body");
    if (!active || !appBody) return undefined;
    const media = window.matchMedia(FALLBACK_DARK);

    const updateTone = () => {
      const tone = sampleFrameTone(frameRef?.current) || remoteToneRef.current || { dark: media.matches };
      applyTone(appBody, tone);
    };

    const frame = frameRef?.current;
    remoteToneRef.current = null;
    frame?.addEventListener("load", updateTone);
    media.addEventListener?.("change", updateTone);
    const interval = window.setInterval(updateTone, TONE_SAMPLE_INTERVAL_MS);
    updateTone();

    return () => {
      frame?.removeEventListener("load", updateTone);
      media.removeEventListener?.("change", updateTone);
      window.clearInterval(interval);
      appBody.classList.remove("immersive-tone-dark");
      document.body.classList.remove("immersive-tone-dark");
    };
  }, [active, frameRef]);
}

export function ImmersiveRevealZone({ active }) {
  return active ? <div className="immersive-reveal-zone" aria-hidden="true" /> : null;
}
