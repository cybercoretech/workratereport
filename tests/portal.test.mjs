// The main page: a 2000s portal in the forum's style. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const main = page('/').split('<main')[1].split('</main>')[0];
const block = (id) => { const at = main.indexOf(`id="${id}"`); assert.ok(at > 0, id); return main.slice(at).split('<!--/block-->')[0]; };

test('the main page uses the forum board, with its own menu', () => {
  assert.match(main, /class="board wrap is-index"/);
  const bar = main.slice(main.indexOf('class="b-bar"')).split('</nav>')[0];
  for (const href of ['/', '/matches/', '/titles/', '/wrestlers/', '/vault/', '/forum/']) assert.ok(bar.includes(`href="${href}"`), href);
  assert.match(bar, /href="\/" aria-current="page"/);
  assert.equal((main.match(/<h1/g) ?? []).length, 1);
});

test('one style switch works on the main page and the forum', () => {
  for (const p of ['/', '/forum/']) {
    assert.match(page(p), /data-board-style="blue"/, p);
    assert.match(page(p), /localStorage\.getItem\('wr-board'\)/, p);
    assert.match(page(p), /src="\/js\/forum\.js/, p);
  }
});

test('the champions block matches the champions file, with photos and belts', () => {
  const { titles } = json('src/data/champions.json'), champs = block('champions');
  const rows = [...champs.matchAll(/<li data-title="([^"]+)" data-champ="([^"]+)"/g)].map((m) => [m[1].replaceAll('&#39;', "'"), m[2]]);
  assert.ok(rows.length >= 6, `${rows.length} champions`);
  for (const [title, slug] of rows) assert.ok(titles.some((t) => t.title === title && t.holders.includes(slug)), `${slug}: ${title}`);
  for (const [, src] of champs.matchAll(/<img[^>]*src="([^"]+)"/g)) assert.ok(existsSync(`dist${src}`), src);
  assert.ok((champs.match(/src="\/titles\//g) ?? []).length >= 6, 'belts');
});

test('every block links to real pages', () => {
  for (const id of ['menu', 'promotions', 'memory', 'motw', 'latest', 'champions', 'vault', 'dna', 'numbers', 'rooms']) {
    const links = [...block(id).matchAll(/href="(\/[^"#?]*)/g)].map((m) => m[1]);
    if (id !== 'numbers') assert.ok(links.length, `${id} has links`);
    for (const l of links) assert.ok(existsSync(`dist${l}index.html`), `${id}: ${l}`);
  }
  for (const id of ['wwe', 'nxt', 'evolve', 'aaa', 'aew', 'mlw', 'hog', 'nwa']) assert.ok(block('promotions').includes(`href="/promotions/${id}/"`), id);
});

test('matches show newest first, and no picture is missing', () => {
  const dates = [...block('latest').matchAll(/datetime="([\d-]+)"/g)].map((m) => m[1]);
  assert.equal(dates.length, 6);
  assert.deepEqual(dates, [...dates].sort().reverse());
  for (const [, src] of main.matchAll(/<img[^>]*src="(\/[^"]+)"/g)) assert.ok(existsSync(`dist${src.split("?")[0]}`), src);
});

test('forum rooms on the main page fill in from the live forum', () => {
  const rooms = block('rooms');
  assert.match(main, /data-forum="front"/);
  assert.ok((rooms.match(/data-room="/g) ?? []).length >= 4);
  assert.match(main, /data-numbers/);
  assert.match(main, /data-following-box hidden/);
});

test('promotions without permission for a logo show their name only', () => {
  assert.doesNotMatch(main, /src="\/promotions\/nwa/);
});
