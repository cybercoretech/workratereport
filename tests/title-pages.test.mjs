// The title history pages in the forum's style. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const main = (p) => page(p).split('<main')[1].split('</main>')[0];
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const picks = json('src/data/title-picks.json'), history = json('src/data/title-history.json');
const PAGES = ['/titles/', ...picks.map((t) => `/titles/${t.id}/`)];
const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const block = (h, id) => h.split(`id="${id}"`)[1].split('<!--/block-->')[0];

test('every title page sits on the board, with one main heading and the style switch', () => {
  for (const p of PAGES) {
    const h = main(p);
    assert.match(h, /class="board wrap/, p);
    assert.equal((h.match(/<h1/g) ?? []).length, 1, p);
    assert.match(h.split('class="b-bar"')[1].split('</nav>')[0], /href="\/titles\/" aria-current/, p);
    assert.match(page(p), /src="\/js\/forum\.js/, p);
    assert.doesNotMatch(h, /class="(hero|belt-card)[ "]/, p);
    assert.doesNotMatch(h, /<nav class="b-sub"[^>]*><\/nav>/, `${p}: empty menu`);
  }
});

test('the front page has one row per title, with its champion and number of reigns', () => {
  const h = main('/titles/');
  assert.deepEqual([...h.matchAll(/<tr data-title="([^"]+)"/g)].map((m) => m[1]).sort(), picks.map((t) => t.id).sort());
  for (const t of picks) {
    const row = text(h.split(`<tr data-title="${t.id}">`)[1].split('</tr>')[0]);
    const list = history[t.id].reigns, last = list.at(-1).champion;
    if (!t.retired) assert.ok(row.includes(last === 'Vacant' ? 'Vacant' : last.split(/[ (,]/)[0]), `${t.id}: ${row}`);
    else assert.match(row, new RegExp(`${list[0].date.slice(0, 4)}`), t.id);
  }
  assert.match(text(main('/titles/uwf-heavy/')), /Reigns Years/);
  assert.match(text(main('/titles/wwe-championship/')), /Reigns (Dates|Held since)/);
  for (const [, id] of h.split('class="p-jump"')[1].split('</ul>')[0].matchAll(/href="#([^"]+)"/g)) assert.equal(h.split(`id="${id}"`).length, 2, id);
});

test('newest champions and longest reigns are in the right order, champions only', () => {
  const h = main('/titles/'), now = picks.filter((t) => !t.retired && history[t.id].reigns.at(-1).champion !== 'Vacant');
  const ids = (id) => [...new Set([...block(h, id).matchAll(/href="\/titles\/([^"/]+)\//g)].map((m) => m[1]))];
  const date = (id) => history[id].reigns.at(-1).date;
  for (const [id, dir] of [['newest', -1], ['longest', 1]]) {
    const got = ids(id).map(date), all = now.map((t) => date(t.id)).filter((d) => d.length === 10).sort();
    assert.equal(got.length, 5, id);
    assert.deepEqual(got, dir > 0 ? all.slice(0, 5) : all.reverse().slice(0, 5), id);
  }
});

test('a title page shows the belt, the champion, the records and every reign', () => {
  for (const t of picks) {
    const h = main(`/titles/${t.id}/`);
    for (const id of ['belt', 'champion', 'records', 'reigns']) assert.equal(h.split(`id="${id}"`).length, 2, `${t.id}: ${id}`);
    const vacant = history[t.id].reigns.at(-1).champion === 'Vacant';
    assert.match(h, t.retired ? />Last champion</ : vacant ? />Vacant</ : />Champion today</, t.id);
  }
  const wwe = main('/titles/wwe-championship/');
  assert.match(block(wwe, 'champion'), /<img[^>]*src="\/wrestlers\//);
});

test('long lists are split by decade, with working jumps', () => {
  const h = main('/titles/wwe-championship/');
  const jumps = [...h.split('class="p-jump"')[1].split('</ul>')[0].matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
  assert.ok(jumps.length >= 7);
  for (const j of jumps) assert.match(h, new RegExp(`<tr class="b-group" id="${j}"`), j);
  assert.ok(h.split('id="d1980"')[1].split('class="b-group"')[0].includes('Hulk Hogan'));
});

test('no picture or link on the title pages is broken', () => {
  for (const p of PAGES) {
    const h = main(p);
    for (const [, s] of h.matchAll(/<img[^>]*src="(\/[^"?]+)/g)) assert.ok(existsSync(`dist${decodeURI(s)}`), `${p}: ${s}`);
    for (const [, l] of h.matchAll(/href="(\/[^"#?]*\/)["#?]/g)) assert.ok(existsSync(`dist${l}index.html`), `${p}: ${l}`);
    assert.doesNotMatch(h, /src="\/promotions\/(nwa|dragon-gate)/, p);
  }
});
