// The Match Guide in the forum's style. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const main = (p) => page(p).split('<main')[1].split('</main>')[0];
const files = readdirSync('src/content/matches').filter((f) => f.endsWith('.md'));
const src = (f) => readFileSync(`src/content/matches/${f}`, 'utf8');
const dirs = (p) => readdirSync(`dist${p}`, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => `${p}${d.name}/`);
const MATCHES = files.map((f) => `/matches/${f.slice(0, -3)}/`);
const LISTS = ['/matches/', '/matches/all/', '/matches/top-rated/', '/matches/modern/', '/matches/classic/', '/matches/promotion/', '/matches/year/', ...dirs('/matches/promotion/'), ...dirs('/matches/year/')];

test('every match page sits on the board, with one main heading and both menus', () => {
  for (const p of [...LISTS, ...MATCHES]) {
    const h = main(p);
    assert.match(h, /class="board wrap/, p);
    assert.equal((h.match(/<h1/g) ?? []).length, 1, p);
    const bar = h.split('class="b-bar"')[1].split('</nav>')[0], sub = h.split('class="b-sub"')[1].split('</nav>')[0];
    assert.match(bar, /href="\/matches\/" aria-current/, p);
    for (const l of ['all', 'top-rated', 'modern', 'classic', 'promotion', 'year']) assert.ok(sub.includes(`href="/matches/${l}/"`), `${p} ${l}`);
    assert.match(h, /data-board-style="blue"/, p);
    assert.match(page(p), /src="\/js\/forum\.js/, p);
    assert.doesNotMatch(h, /class="card[ "]/, p);
  }
  assert.match(main('/matches/all/').split('class="b-sub"')[1], /href="\/matches\/all\/" aria-current="page"/);
});

test('all matches lists every match, with what the filters need', () => {
  const rows = [...main('/matches/all/').matchAll(/<tr[^>]*data-match[^>]*>/g)].map((m) => m[0]);
  assert.equal(rows.length, files.length);
  for (const r of rows) for (const a of ['era', 'promotion', 'year', 'type', 'rating', 'search']) assert.ok(r.includes(`data-${a}`), `${a}: ${r}`);
  for (const p of MATCHES) assert.ok(main('/matches/all/').includes(`href="${p}"`), p);
});

test('a match reads like a topic: tape, ratings, review by Darkstar, then the replies', () => {
  for (const p of MATCHES) {
    const h = main(p), at = (s) => { const i = h.indexOf(s); assert.ok(i > 0, `${p}: ${s}`); return i; };
    const order = ['id="tape"', 'id="ratings"', 'id="review"', 'id="discuss"'].map(at);
    assert.deepEqual(order, [...order].sort((a, b) => a - b), p);
    assert.match(h.slice(at('class="f-post m-review"'), at('id="discuss"')), /Darkstar/, p);
    assert.match(h.slice(at('class="f-post m-review"'), at('id="discuss"')), /src="\/avatars\/darkstar\.webp"/, p);
    at('data-fan-rating'); at('data-match-thread'); at('class="facts"');
  }
});

test('a match without a review says so, and never makes one up', () => {
  for (const f of files) {
    const body = src(f).split(/^---$/m).slice(2).join('---').replace(/<!--[\s\S]*?-->/g, '').trim();
    if (!body) assert.match(main(`/matches/${f.slice(0, -3)}/`), /The review for this match is being written/, f);
  }
});

test('promotions and years are board rows with a count and a match', () => {
  const promos = main('/matches/promotion/');
  for (const p of dirs('/matches/promotion/')) assert.ok(promos.includes(`href="${p}"`), p);
  const years = main('/matches/year/');
  for (const p of dirs('/matches/year/')) {
    const row = years.split('<tr').find((r) => r.includes(`href="${p}"`));
    const n = files.filter((f) => f.startsWith(p.split('/')[3])).length;
    assert.match(row, new RegExp(`class="b-num"[^>]*>${n}<`), p);
  }
});

test('no picture or link on the match pages is broken', () => {
  for (const p of [...LISTS, ...MATCHES]) {
    const h = main(p);
    for (const [, s] of h.matchAll(/<img[^>]*src="(\/[^"?]+)/g)) assert.ok(existsSync(`dist${decodeURI(s)}`), `${p}: ${s}`);
    for (const [, l] of h.matchAll(/href="(\/[^"#?]*\/)["#?]/g)) assert.ok(existsSync(`dist${l}index.html`), `${p}: ${l}`);
    assert.doesNotMatch(h, /src="\/promotions\/(nwa|dragon-gate)/, p);
  }
});
