import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css=readFileSync(new URL('../src/theme-variants.css',import.meta.url),'utf8');
const catalog=readFileSync(new URL('../public/theme-preference.js',import.meta.url),'utf8');
const block=(id)=>css.match(new RegExp('html\\[data-super-agent-theme="'+id+'"\\]\\s*\\{([^}]+)\\}'))?.[1]||'';
const token=(s,key)=>s.match(new RegExp('--'+key+':\\s*(#[0-9A-Fa-f]{6})'))?.[1];
const luminance=(hex)=>{
  const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
  const [r,g,b]=rgb.map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
  return .2126*r+.7152*g+.0722*b;
};
const contrast=(a,b)=>{const hi=Math.max(luminance(a),luminance(b)),lo=Math.min(luminance(a),luminance(b));return (hi+.05)/(lo+.05);};

test('studio light theme adopts warm paper and forest accents from the design contract',()=>{
  const studio=block('studio');
  assert.equal(token(studio,'t-canvas'),'#fafbf8');
  assert.equal(token(studio,'t-paper'),'#ffffff');
  assert.equal(token(studio,'t-header'),'#ffffff');
  assert.equal(token(studio,'t-accent'),'#173f36');
  assert.equal(token(studio,'t-border'),'#e2e9e3');
  assert.match(catalog,/极简浅白/);
});

test('studio light foreground, navigation and primary button pass AA contrast across all semantic roles',()=>{
  const studio=block('studio');
  for(const [foreground,background] of [
    ['t-ink','t-paper'],['t-muted','t-paper'],['t-header-ink','t-header'],
    ['t-header-ink','t-navfill'],['t-accent-ink','t-accent'],
    ['t-accent-ink','t-accent-hover'],['t-ink','t-selected'],
    ['t-ink','t-soft-hover'],['t-accent-hover','t-selected'],
  ]) {
    const a=token(studio,foreground),b=token(studio,background);
    assert.ok(a&&b,`${foreground} and ${background} must be declared`);
    assert.ok(contrast(a,b)>=4.5,`${foreground} on ${background} has contrast ${contrast(a,b).toFixed(2)} (< 4.5)`);
  }
});

test('studio component selectors remain first-party only, never targeting native iframes',()=>{
  assert.match(css,/html\[data-super-agent-theme="studio"\] \.main-content \.project-card \.project-symbol/);
  assert.match(css,/html\[data-super-agent-theme\] \.portal-header/);
  assert.match(css,/html\[data-super-agent-theme="studio"\] \.main-content \.project-card:hover/);
  assert.doesNotMatch(css,/html\[data-super-agent-theme="studio"\] iframe/);
});

test('legal filing links use shared semantic caption tokens rather than legacy hard-coded colors',()=>{
  const shared=readFileSync(new URL('../src/theme-variants.css',import.meta.url),'utf8');
  assert.match(shared,/\.site-footer\s*\{\s*color:\s*var\(--color-muted\);\s*\}/);
  assert.match(shared,/\.site-footer a:hover\s*\{\s*color:\s*var\(--color-ink\);\s*\}/);
});

test('filing text contrast is AA legible on the studio light canvas',()=>{
  const colors=block('studio');
  const muted=token(colors,'t-muted'),canvas=token(colors,'t-canvas');
  assert.ok(muted&&canvas, 'studio must declare semantic caption and canvas colors');
  assert.ok(contrast(muted,canvas)>=4.5,
    'studio footer caption '+muted+' on '+canvas+' contrast '+contrast(muted,canvas).toFixed(2)+' must meet 4.5');
});

test('white portal treatment keeps text, selection and focus legible in its own scope', () => {
  const portal = readFileSync(new URL('../src/portal-light.css', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const palette = portal.match(/html\[data-super-agent-theme\]:is\(\[data-super-agent-surface="portal"\],\[data-super-agent-surface="console"\]\)\s*\{([^}]+)\}/)?.[1] || '';
  const color = (key) => token(palette, key) || token(block('studio'), key);
  assert.match(html, /data-super-agent-surface="portal"/);
  assert.equal(color('t-canvas'), '#fafbf8');
  assert.doesNotMatch(portal, /--t-[a-z-]+\s*:/, 'surface CSS must consume the canonical palette');
  assert.ok(contrast(color('t-active-mark'), color('t-paper')) >= 4.5);
  for (const [foreground, background] of [
    ['t-ink', 't-canvas'], ['t-muted', 't-canvas'],
    ['t-accent-ink', 't-accent'], ['t-accent-hover', 't-selected'],
  ]) {
    assert.ok(contrast(color(foreground), color(background)) >= 4.5, `${foreground} on ${background}`);
  }
  assert.match(portal, /scrollbar-gutter:\s*stable/);
  assert.match(portal, /prefers-reduced-motion: reduce/);
});
