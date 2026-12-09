import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { enableSidebarBrowser } from "./profile-patch.mjs";

test("enables the native Browser patch without disturbing other profile settings", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "sa-dsh-profile-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const profile = join(root, "profiles", "qqbot");
  await mkdir(profile, { recursive: true });
  const patch = join(profile, "cordis.patch.yml");
  await writeFile(patch, "- id: mcp-manager\n  config:\n    enabled: true\n- id: ui-sidebar-browser\n  disabled: true\n", { mode: 0o600 });

  assert.equal(enableSidebarBrowser("qqbot", root), true);
  const updated = await readFile(patch, "utf8");
  assert.match(updated, /- id: mcp-manager\n  config:\n    enabled: true/);
  assert.match(updated, /- id: ui-sidebar-browser\n  disabled: false/);
  assert.equal((await readdir(profile)).filter(name => name.startsWith("cordis.patch.yml.bak-")).length, 1);

  assert.equal(enableSidebarBrowser("qqbot", root), false);
  assert.equal((await readdir(profile)).filter(name => name.startsWith("cordis.patch.yml.bak-")).length, 1);
});

test("adds the native Browser entry once when the profile has no prior patch", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "sa-dsh-profile-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const profile = join(root, "profiles", "web");
  await mkdir(profile, { recursive: true });

  assert.equal(enableSidebarBrowser("web", root), true);
  assert.equal(await readFile(join(profile, "cordis.patch.yml"), "utf8"), "- id: ui-sidebar-browser\n  disabled: false\n");
  assert.equal(enableSidebarBrowser("web", root), false);
});

test("rejects profile names that could escape the DSH profile directory", () => {
  assert.throws(() => enableSidebarBrowser("../other", "/tmp/not-used"), /Invalid DSH profile name/);
});
