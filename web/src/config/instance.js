import { parseCatalogProjects } from "../../../shared/catalog-projects.js";
import { PRODUCT_BRAND } from "../../../shared/identity.js";

const compiled =
  typeof __SUPER_AGENT_INSTANCE__ !== "undefined" && __SUPER_AGENT_INSTANCE__
    ? __SUPER_AGENT_INSTANCE__
    : {};

function csv(value) {
  return String(value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export const instance = Object.freeze({
  externalProjects: compiled.externalProjects || {},
  hotOrigins: Object.freeze(compiled.hotOrigins || {}),
  forumOrigin: String(compiled.forumOrigin || ""),
  mainCommunityOrigin: String(compiled.mainCommunityOrigin || ""),
  icpFiling: compiled.icpFiling || "",
  publicSecurityFiling: compiled.publicSecurityFiling || "",
  catalogProjectIds: parseCatalogProjects(compiled.catalogProjects),
  brand: String(compiled.brand || PRODUCT_BRAND).trim() || PRODUCT_BRAND,
  fieldIds: Object.freeze(csv(
    Object.hasOwn(compiled, "fields") ? compiled.fields : "",
  )),
  publicOrigin: String(compiled.publicOrigin || "https://www.example.org"),
  uiLocale: String(compiled.uiLocale || "en").trim() || "en",
  legacySessionKeys: Object.freeze(csv(compiled.legacySessionKeys || "")),
});
