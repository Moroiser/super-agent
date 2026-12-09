import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read=(p)=>readFileSync(new URL('../src/'+p,import.meta.url),'utf8');
const account=read('features/Account.jsx');
test('common popover theme',()=>{ const s=read('theme-variants.css'); assert.ok(s.includes('Uniform popover component contract')); });
test('all header label menus match the corresponding trigger width',()=>{ for(const name of ['VerticalMenu.jsx','CommunityMenu.jsx'])assert.match(read('components/'+name),/matchTriggerWidth/); });
test('settings present advanced controls without empty block card',()=>{ assert.ok(account.includes('account-settings-advanced')); assert.ok(account.includes('settings-disclosure')); assert.ok(account.includes("blocks.data?.length")); });

test("dialogs and popovers share the same compact paper geometry",()=>{
 const css=read('theme-variants.css');
 assert.match(css,/--sa-overlay-radius:12px/);
 assert.match(css,/--sa-dialog-padding:20px/);
 assert.match(css,/\.floating-popover-panel:is\([\s\S]*?border-radius:var\(--sa-overlay-radius/);
 assert.match(css,/\.modal \{[\s\S]*?padding:var\(--sa-dialog-padding/);
});
