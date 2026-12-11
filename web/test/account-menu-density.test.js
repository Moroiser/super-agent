import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = (path) => readFileSync(new URL('../src/' + path, import.meta.url),'utf8');

test('account popover has no duplicated identity heading or unnecessary third section header',()=>{
  const menu=source('components/AccountMenu.jsx');
  assert.doesNotMatch(menu,/account-identity|session\.username/);
  assert.doesNotMatch(menu,/className="account-menu-heading">站点信息/);
  assert.match(menu,/className="account-menu-heading">个人空间/);
  assert.match(menu,/className="account-menu-heading">管理员操作/);
  assert.match(menu,/Server 管理台/);
});

test('account popover uses a compact grouped list instead of thick per-item buttons',()=>{
  const css=source('theme-variants.css');
  const item=css.match(/\.floating-popover-panel\.account-popover \.studio-menu-action\s*\{([^}]+)\}/)?.[1] || '';
  assert.match(item,/min-height:\s*32px/);
  assert.match(item,/border:\s*0\s*;/);
  assert.match(item,/background:\s*transparent\s*;/);
  const panel=css.match(/\.floating-popover-panel\.account-popover\s*\{([^}]+)\}/)?.[1] || '';
  assert.match(panel,/max-height:\s*min\(420px,\s*calc\(100dvh - 16px\)\)/);
  assert.match(css,/\.account-popover \.account-menu-heading\s*\{/);
});

test("Server links and regular account entries use the same icon and label slots", () => {
  const menu = source("components/AccountMenu.jsx");
  const serverLink = menu.slice(menu.indexOf('<span className="account-menu-icon" aria-hidden="true"><ServerCog'));
  assert.ok(serverLink.startsWith('<span className="account-menu-icon"'));
  assert.match(serverLink, /<span className="account-menu-label">\{label\}<\/span>/);
  assert.match(source("portal-light.css"), /grid-template-columns:\s*1\.25rem minmax\(0,1fr\)/);
});
