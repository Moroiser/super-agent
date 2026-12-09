import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../src/theme-variants.css',import.meta.url),'utf8');

test('admin area has no external panel frame around business cards',()=>{
  assert.match(css,/\.main-content \.admin-page \.admin-workspace > \.admin-panel\.governance-center/);
  assert.match(css,/\.main-content \.admin-page \.admin-workspace > \.admin-panel\.operations-center/);
  assert.match(css,/\.admin-workspace > \.admin-panel\.operations-center\s*\{[^}]*background:transparent;[^}]*border:0;/s);
});

test('account settings has independent business cards without a nesting shell',()=>{
  assert.match(css,/\.main-content \.account-page \.account-settings-page\.account-surface/);
  assert.match(css,/\.account-settings-page\.account-surface\s*\{[^}]*background:transparent;[^}]*border:0;/s);
  assert.match(css,/\.account-settings-page\.account-surface \.settings\s*\{[^}]*background:var\(--t-paper\)/s);
});

test('store products are individual cards without outer storefront frame',()=>{
  assert.match(css,/\.main-content \.store-page \.storefront\.studio-surface\s*\{[^}]*background:transparent;[^}]*border:0;/s);
  assert.match(css,/\.storefront\.studio-surface \.store-products\s*\{[^}]*gap:var\(--sa-card-gap\)/s);
  assert.doesNotMatch(css,/!important/);
});
