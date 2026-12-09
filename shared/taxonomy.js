// Generic empty taxonomy contract for the public Super Agent framework.
// Deployers with specialized Field Packs register their own taxonomy adapters
// in shared/taxonomy-registry.js.
export const DOMAINS = Object.freeze([]);
export const APPLICATIONS = Object.freeze([]);
export const NEWS_TYPES = Object.freeze([]);
export const NEWS_SORTS = Object.freeze([
  Object.freeze({ id: "latest", label: "Latest" }),
  Object.freeze({ id: "recommended", label: "Recommended" }),
]);
export const RESOURCE_TYPES = Object.freeze([]);
export const ENTITIES = Object.freeze([]);
export const ALL_OPTION = Object.freeze({ id: "all", label: "All" });
export const UNCLASSIFIED = Object.freeze({ id: "unclassified", label: "Unclassified" });

export const DOMAIN_IDS = Object.freeze([]);
export const DOMAIN_LABELS = Object.freeze([]);
export const APPLICATION_LABELS = Object.freeze([]);
export const SUBDOMAIN_IDS = Object.freeze([]);
export const APPLICATION_IDS = Object.freeze([]);
export const NEWS_TYPE_IDS = Object.freeze([]);
export const RESOURCE_TYPE_IDS = Object.freeze([]);
export const ENTITY_IDS = Object.freeze([]);

export const domainById = () => null;
export const subdomainById = () => null;
export const applicationById = () => null;
export const newsTypeById = () => null;
export const resourceTypeById = () => null;
export const entityById = () => null;

export function domainLabel(id) { return id || UNCLASSIFIED.label; }
export function subdomainLabel(id) { return id || UNCLASSIFIED.label; }
export function applicationLabel(id) { return id || UNCLASSIFIED.label; }
export function newsTypeLabel(id) { return id || UNCLASSIFIED.label; }
export function resourceTypeLabel(id) { return id || UNCLASSIFIED.label; }
export function subdomainsOf() { return []; }

export const LEGACY_CATEGORY_TO_DOMAIN = Object.freeze({});
export const LEGACY_NEWS_TYPE_TO_ID = Object.freeze({});

export function facetOptions(items = [], { allLabel = ALL_OPTION.label } = {}) {
  return [{ id: ALL_OPTION.id, label: allLabel }, ...items];
}
