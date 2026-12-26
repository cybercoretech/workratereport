// The neon board: the navbar's slanted tabs and light line on every board, in both styles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync('src/styles/forum.css', 'utf8'), portal = readFileSync('src/styles/portal.css', 'utf8');
const blue = css.match(/html\[data-board=blue\] \.board \{([\s\S]*?)\n\}/)[1], night = css.match(/\.board, \.f-dialog \{([\s\S]*?)\n\}/)[1];
const lum = (hex) => { const c = hex.length === 4 ? [...hex.slice(1)].map((x) => x + x) : hex.slice(1).match(/../g); const [r, g, b] = c.map((x) => { const v = parseInt(x, 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const val = (block, name) => block.match(new RegExp(`${name}: ([^;]+);`))?.[1];

test('both styles have their own light line, tabs and bar', () => {
  for (const name of ['--b-line', '--b-tab', '--b-tab-text', '--b-bar', '--b-glow']) { assert.ok(val(night, name), `night ${name}`); assert.ok(val(blue, name), `blue ${name}`); assert.notEqual(val(night, name), val(blue, name), name); }
});
test('2003 blue stays easy to read on tabs and title bars', () => {
  assert.ok(ratio(val(blue, '--b-tab'), val(blue, '--b-tab-text')) >= 4.5);
  for (const c of val(blue, '--b-head').match(/#[0-9a-f]{3,6}\b/g)) assert.ok(ratio(c, val(blue, '--b-head-text')) >= 4.5, c);
});
test('menus are slanted tabs, title bars share one look, and nothing moves by itself', () => {
  assert.match(css, /\.b-bar nav a::before[^}]*skewX\(-12deg\)/);
  for (const s of [css, portal]) assert.match(s, /var\(--b-line\)/);
  assert.doesNotMatch(css + portal, /animation:[^;]*infinite/);
});
