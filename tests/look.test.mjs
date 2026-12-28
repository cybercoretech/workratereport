// One settings file, src/look.json, decides how the whole site looks.
// These tests keep it that way: change it there and it changes everywhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, globSync, readFileSync } from 'node:fs';

const read = (f) => readFileSync(f, 'utf8');
const look = () => JSON.parse(read('src/look.json'));
const pages = globSync('dist/**/*.html').filter((f) => read(f).includes('site-header'));
const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi;
const colors = (f) => (read(f).replace(/&#\w+;|href="#[^"]*"|url\(#[^)]*\)/g, '').match(HEX) ?? []);

test('every page takes its colors from the settings file', () => {
  const { palette, theme } = look();
  assert.ok(pages.length > 500, `only ${pages.length} pages`);
  for (const f of pages) {
    const html = read(f);
    assert.match(html, new RegExp(`<style data-look>[^<]*--accent: ?#${palette.orange}`, 'i'), `${f} has no settings`);
    assert.ok(html.includes(`data-theme="${theme.id}"`), `${f} starts on another theme`);
    assert.ok(html.includes(`name="theme-color" content="#${palette.bg}"`), f);
  }
});

test('every page has one background, once', () => {
  const { scenes, start } = look().background;
  assert.ok(existsSync(`public${scenes[start].page}`), 'the background picture is missing');
  for (const f of pages) assert.equal(read(f).split('class="stage"').length - 1, 1, f);
  for (const f of globSync('src/styles/*.css')) assert.doesNotMatch(read(f), /(^|[},\s])(html|body)(\[[^\]]*\])?(::before|::after)?\s*\{[^}]*background(-image)?:(?!\s*(none|var\(--night\)))/, `${f} paints its own page background`);
});

test('tribute pages keep the background quiet', () => {
  for (const f of globSync('dist/tributes/**/*.html')) assert.match(read(f), /<html[^>]*data-quiet/, f);
  assert.doesNotMatch(read('dist/index.html'), /<html[^>]*data-quiet/);
});

test('our own look is the default, and Ten Pounds of Gold is still on the list', () => {
  const js = read('public/js/theme.js'), { theme, palette } = look();
  assert.equal(theme.label, 'REST IN PURPLE');
  assert.match(js, /window\.WRLook/);
  assert.ok(!js.includes(palette.orange), 'the theme picker has its own copy of our colors');
  assert.equal(JSON.parse(read('src/themes.json')).themes[0].label, 'TEN POUNDS OF GOLD');
  assert.ok(!js.includes(theme.id), 'the name lives in the settings file');
});

test('someone who still has the old default saved gets the new look', () => {
  assert.match(read('dist/index.html'), /old !== 'ten-pounds-of-gold'/);
});

test('stars stay gold, so the purple star stands out', () => {
  assert.match(read('src/styles/global.css'), /\.stars-row i \{ background: [^}]*var\(--gold/);
  assert.doesNotMatch(read('src/styles/portal.css'), /\.stars-row i \{[^}]*#/);
});

// The guard. Colors typed straight into a file can only go down, never up.
test('no new colors are typed outside the settings file', () => {
  const allowed = JSON.parse(read('tests/look-allowed.json'));
  const files = [...globSync('src/styles/*.css'), ...globSync('src/**/*.astro')];
  const over = [];
  for (const f of files) { const n = colors(f).length, max = allowed[f] ?? 0; if (n > max) over.push(`${f}: ${n} colors, ${max} allowed`); }
  assert.deepEqual(over, [], 'Add the color to src/look.json and use its name (var(--accent), var(--gold), var(--live)) instead');
});
