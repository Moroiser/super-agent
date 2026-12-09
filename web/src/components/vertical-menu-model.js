const MENU_SLOTS = Object.freeze([
  Object.freeze({ id: "news", label: "HOT", adminOnly: false }),
  Object.freeze({ id: "admin", label: "HOT 后台", adminOnly: true }),
  Object.freeze({ id: "applications", label: "领域应用", adminOnly: false }),
  Object.freeze({ id: "control", label: "飞轮后台", adminOnly: true }),
]);

export function verticalMenuEntries(vertical, { admin = false } = {}) {
  if (!vertical) return [];
  return MENU_SLOTS.flatMap((slot) => {
    if (slot.adminOnly && !admin) return [];
    const module = vertical.modules.find(
      (item) => item.id === slot.id && item.enabled !== false,
    ) || null;
    return module ? [{ slot: slot.id, label: slot.label, module }] : [];
  });
}
