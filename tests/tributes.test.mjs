// Tribute pages: facts, photo credits, official video and links. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const file = (path) => `dist${path}index.html`;
const page = (path) => (existsSync(file(path)) ? readFileSync(file(path), 'utf8') : '');
const json = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null);
const main = (path) => { const h = page(path); return h.slice(h.indexOf('<main'), h.indexOf('</main>')); };
const FREE = /^(cc0|public domain|pd\b|cc by(-sa)? \d)/i;
const PAGES = ['/tributes/', '/tributes/bray-wyatt/', '/tributes/bronson-reed/'];

test('the three tribute pages are built, with one h1 each', () => {
  for (const p of PAGES) assert.equal((main(p).match(/<h1/g) ?? []).length, 1, p);
});

test('the hub links to both features and to everyone with a write-up', () => {
  const h = main('/tributes/');
  for (const p of PAGES.slice(1)) assert.ok(h.includes(`href="${p}"`), p);
  for (const p of json('src/data/tributes.json')?.people ?? [{ slug: 'none' }]) assert.ok(h.includes(`id="${p.slug}"`), p.slug);
});

test('everyone has a date, and the age given fits the dates', () => {
  const data = json('src/data/tributes.json');
  assert.ok(data);
  for (const p of data.people) {
    assert.match(p.died, /^2026-\d\d-\d\d$/, p.slug);
    assert.ok(p.sources.length >= 2, `${p.slug}: two sources`);
    if (!p.born) { assert.equal(p.age, null, p.slug); continue; }
    const [by, bm, bd] = p.born.split('-').map(Number), [dy, dm, dd] = p.died.split('-').map(Number);
    assert.equal(p.age, dy - by - (dm < bm || (dm === bm && dd < bd) ? 1 : 0), p.slug);
  }
  const days = data.roll.map((r) => r.died);
  assert.deepEqual(days, [...days].sort());
});

test('every tribute photo is free to use, credited where it is shown and on the credits page', () => {
  const photos = json('src/data/tribute-photos.json');
  assert.ok(photos && Object.keys(photos).length > 10);
  const shown = PAGES.map(main).join('');
  for (const [id, p] of Object.entries(photos)) {
    assert.match(p.license, FREE, id);
    assert.ok(p.credit, id);
    assert.match(p.source, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/, id);
    assert.ok(existsSync(`dist${p.src}`), id);
    assert.ok(shown.includes(p.src), `${id}: used`);
    assert.ok(shown.includes(p.source), `${id}: credited on the page`);
    assert.ok(page('/credits/').includes(p.source), `${id}: on the credits page`);
  }
});

test('tributes are in the menu, the phone drawer, the footer and the profiles', () => {
  const home = page('/');
  assert.ok(home.slice(home.indexOf('id="menu-wrestlers"'), home.indexOf('<!--/menu-->', home.indexOf('id="menu-wrestlers"'))).includes('href="/tributes/"'));
  assert.ok(home.slice(home.indexOf('id="siteDrawer"'), home.indexOf('</aside>')).includes('href="/tributes/"'));
  assert.ok(home.slice(home.indexOf('<footer class="site-footer"')).includes('href="/tributes/"'));
  assert.ok(main('/').includes('href="/tributes/"'));
  assert.ok(main('/wrestlers/bray-wyatt/').includes('href="/tributes/bray-wyatt/"'));
});

test('facts that are easy to get wrong', () => {
  const wyatt = main('/tributes/bray-wyatt/'), reed = main('/tributes/bronson-reed/');
  for (const w of ['Windham Rotunda', 'May 23, 1987', 'August 24, 2023']) assert.ok(wyatt.includes(w), w);
  assert.doesNotMatch(wyatt, /inducted into the WWE Hall of Fame/i);
  for (const w of ['Jermaine Haley', 'August 25, 1988', 'November 27, 2026']) assert.ok(reed.includes(w), w);
  assert.doesNotMatch(reed, /Jerome/);
});

test('the firefly effect never runs with reduced motion or effects off', () => {
  const css = readFileSync('src/styles/tributes.css', 'utf8');
  for (const line of css.split('\n').filter((l) => /animation:/.test(l) && !/animation: none/.test(l))) assert.match(line, /^\s*\.pyro /, line);
});
