// The More tab, and pages with nothing on them staying out of the menus. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const page = (f) => readFileSync(`dist/${f}index.html`, 'utf8');
const main = (f) => page(f).split('<main')[1].split('</main>')[0];
const files = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md')) : []);
const MORE = ['/promotions/', '/ratings/', '/me-vs-meltzer/', '/dna/', '/lists/', '/watch/', '/on-this-day/'];
const row = (h) => h.split('aria-label="More menu"')[1]?.split('</nav>')[0] ?? '';

test('pages that belong to no tab share the More tab and its row', () => {
  for (const p of MORE) {
    const h = main(p.slice(1));
    assert.match(h.split('class="b-bar"')[1].split('</nav>')[0], /<a href="\/promotions\/" aria-current="true">More<\/a>/, p);
    for (const q of MORE) assert.ok(row(h).includes(`href="${q}"`), `${p} has no link to ${q}`);
    assert.match(row(h), new RegExp(`href="${p}" aria-current="page"`), p);
  }
  assert.match(row(main('promotions/ecw/')), /href="\/promotions\/" aria-current="true"/);
  assert.match(row(main('dna/mjf-ric-flair/')), /href="\/dna\/" aria-current="true"/);
});
test('the tab is on every page of the site but only lit on its own', () => {
  const bar = main('matches/all/').split('class="b-bar"')[1].split('</nav>')[0];
  assert.match(bar, /<a href="\/promotions\/">More<\/a>/);
  assert.equal(row(main('matches/all/')), '');
});
test('today’s companies keep the row they were picked from', () => {
  const sub = main('promotions/aew/').split('aria-label="Current menu"')[1].split('</nav>')[0];
  assert.match(sub, /href="\/promotions\/aew\/" aria-current="page"/);
});

test('a page with nothing on it yet is linked from no menu, footer or list, and its address still works', () => {
  const columns = files('src/content/columns').map((f) => readFileSync(`src/content/columns/${f}`, 'utf8'));
  const empty = [];
  if (!columns.length) empty.push('columns/');
  for (const s of ['i-was-there', 'analysis']) if (!columns.some((c) => new RegExp(`^series: *["']?${s}`, 'm').test(c))) empty.push(`columns/${s}/`);
  if (!files('src/content/paths').length) empty.push('watch/starter-paths/');
  for (const e of empty) {
    assert.ok(existsSync(`dist/${e}index.html`), e);
    for (const p of ['', 'matches/all/', 'watch/', 'lists/', 'about/', 'forum/']) assert.ok(!page(p).includes(`href="/${e}"`), `${p || 'home'} links to ${e}`);
    assert.ok(!JSON.parse(readFileSync('dist/data/jump.json', 'utf8')).some((x) => x.u === `/${e}`), `jump list: ${e}`);
  }
});
test('the lists page doesn’t promise hand-picked lists it doesn’t have', () => {
  assert.equal(/id="mine"/.test(main('lists/')), files('src/content/lists').length > 0);
});

test('the calendar and its Next buttons only lead to days with a match', () => {
  const data = JSON.parse(readFileSync('dist/data/on-this-day.json', 'utf8')), days = Object.keys(data).sort();
  const cal = main('on-this-day/').split('class="otd-cal"')[1];
  assert.deepEqual([...cal.matchAll(/href="\/on-this-day\/(\d\d-\d\d)\/"/g)].map((m) => m[1]).sort(), days);
  assert.equal([...cal.matchAll(/class="otd-day/g)].length, 366);
  assert.doesNotMatch(cal, /\b0 matches/);
  for (const d of [days[0], days.at(-1), '02-29', '12-25']) {
    assert.ok(existsSync(`dist/on-this-day/${d}/index.html`), d);
    const links = [...main(`on-this-day/${d}/`).split('aria-label="Other days"')[1].split('</nav>')[0].matchAll(/on-this-day\/(\d\d-\d\d)\//g)].map((m) => m[1]);
    assert.deepEqual(links, [days.findLast((x) => x < d) ?? days.at(-1), days.find((x) => x > d) ?? days[0]], d);
  }
});

test('big shows with no matches yet wait off the lists', () => {
  const none = readdirSync('src/content/events').map((f) => f.replace(/\.md$/, '')).filter((id) => /No [^<]+ matches on the site yet/.test(main(`vault/events/${id}/`)));
  for (const id of none) for (const p of ['vault/', 'vault/events/', 'vault/ecw/', 'vault/wcw/', 'vault/wwf/']) assert.ok(!main(p).includes(`/vault/events/${id}/`), `${p} links to ${id}`);
});
