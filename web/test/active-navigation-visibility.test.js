import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const main=readFileSync(new URL("../src/main.jsx",import.meta.url),"utf8");
test("currently selected primary navigation is visible inside scrolling header",()=>{
 assert.match(main,/primaryNavRef = useRef\(null\)/);
 assert.match(main,/ref=\{primaryNavRef\}/);
 assert.match(main,/selectedRect\.right > navRect\.right/);
 assert.match(main,/selectedRect\.left < navRect\.left/);
 assert.match(main,/nav\.scrollLeft \+=/);
});
test("selection scroll recalculates on navigation and viewport resize",()=>{
 assert.match(main,/useLayoutEffect\(\(\) => \{/);
 assert.match(main,/\[activePrimarySection, current\.path\]/);
 assert.match(main,/window\.addEventListener\("resize", alignSelectedNavigation\)/);
 assert.match(main,/window\.removeEventListener\("resize", alignSelectedNavigation\)/);
});

test("overflow affordance tracks hidden navigation entries without adding a second menu",()=>{
 const css=readFileSync(new URL("../src/theme-variants.css",import.meta.url),"utf8");
 assert.match(main,/toggleAttribute\("data-nav-more-left",/);
 assert.match(main,/toggleAttribute\("data-nav-more-right",/);
 assert.match(main,/nav\.addEventListener\("scroll", updateNavOverflow, \{ passive: true \}\)/);
 assert.match(main,/nav\.removeEventListener\("scroll", updateNavOverflow\)/);
 assert.match(main,/nav\.setAttribute\("aria-label",/);
 assert.match(css,/\.portal-nav-rail\[data-nav-more-right\]::after/);
 assert.match(css,/\.portal-nav-rail\[data-nav-more-left\]::before/);
 assert.match(css,/pointer-events:none/);
});
