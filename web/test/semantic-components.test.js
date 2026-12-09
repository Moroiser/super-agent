import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = (name) => readFileSync(new URL("../src/" + name, import.meta.url), "utf8");
const theme = source("theme-variants.css");
const account = source("features/Account.jsx");
const admin = source("features/Admin.jsx");
const menu = source("components/AccountMenu.jsx");

test("five semantic roles are explicit and reused on actual pages", () => {
  for (const klass of [".studio-surface", ".studio-card", ".studio-readout", ".studio-input", ".studio-button", ".studio-menu-action"]) {
    assert.ok(theme.includes(klass), klass);
  }
  assert.match(account, /className="store-product studio-card"/);
  assert.match(account, /className="store-balance studio-readout"/);
  assert.match(account, /className="studio-button studio-button--neutral store-product-action"/);
  assert.match(admin, /className="admin-panel governance-center"/);
  assert.doesNotMatch(admin, /admin-projects-card|name="limit"/);
  assert.match(admin, /className="admin-panel admin-users admin-card"/);
  assert.match(menu, /className="studio-button studio-button--neutral studio-menu-action"/);
  assert.match(menu, /className="account-popover-group" aria-label="个人空间"/);
  assert.doesNotMatch(menu, /account-identity studio-identity/);
  assert.match(menu, /aria-current=\{current \? "page" : undefined\}/);
});

test("account menu group labels are exposed to assistive technology", () => {
  assert.equal((menu.match(/aria-label="(?:个人空间|管理员操作|站点信息)"/g) || []).length, 3);
  assert.equal((menu.match(/role="group"/g) || []).length, 3);
});

test("readouts, cards and panels are flat, distinguished by borders and fills", () => {
  assert.match(theme, /\.studio-readout\s*\{[^}]*cursor:default;/s);
  assert.match(theme, /\.studio-surface,\.studio-card\s*\{[^}]*box-shadow:none;/s);
  assert.match(theme, /\.floating-popover-panel\.account-popover \.studio-menu-action\[aria-current="page"\]/);
});
