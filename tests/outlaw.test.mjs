// Outlaw Territory Wrestling: the league's page, a page for each title, and the leather and
// color buttons. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { existsSync, readFileSync } from 'node:fs';

const { titles, colors, leathers } = JSON.parse(readFileSync('src/data/otw.json', 'utf8'));
const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const words = (html) => html.replace(/<script.*?<\/script>|<[^>]+>/gs, ' ').replace(/\s+/g, ' ');

test('every belt has a picture in every leather and color, in both sizes', () => {
  assert.equal(titles.length, 8); assert.equal(leathers.length * colors.length, 12);
  for (const t of titles) for (const [l] of leathers) for (const [c] of colors) for (const s of ['', '-small']) {
    const f = `public/outlaw/belts/${t.slug}-${l}-${c}${s}.webp`; assert.ok(existsSync(f), f);
  }
});
test('the league page shows all eight titles and says it is made up and coming later', () => {
  const html = page('/outlaw/'), text = words(html);
  for (const t of titles) assert.ok(html.includes(`href="/outlaw/${t.slug}/"`), t.slug);
  assert.match(text, /Every territory needs an outlaw/); assert.match(text, /made up/); assert.match(text, /hasn’t opened yet/); assert.match(text, /1985/);
});
test('each title has its own page: vacant, with the buttons', () => {
  for (const t of titles) {
    const html = page(`/outlaw/${t.slug}/`), text = words(html);
    assert.match(html, new RegExp(`<h1[^>]*>OTW ${t.name}</h1>`)); assert.ok(text.includes(t.note)); assert.match(text, /Vacant/);
    assert.equal([...html.matchAll(/data-otw-leather="/g)].length, 2); assert.equal([...html.matchAll(/data-otw-color="/g)].length, 6);
    assert.equal([...html.matchAll(/data-otw-(?:leather|color)="[^"]+" aria-pressed="true"/g)].length, 2);
    assert.match(html, new RegExp(`data-otw-belt="${t.slug}"`));
  }
});
test('the league keeps its own name: no WRW titles, and “Outlaw” never stands alone', () => {
  for (const p of ['/outlaw/', ...titles.map((t) => `/outlaw/${t.slug}/`)]) {
    const main = words(page(p).match(/<div class="b-page">.*<\/main>/s)[0]);
    assert.doesNotMatch(main, /WRW [\w’ ]*(?:Title|Champion)/, p); assert.doesNotMatch(main, /\bOutlaw (?!Territory)/, p);
  }
});
test('the menus lead to it', () => assert.match(page('/'), /href="\/outlaw\/"/));

/* the buttons */
function browser(saved) {
  const el = (d) => ({ dataset: d, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(_, f) { this.click = f; } });
  const L = leathers.map(([x]) => el({ otwLeather: x })), C = colors.map(([x]) => el({ otwColor: x }));
  const big = { ...el({ otwBelt: 'texas' }), src: '' }, small = { ...el({ otwBelt: 'florida', otwSmall: '' }), src: '' }, store = { 'wr-otw': saved };
  const localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
  const all = { '[data-otw-leather]': L, '[data-otw-color]': C, '[data-otw-belt]': [big, small] };
  vm.runInNewContext(readFileSync('public/js/outlaw.js', 'utf8'), { localStorage, document: { querySelectorAll: (q) => all[q] } });
  return { L, C, big, small, store };
}
const on = (list) => list.filter((b) => b.attrs['aria-pressed'] === 'true').length;
test('a button changes every belt on the page and the choice is kept', () => {
  const b = browser();
  b.C.find((x) => x.dataset.otwColor === 'green').click(); b.L.find((x) => x.dataset.otwLeather === 'color').click();
  assert.equal(b.big.src, '/outlaw/belts/texas-color-green.webp'); assert.equal(b.small.src, '/outlaw/belts/florida-color-green-small.webp');
  assert.equal(b.store['wr-otw'], 'color-green'); assert.equal(on(b.L), 1); assert.equal(on(b.C), 1);
});
test('the last choice comes back, and a broken one is ignored', () => {
  assert.equal(browser('color-purple').big.src, '/outlaw/belts/texas-color-purple.webp');
  assert.equal(browser('../../x').big.src, '');
});
