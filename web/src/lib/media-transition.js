// Lightweight in-memory transition registry for seamless Bilibili-style
// video timestamp handoff and Apple-style card-to-detail FLIP zoom transitions.

const videoHandoffs = new Map();
const cardOrigins = new Map();

export function setVideoHandoff(postId, currentTime) {
  if (postId == null || !Number.isFinite(currentTime) || currentTime <= 0.1) return;
  videoHandoffs.set(String(postId), { time: currentTime, at: Date.now() });
}

export function consumeVideoHandoff(postId) {
  if (postId == null) return 0;
  const key = String(postId);
  const entry = videoHandoffs.get(key);
  videoHandoffs.delete(key);
  if (!entry || Date.now() - entry.at > 4500) return 0;
  return entry.time;
}

export function captureCardOrigin(postId, element) {
  if (postId == null || !element || typeof element.getBoundingClientRect !== "function") return;
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  cardOrigins.set(String(postId), {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    at: Date.now(),
  });
}

export function consumeCardOrigin(postId) {
  if (postId == null) return null;
  const key = String(postId);
  const entry = cardOrigins.get(key);
  cardOrigins.delete(key);
  if (!entry || Date.now() - entry.at > 2500) return null;
  return entry;
}
