// Every page sits on the board, in the board's own parts. Tributes stay quiet. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const files = readdirSync('dist', { recursive: true }).filter((f) => f.endsWith('.html') && !f.startsWith('pagefind') && !f.startsWith('tributes/'));
const main = (f) => { const h = readFileSync(`dist/${f}`, 'utf8'); return h.includes('<main') ? h.split('<main')[1].split('</main>')[0] : null; };
const pages = files.map((f) => [f, main(f)]).filter(([, h]) => h);

test('every page but the tributes is on the board', () => {
  assert.ok(pages.length > 600, `${pages.length} pages`);
  assert.deepEqual(pages.filter(([, h]) => !/class="board wrap/.test(h)).map(([f]) => f), []);
});
test('none of the old page parts are left', () => {
  assert.deepEqual(pages.filter(([, h]) => /class="(hero|section wrap|section-head|grid|card|panel|eyebrow)[ "]/.test(h)).map(([f]) => f), []);
});
test('each page has one main heading, and the style switch works on it', () => {
  // A member's page gets its heading from their profile; the account page has one signed in, one signed out.
  const own = ['u/index.html', 'account/index.html', 'desk/index.html', 'forum/t/index.html'];
  assert.deepEqual(pages.filter(([f, h]) => !own.includes(f) && (h.match(/<h1/g) ?? []).length !== 1).map(([f]) => f), []);
  assert.deepEqual(pages.filter(([f]) => !readFileSync(`dist/${f}`, 'utf8').includes('src="/js/forum.js')).map(([f]) => f), []);
});
test('no two parts of a page share an id', () => {
  for (const [f, h] of pages) { const ids = [...h.replace(/<svg[\s\S]*?<\/svg>/g, '').matchAll(/ id="([^"]+)"/g)].map((m) => m[1]); assert.deepEqual(ids.filter((x, i) => ids.indexOf(x) !== i), [], f); }
});
test('links on the converted pages lead somewhere', () => {
  for (const f of ['about', 'contact', 'privacy', 'built-with', 'copyright', 'credits', 'ratings', 'current', 'promotions', 'promotions/aew', 'dna', 'dna/mjf-ric-flair', 'watch', 'watch/services', 'watch/then-and-now', 'watch/starter-paths', 'lists', 'columns', 'on-this-day', 'me-vs-meltzer'])
    for (const [, l] of main(`${f}/index.html`).matchAll(/href="(\/[^"#?]*)/g)) if (!/^\/forum\/r\//.test(l)) assert.ok(existsSync(`dist${l}${l.endsWith('/') ? 'index.html' : ''}`), `${f}: ${l}`);
});
test('On this day draws ratings as they are written, and one table', async () => {
  const data = JSON.parse(readFileSync('dist/data/on-this-day.json', 'utf8'));
  const block = { dataset: { otd: 'page' }, innerHTML: '' }, heading = { textContent: '' };
  globalThis.document = { querySelectorAll: () => [block], querySelector: () => heading };
  globalThis.fetch = async () => ({ ok: true, json: async () => data });
  // Always the same day, one with a rating: some days only have matches nobody has rated yet.
  const [rated] = Object.entries(data).find(([, list]) => list.some((m) => m.meltzer ?? m.mine)), Real = Date;
  globalThis.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [`2027-${rated}T12:00:00`])); } };
  try { (0, eval)(readFileSync('public/js/onthisday.js', 'utf8')); await new Promise((r) => setTimeout(r, 50)); } finally { globalThis.Date = Real; }
  assert.match(block.innerHTML, /<table class="b-table/);
  assert.match(block.innerHTML, /★/);
  assert.doesNotMatch(block.innerHTML, /NaN|undefined/);
  assert.match(heading.textContent, /^(Today|Next up): \w+ \d+/);
});
test('search leaves out the board’s own menus', () => {
  assert.match(main('about/index.html'), /class="b-banner" data-pagefind-ignore/);
});
