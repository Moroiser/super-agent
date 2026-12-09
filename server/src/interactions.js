import { reject, text } from "./core.js";

const ACTIONS = new Set([
  "search.submit",
  "search.no_result",
  "news.open_source",
]);

const SURFACES = new Set(["vertical", "search"]);

function optionalText(value, max = 120) {
  if (value == null || value === "") return null;
  return text(value, max);
}

function metadata(value) {
  if (value == null) return {};
  if (typeof value !== "object" || Array.isArray(value)) reject("交互元数据必须为对象");
  const encoded = JSON.stringify(value);
  if (Buffer.byteLength(encoded, "utf8") > 2048) reject("交互元数据过大");
  return value;
}

export function interactionRoutes(router, c, auth) {
  router.post("/interactions", auth, (req, res) => {
    const action = text(req.body.action, 48);
    const surface = text(req.body.surface, 32);
    if (!ACTIONS.has(action) || !SURFACES.has(surface)) reject("不支持的交互事件");
    const entityType = optionalText(req.body.entity_type, 40);
    const entityId = optionalText(req.body.entity_id, 120);
    c.interaction(req.user.id, action, surface, entityType, entityId, metadata(req.body.metadata));
    res.status(201).json({ success: true });
  });
}
