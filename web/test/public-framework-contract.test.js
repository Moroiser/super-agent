import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { fieldPackIds } from "../../shared/fields/registry.js";
import { enabledVerticals, verticalSections } from "../../shared/verticals.js";
import { site, primarySections, portalHref } from "../src/config/site.js";

test("public web config starts Core-only by default with clean portal sections", () => {
  assert.deepEqual(fieldPackIds(), ["example"]);
  assert.equal(site.sections.home.path, "/community");
  assert.equal(site.sections.onlineProjects.path, "/online-projects");
  assert.ok(primarySections.some((s) => s.key === "home"));
  assert.ok(primarySections.some((s) => s.key === "onlineProjects"));
  assert.equal(portalHref("/online-projects", "https://www.example.org"), "https://www.example.org/online-projects");
});

test("example Field Pack activates cleanly when selected", () => {
  const verticals = enabledVerticals(["example"], { example: "https://hot.example.org" });
  assert.equal(verticals.length, 1);
  assert.equal(verticals[0].id, "example");
  const sections = verticalSections(["example"], { example: "https://hot.example.org" });
  assert.ok(sections.some((s) => s.path === "/example-plaza"));
  assert.ok(sections.some((s) => s.path === "/example-hot" && s.externalUrl === "https://hot.example.org"));
});

test("the web fallback serves the portal 404 without changing API or asset handling", () => {
  const template = readFileSync(new URL("../../ops/nginx.conf.in", import.meta.url), "utf8");
  assert.match(template, /location \/ \{\s*try_files \$uri \$uri\/ =404;\s*error_page 404 \/desktop\/index\.html;/);
  assert.match(template, /location \^~ \/api\/ \{/);
  assert.match(template, /location \^~ \/desktop\/assets\/ \{/);
});
