import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../src/theme-variants.css',import.meta.url),'utf8');
const theme=readFileSync(new URL('../src/theme.css',import.meta.url),'utf8');
test('retired dashboard styling is removed while the shared content layout remains',()=>{
  assert.ok(css.includes('User-centered layout hierarchy'));
  assert.doesNotMatch(css,/sa-home|sa-workbench/);
  assert.ok(css.includes('--sa-panel-padding:20px'));
  assert.ok(css.includes('--sa-page-gutter:clamp(14px,2vw,24px)'));
});
test('directories use auto-fill so sparse catalogs retain the same card width',()=>{
  assert.match(css,/\.directory-page \.project-grid\s*\{[^}]*repeat\(auto-fill,minmax\(min\(100%,var\(--project-directory-card-min-width\)\),1fr\)\)/s);
  assert.doesNotMatch(css,/\.directory-page \.project-grid\s*\{[^}]*repeat\(4,minmax\(0,1fr\)\)/s);
});
test('settings have a readable form and panel width',()=>{
  for(const n of ['--sa-settings-width','--sa-control-measure','.settings-security > form']) assert.ok(css.includes(n));
});
test('task-specific spacing and data alignment remain in the one theme layer',()=>{
  const tail=css.split('User-centered layout hierarchy')[1]||'';
  for(const name of ['--sa-reading-measure','--sa-settings-width','--sa-control-measure','.directory-page .project-grid','page-head p']) {
    assert.ok(tail.includes(name),name);
  }
  assert.ok(css.includes('.wallet-ledger :is(th,td):nth-child(n+3)'));
  assert.doesNotMatch(tail,/!important/);
  assert.doesNotMatch(tail,/\biframe\b/);
});

test("all application cards use one compact minimum height",()=>{
 assert.match(theme,/--project-directory-card-height:\s*184px/);
});
