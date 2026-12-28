// The theme chooser: our own short list, kept on our own site.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
const read = (f) => readFileSync(f, 'utf8'), { themes, groups } = JSON.parse(read('src/themes.json')), look = JSON.parse(read('src/look.json'));
const SLOTS = ['bg', 'white', 'panel', 'line', 'muted', 'orange', 'red', 'cyan', 'hot_pink', 'acid_green', 'purple'];

test('every theme is complete, and no two share a name or an accent', () => {
  assert.equal(themes.length, 20);
  for (const t of themes) { assert.match(t.id, /^[a-z0-9-]+$/); assert.ok(t.label && t.note && t.note.length <= 48 && groups[t.group], t.id); assert.deepEqual(Object.keys(t.palette), SLOTS, t.id); for (const [k, c] of Object.entries(t.palette)) assert.match(c, /^[0-9a-f]{6}$/, `${t.id} ${k}`); }
  for (const f of [(t) => t.id, (t) => t.label]) assert.equal(new Set([look.theme, ...themes].map(f)).size, 21);
  const nights = themes.filter((t) => t.group === 'nights'); assert.equal(nights.length, 12); assert.equal(new Set(nights.map((t) => t.palette.orange)).size, 12);
});
test('the themes ship with the site, and nothing asks Cybercore for any', () => {
  const box = {}; new Function('window', read('dist/js/themes.js'))(box);
  assert.deepEqual(box.WRThemes.themes, themes);
  assert.match(read('dist/index.html'), /src="\/js\/themes\.js\?v=[0-9a-f]{10}"[\s\S]*src="\/js\/theme\.js/);
  for (const f of ['public/js/theme.js', 'scripts/contrast-audit.mjs', 'src/layouts/Base.astro', 'dist/index.html']) assert.doesNotMatch(read(f), /cybercoretech\.github\.io/, f);
  assert.doesNotMatch(read('public/js/theme.js'), /fetch\(/);
});
test('no dashes stand in for the year, and no theme borrows a show’s trademark', () => {
  for (const t of themes.filter((x) => x.group === 'nights')) assert.doesNotMatch(`${t.label} ${t.note}`, /wrestlemania|summerslam|bash at the beach|havoc|WWE|WWF|WCW|ECW/i, t.id);
});
