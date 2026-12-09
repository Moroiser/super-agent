import { existsSync, readFileSync } from "node:fs";
import { parseCatalogProjects } from "../../shared/catalog-projects.js";
import { PRODUCT_BRAND } from "../../shared/identity.js";
import { resolve } from "node:path";

function loadEnvFile(path) {
  if (!existsSync(path)) return;
  for (const raw of readFileSync(path, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const index = line.indexOf("=");
    const key = line.slice(0, index).trim();
    if (!key || Object.hasOwn(process.env, key)) continue;
    let value = line.slice(index + 1).trim();
    if (
      value.length >= 2 &&
      value[0] === value.at(-1) &&
      ['"', "'"].includes(value[0])
    )
      value = value.slice(1, -1);
    process.env[key] = value;
  }
}

const repoRoot = resolve(import.meta.dirname, "../..");
loadEnvFile(process.env.SUPER_AGENT_INSTANCE_ENV || "/etc/super-agent/instance.env");
loadEnvFile(resolve(repoRoot, ".env"));

function origin(value, fallback) {
  const raw = String(value || fallback || "").trim();
  if (!raw) return "";
  const parsed = new URL(raw);
  return parsed.origin;
}

function privateConsoleUrl(value, setting) {
  const raw = value?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol === "https:" && !url.username && !url.password &&
        !url.search && !url.hash && !raw.includes("?") && !raw.includes("#")) {
      return url.href;
    }
  } catch {}
  throw new Error(setting + " must be an HTTPS URL without credentials, query or fragment");
}

function csv(value) {
  return Object.freeze(
    String(value ?? "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  );
}

const publicOrigin = origin(process.env.SUPER_AGENT_PUBLIC_ORIGIN, "https://www.example.org");
export const instanceConfig = Object.freeze({
  agentConsoleUrl: privateConsoleUrl(process.env.SUPER_AGENT_AGENT_CONSOLE_URL, "SUPER_AGENT_AGENT_CONSOLE_URL"),
  ownerConsoleUrl: privateConsoleUrl(process.env.SUPER_AGENT_OWNER_CONSOLE_URL, "SUPER_AGENT_OWNER_CONSOLE_URL"),
  familyHomeUrl: privateConsoleUrl(process.env.SUPER_AGENT_FAMILY_HOME_URL, "SUPER_AGENT_FAMILY_HOME_URL"),
  familyPhotosUrl: privateConsoleUrl(process.env.SUPER_AGENT_FAMILY_PHOTOS_URL, "SUPER_AGENT_FAMILY_PHOTOS_URL"),
  publicFeedUrl: (process.env.SUPER_AGENT_PUBLIC_FEED_URL || "").trim(),
  catalogProjectIds: parseCatalogProjects(process.env.SUPER_AGENT_CATALOG_PROJECTS),
  brand: String(process.env.SUPER_AGENT_BRAND || PRODUCT_BRAND).trim() || PRODUCT_BRAND,
  baseDir: resolve(process.env.SUPER_AGENT_BASE || "/srv/super-agent"),
  sourceRepo: resolve(process.env.SUPER_AGENT_SOURCE_REPO || "/srv/super-agent/repo"),
  releaseRoot: resolve(process.env.SUPER_AGENT_RELEASE_ROOT || "/srv/super-agent/releases"),
  currentDir: resolve(process.env.SUPER_AGENT_CURRENT || "/srv/super-agent/current"),
  stateDir: resolve(process.env.SUPER_AGENT_STATE_ROOT || "/var/lib/super-agent"),
  backupRoot: resolve(process.env.SUPER_AGENT_BACKUP_ROOT || "/srv/backups/super-agent"),
  upstreamRoot: resolve(process.env.SUPER_AGENT_UPSTREAM_ROOT || "/srv/super-agent/upstreams"),
  stagingRoot: resolve(process.env.SUPER_AGENT_STAGING_ROOT || "/var/tmp/super-agent"),
  publicOrigin,
  cookieDomain: String(process.env.SUPER_AGENT_COOKIE_DOMAIN || "").trim(),
  fieldIds: csv(
    Object.hasOwn(process.env, "SUPER_AGENT_FIELDS")
      ? process.env.SUPER_AGENT_FIELDS
      : "",
  ),
  politeMailto: String(process.env.SUPER_AGENT_POLITE_MAILTO || "").trim(),
  developmentOrigins: Object.freeze([
    "http://127.0.0.1:5178",
    "http://localhost:5178",
  ]),
});

export const allowedRequestOrigins = Object.freeze([
  ...new Set([
    instanceConfig.publicOrigin,
    ...instanceConfig.developmentOrigins,
  ].filter(Boolean)),
]);

export function cookieDomainOptions() {
  return instanceConfig.cookieDomain ? { domain: instanceConfig.cookieDomain } : {};
}
