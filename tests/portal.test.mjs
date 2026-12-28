// The main page: the big screen, quick buttons, then one full-width section after another. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const main = page('/').split('<main')[1].split('</main>')[0];
const block = (id) => { const at = main.indexOf(`id="${id}"`); assert.ok(at > 0, id); return main.slice(at).split('<!--/block-->')[0]; };

test('the big screen comes first, then the quick buttons, news, forum and champions', () => {
  assert.match(main, /class="board wrap is-index is-home"/); assert.equal((main.match(/<h1/g) ?? []).length, 1);
  const at = ['data-screen', 'data-quick', 'headlines', 'tapes', 'rooms', 'soon', 'champions', 'numbers', 'memory'].map((k) => main.indexOf(k.startsWith('data-') ? k : `id="${k}"`));
  assert.ok(at.every((x) => x > 0), at.join()); assert.deepEqual(at, [...at].sort((x, y) => x - y));
  const quick = main.slice(main.indexOf('data-quick')).split('</nav>')[0];
  for (const href of ['/forum/', '/matches/', '/titles/', '/wrestlers/', '/vault/', '/outlaw/']) assert.ok(quick.includes(`href="${href}"`), href);
  assert.match(quick, /avatars\/otw\.webp/, 'Outlaw Territory wears its own logo');
});
test('the big screen works without JavaScript, for keyboards, and can be paused', () => {
  const s = main.slice(main.indexOf('data-screen')).split('</section>')[0], tabs = [...s.matchAll(/role="tab"[^>]*aria-controls="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(tabs.length, 4); for (const id of tabs) assert.match(s, new RegExp(`id="${id}"[^>]*role="tabpanel"|role="tabpanel"[^>]*id="${id}"`), id);
  assert.equal((s.match(/aria-selected="true"/g) ?? []).length, 1); assert.match(s, /data-hold/);
  for (const [, l] of s.matchAll(/href="(\/[^"#?]*)/g)) assert.ok(existsSync(`dist${l}index.html`), l);
  const js = readFileSync('public/js/home.js', 'utf8'); assert.match(js, /prefers-reduced-motion/); assert.match(js, /visibilitychange/);
});
test('the pick’em slide says when picks lock, and knows when they have', () => {
  const card = json('src/data/pickem.json').find((c) => main.includes(`Call ${c.name}`)); assert.ok(card); assert.ok(main.includes(`data-closes="${card.closes}"`));
  assert.match(main, /Picks lock [A-Z][a-z]+ \d+, \d+:\d\d [AP]M Pacific/);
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
  for (const id of ['memory', 'motw', 'champions', 'numbers', 'rooms', 'headlines', 'otd']) {
    const links = [...block(id).matchAll(/href="(\/[^"#?]*)/g)].map((m) => m[1]);
    if (id !== 'numbers') assert.ok(links.length, `${id} has links`);
    for (const l of links) assert.ok(existsSync(`dist${l}index.html`), `${id}: ${l}`);
  }
});

test('no picture on the main page is missing', () => {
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
