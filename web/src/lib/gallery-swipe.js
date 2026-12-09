// +1 next, -1 previous. Vertical scroll and ambiguous gestures stay native.
export function swipeDirection(start, end) {
  if (!start || !end) return 0;
  const dx = end.x - start.x, dy = end.y - start.y;
  const elapsed = end.at - start.at;
  if (!Number.isFinite(elapsed) || elapsed < 0 || elapsed > 1400) return 0;
  if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.3) return 0;
  return dx < 0 ? 1 : -1;
}
