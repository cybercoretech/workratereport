// The header sticks to the top, so a menu taller than the screen has to scroll inside itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync('src/styles/global.css', 'utf8');
const rule = (sel) => css.split(`\n${sel} {`)[1]?.split('}')[0] ?? '';

test('a header menu is never taller than the screen, and scrolls to its last link', () => {
  const menu = rule('.mega');
  assert.match(menu, /max-height: calc\(100dvh - var\(--header-h\) - 12px\)/);
  assert.match(menu, /overflow-y: auto/);
  assert.match(menu, /overscroll-behavior: contain/);
});

test('the stripe stays on top of a menu while it scrolls', () => {
  assert.match(rule('.mega::before'), /position: sticky; top: -17px; z-index: 1;/);
});
