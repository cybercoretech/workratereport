// The Classic Vault in the forum's style. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const main = (p) => page(p).split('<main')[1].split('</main>')[0];
const ids = (dir) => readdirSync(`src/content/${dir}`).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3));
const text = (dir, id) => readFileSync(`src/content/${dir}/${id}.md`, 'utf8');
const group = (id) => text('promotions', id).match(/^group: *"?(\w+)/m)?.[1] ?? 'modern';
const OLD = ids('promotions').filter((id) => group(id) !== 'modern');
const TERRITORIES = OLD.filter((id) => group(id) === 'territory');
const PROMOS = OLD.map((id) => `/vault/${id}/`), EVENTS = ids('events').map((id) => `/vault/events/${id}/`), FEUDS = ids('feuds').map((id) => `/vault/feuds/${id}/`);
const ALL = ['/vault/', '/vault/territories/', '/vault/events/', '/vault/feuds/', ...PROMOS, ...EVENTS, ...FEUDS];
const rows = (h, kind) => [...h.matchAll(new RegExp(`<tr[^>]*data-${kind}="([^"]+)"`, 'g'))].map((m) => m[1]);
const dates = (h) => [...h.matchAll(/<time datetime="([\d-]+)"/g)].map((m) => m[1]);

test('every Vault page sits on the board, with one main heading and both menus', () => {
  for (const p of ALL) {
    const h = main(p);
    assert.match(h, /class="board wrap/, p);
    assert.equal((h.match(/<h1/g) ?? []).length, 1, p);
    assert.match(h.split('class="b-bar"')[1].split('</nav>')[0], /href="\/vault\/" aria-current/, p);
    assert.ok(h.split('class="b-sub"')[1].split('</nav>')[0].includes('href="/vault/feuds/"'), p);
    assert.match(page(p), /src="\/js\/forum\.js/, p);
    assert.doesNotMatch(h, /class="(card|tile|hero)[ "]/, p);
  }
});

test('the front lists every old promotion once, and the territories page only territories', () => {
  assert.deepEqual(rows(main('/vault/'), 'promo').sort(), [...OLD].sort());
  assert.deepEqual(rows(main('/vault/territories/'), 'promo').sort(), [...TERRITORIES].sort());
});

test('a promotion page has its story, facts and matches, and its own belts', () => {
  const picks = JSON.parse(readFileSync('src/data/title-picks.json', 'utf8'));
  for (const id of OLD) {
    const h = main(`/vault/${id}/`);
    for (const b of ['story', 'facts', 'matches']) assert.ok(h.includes(`id="${b}"`), `${id}: ${b}`);
    assert.ok(h.includes(`href="/promotions/${id}/"`), id);
    assert.deepEqual(rows(h, 'title').sort(), picks.filter((t) => t.promotion === id).map((t) => t.id).sort(), id);
  }
  assert.ok(rows(main('/vault/ecw/'), 'wrestler').length > 0, 'roster');
  assert.ok(main('/vault/wwf/').split('id="stars"')[1].split('<!--/block-->')[0].includes('href="/wrestlers/randy-savage/"'), 'a nickname in the profile name still links');
});

test('every feud and every show with a match is listed, and their matches run oldest first', () => {
  assert.deepEqual(rows(main('/vault/events/'), 'event').sort(), ids('events').filter((id) => dates(main(`/vault/events/${id}/`)).length).sort());
  assert.deepEqual(rows(main('/vault/feuds/'), 'feud').sort(), ids('feuds').sort());
  for (const p of [...EVENTS, ...FEUDS]) { const d = dates(main(p)); assert.deepEqual(d, [...d].sort(), p); }
  for (const id of ids('feuds')) {
    const [, a, b] = text('feuds', id).match(/^sides: \[([\w-]+), ([\w-]+)\]/m), h = main(`/vault/feuds/${id}/`);
    for (const w of [a, b]) assert.ok(h.includes(`href="/wrestlers/${w}/"`), `${id}: ${w}`);
  }
});

test('no picture or link in the Vault is broken', () => {
  for (const p of ALL) {
    const h = main(p);
    for (const [, s] of h.matchAll(/<img[^>]*src="(\/[^"?]+)/g)) assert.ok(existsSync(`dist${decodeURI(s)}`), `${p}: ${s}`);
    for (const [, l] of h.matchAll(/href="(\/[^"#?]*\/)["#?]/g)) assert.ok(existsSync(`dist${l}index.html`), `${p}: ${l}`);
    assert.doesNotMatch(h, /src="\/promotions\/(nwa|dragon-gate|iwa-ms)\./, p);
  }
});
