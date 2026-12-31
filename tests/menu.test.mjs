// Header menu, CURRENT page and Ctrl K jump list. Reads the built site, so run
// `npm run build` first:  npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const CURRENT = ['wwe', 'nxt', 'evolve', 'aaa', 'aew', 'tna', 'njpw', 'mlw', 'hog', 'nwa'];
const page = (path) => readFileSync(`dist${path}index.html`, 'utf8');
const between = (html, start, end) => {
  const i = html.indexOf(start);
  assert.notEqual(i, -1, `missing ${start}`);
  return html.slice(i, html.indexOf(end, i));
};
const hrefs = (html) => [...html.matchAll(/href="(\/[^"#?]*)/g)].map((m) => m[1]);
const built = (href) => existsSync(`dist${href}${href.endsWith('/') ? 'index.html' : ''}`);
const loadMenu = () => { const module = { exports: {} }; new Function('module', readFileSync('public/js/menu.js', 'utf8'))(module); return module.exports; };

test('the CURRENT panel lists the ten promotions in order', () => {
  const panel = between(page('/'), 'id="menu-current"', '<!--/menu-->');
  assert.deepEqual(hrefs(panel).filter((h) => h.startsWith('/promotions/')), CURRENT.map((id) => `/promotions/${id}/`));
});

test('the phone drawer has CURRENT with the same promotions', () => {
  const drawer = between(page('/'), 'id="siteDrawer"', '</aside>');
  assert.ok(hrefs(drawer).includes('/current/'));
  for (const id of CURRENT) assert.ok(hrefs(drawer).includes(`/promotions/${id}/`), id);
});

test('every menu button names a panel that exists', () => {
  const html = page('/');
  const ids = [...between(html, 'class="inline-nav"', '</nav>').matchAll(/aria-controls="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(ids.length >= 5);
  for (const id of ids) assert.ok(html.includes(`id="${id}"`), id);
});

test('no menu or drawer link is dead', () => {
  const html = page('/');
  const links = [...hrefs(between(html, 'class="inline-nav"', '</nav>')), ...hrefs(between(html, 'id="siteDrawer"', '</aside>'))];
  assert.deepEqual([...new Set(links)].filter((h) => !built(h)), []);
});

test('/current/ shows exactly the ten promotions', () => {
  const main = between(page('/current/'), '<main', '</main>');
  // The video wall links to each one too, so count every promotion once.
  assert.deepEqual([...new Set(hrefs(main).filter((h) => /^\/promotions\/.+/.test(h)))], CURRENT.map((id) => `/promotions/${id}/`));
});

test('every Ctrl K entry opens a real page', () => {
  const items = JSON.parse(readFileSync('dist/data/jump.json', 'utf8'));
  assert.ok(items.length > 150);
  assert.deepEqual(items.filter((i) => !built(i.u)).map((i) => i.u), []);
});

test('every logo shown carries its source and license', () => {
  const facts = JSON.parse(readFileSync('src/data/promotion-facts.json', 'utf8'));
  for (const id of ['wwe', 'nxt', 'aew', 'hog']) {
    assert.match(facts[id].logo?.source ?? '', /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/, id);
    assert.ok(facts[id].logo.license, id);
    assert.ok(built(facts[id].logo.src), id);
  }
});

const ITEMS = [
  { g: 'Wrestler', n: 'Mercedes Moné', u: '/m/' },
  { g: 'Wrestler', n: '"Stone Cold" Steve Austin', u: '/a/' },
  { g: 'Promotion', n: 'Jim Crockett Promotions', a: 'JCP / NWA', u: '/j/' },
  { g: 'Promotion', n: 'National Wrestling Alliance', a: 'NWA', u: '/n/' },
];
test('jump search finds a promotion by its initials, exact match first', () => {
  assert.deepEqual(loadMenu().match(ITEMS, 'nwa').map((i) => i.u), ['/n/', '/j/']);
});
test('jump search ignores accents, quotes and word order', () => {
  const { match } = loadMenu();
  assert.equal(match(ITEMS, 'mone')[0].u, '/m/');
  assert.equal(match(ITEMS, 'austin stone cold')[0].u, '/a/');
});
test('jump search returns nothing for nonsense', () => {
  assert.deepEqual(loadMenu().match(ITEMS, 'zzzz'), []);
});

test('menu text stays readable on red, even when a theme has a pale red', () => {
  const module = { exports: {} };
  new Function('module', readFileSync('public/js/contrast.js', 'utf8'))(module);
  const { guard, ratio } = module.exports;
  const p = guard({ bg: '111014', panel: '1b1a20', white: 'f3eee3', muted: 'a59f97', orange: 'd4a537', red: 'ff9a9a', cyan: '3f7fd9' }).palette;
  assert.ok(p.red_plate, 'no red_plate colour');
  assert.ok(ratio(p.white, p.red_plate) >= 4.5);
  assert.equal(p.red, 'ff9a9a'); // the ropes keep the theme's own red
  // A theme whose text is mid-bright (hacker-den): the red has to go darker, not lighter.
  const dim = guard({ bg: '000000', panel: '000000', white: '00b000', muted: '00a000', orange: '00b000', red: 'ff0000', cyan: '00b000' }).palette;
  assert.ok(ratio(dim.white, dim.red_plate) >= 4.5);
});

test('the navbar buttons are slanted like the menus, with no rounded boxes', () => {
  const css = readFileSync('src/styles/global.css', 'utf8');
  const rule = css.split('\n').filter((l) => l.startsWith('.header-tools :is(.theme-button, .account-btn, .search-link, .menu-toggle)'));
  assert.match(rule[0], /border-radius: 0/);
  assert.match(rule[1], /skewX\(-12deg\)/);
  assert.match(css, /\.header-tools \.theme-menu \{[^}]*clip-path: polygon/);
});
