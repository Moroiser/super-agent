// Preserve a card's visual origin when the user opens its detail.
const cardOrigins = new Map();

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
