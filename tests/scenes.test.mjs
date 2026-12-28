// Each part of the site has a scene behind it. src/look.json says which one, in one place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, globSync, readFileSync, statSync } from 'node:fs';

const read = (f) => readFileSync(f, 'utf8');
const { scenes, sections, pages, start } = JSON.parse(read('src/look.json')).background;
const scene = (f) => read(`dist/${f}`).match(/<html[^>]*data-scene="([a-z]+)"/)?.[1];

test('every scene has its pictures, small enough to load fast', () => {
  assert.ok(scenes[start], 'the first scene is missing');
  for (const [name, s] of Object.entries(scenes)) for (const f of [s.page, s.header]) {
    assert.ok(existsSync(`public${f}`), `${name}: ${f} is missing`);
    assert.ok(statSync(`public${f}`).size < 160_000, `${f} is too big`);
  }
});

test('sections only name scenes that exist', () => {
  for (const [href, name] of Object.entries(sections)) assert.ok(scenes[name], `${href} wants ${name}`);
});

test('the barbed wire warehouse stands behind the hardcore pages, and only those', () => {
  const hard = ['/promotions/ecw/', '/promotions/czw/', '/promotions/iwa-ms/', '/eras/ecw/', '/eras/iwa-mid-south/'];
  assert.deepEqual(Object.keys(pages).filter((p) => pages[p] === 'warehouse').sort(), [...hard].sort());
  for (const [href, name] of Object.entries(pages)) { assert.ok(scenes[name], `${href} wants ${name}`); assert.equal(scene(`${href.slice(1)}index.html`), name, href); }
  for (const f of ['promotions/index.html', 'promotions/wwe/index.html', 'promotions/gcw/index.html']) assert.equal(scene(f), 'stadium', f);
  assert.equal(scene('eras/attitude/index.html'), 'towers');
});

test('WRW Towers stands behind Outlaw Territory, the forum and the site pages', () => {
  for (const f of ['outlaw/index.html', 'outlaw/roster/index.html', 'forum/index.html', 'forum/rules/index.html', 'about/index.html', 'privacy/index.html', 'help/index.html', 'membership/index.html', 'account/index.html', 'search/index.html', '404.html']) assert.equal(scene(f), 'towers', f);
});

test('the stadium stands behind the wrestling pages and the tributes', () => {
  for (const f of ['index.html', 'matches/index.html', 'titles/index.html', 'current/index.html', 'wrestlers/index.html', 'tapes/index.html', 'tributes/index.html']) assert.equal(scene(f), 'stadium', f);
});

test('every page has exactly one scene, and the header takes its picture from it', () => {
  for (const f of globSync('dist/**/*.html').filter((f) => read(f).includes('site-header'))) assert.ok(scenes[read(f).match(/<html[^>]*data-scene="([a-z]+)"/)?.[1]], f);
  const css = read('src/styles/forum.css');
  assert.match(css, /\.b-banner \{[^}]*var\(--scene\)/);
  assert.doesNotMatch(css, /\.b-banner \{[^}]*repeating-linear-gradient/, 'the square pattern is back');
  for (const f of globSync('src/styles/*.css')) assert.doesNotMatch(read(f), /\/scenes\//, `${f} names a scene picture itself`);
});

test('the forum front page has the same header as the rest, so its screens do not cover WRW Towers', () => {
  assert.doesNotMatch(read('src/styles/forum.css'), /\.is-index \.b-banner/);
});

test('a changed picture shows right away, not hours later', () => {
  const css = read('dist/index.html');
  for (const s of Object.values(scenes)) for (const f of [s.page, s.header]) assert.match(css, new RegExp(`url\\(${f.replaceAll('.', '\\.')}\\?v=[0-9a-f]{10}\\)`), f);
});

test('the bingo hall tape stands behind the whole Vault, ECW included', () => {
  const pages = globSync('dist/vault/**/index.html');
  assert.ok(pages.length > 10);
  for (const f of pages) assert.equal(scene(f.slice(5)), 'hall', f);
});

// Runs the real light show on a fake screen and lists what it draws.
const show = (name, times) => {
  const calls = [], grad = { addColorStop() {} }, x = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (...a) => { calls.push([k, t.globalAlpha ?? 1, ...a]); return grad; }), set: (t, k, v) => { t[k] = v; return true; } });
  const frames = [], root = { dataset: { scene: name }, classList: { contains: () => true } }, cv = { getContext: () => x };
  new Function('document', 'innerWidth', 'innerHeight', 'scrollY', 'addEventListener', 'MutationObserver', 'requestAnimationFrame', 'Math', read('public/js/lights.js'))(
    { querySelector: () => cv, documentElement: root, hidden: false, addEventListener() {} }, 1920, 900, 0, () => {}, class { observe() {} }, (f) => frames.push(f), { ...Object.fromEntries(Object.getOwnPropertyNames(Math).map((k) => [k, Math[k]])), random: () => 0.05 });
  return times.map((t) => { calls.length = 0; frames.pop()(t); return [...calls]; });
};

test('WRW Towers gets rain, not spotlights', () => {
  const [f] = show('towers', [5000]);
  assert.ok(f.some(([k]) => k === 'stroke')); assert.ok(!f.some(([k]) => k === 'createLinearGradient'));
});

test('the warehouse has its lamps and nothing from the stadium', () => {
  const [f] = show('warehouse', [5000]), spots = f.filter(([k]) => k === 'createLinearGradient');
  assert.equal(spots.length, 2, 'two lamps'); assert.ok(!f.some(([k]) => k === 'stroke'));
});

test('the lamp flickers now and then, and never fast enough to bother anyone', () => {
  const times = Array.from({ length: 700 }, (_, i) => 5000 + i * 90), lit = show('warehouse', times).map((f) => f.find(([k]) => k === 'fill')[1]);
  const dips = times.filter((_, i) => i && lit[i] < 0.6 && lit[i - 1] >= 0.6);
  assert.ok(dips.length >= 2, 'it never flickers');
  assert.ok(lit.filter((v) => v < 0.6).length < lit.length * 0.1, 'it is dark too often');
  for (const d of dips) assert.ok(dips.filter((e) => e >= d && e < d + 1000).length <= 2, 'more than two dips in a second');
});

test('the bingo hall gets one slow tracking line now and then, and nothing from the stadium', () => {
  const times = Array.from({ length: 400 }, (_, i) => 5000 + i * 90), frames = show('hall', times);
  assert.ok(!frames.flat().some(([k]) => k === 'createLinearGradient' || k === 'stroke'));
  const rows = frames.map((f) => f.filter(([k]) => k === 'fillRect')).map((r) => r.length && Math.min(...r.map((c) => c[3])));
  const on = rows.filter(Boolean).length / rows.length;
  assert.ok(on > 0.1 && on < 0.5, `on screen ${on} of the time`);
  const run = rows.slice(rows.findIndex(Boolean, 0));
  for (let i = 1; run[i] && i < 20; i++) assert.ok(run[i] <= run[i - 1] && run[i - 1] - run[i] < 40, 'it jumps');
});
