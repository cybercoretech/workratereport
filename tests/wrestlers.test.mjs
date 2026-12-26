// The wrestler pages in the forum's style. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const main = (p) => page(p).split('<main')[1].split('</main>')[0];
const slugs = readdirSync('src/content/wrestlers').filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3));
const src = (s) => readFileSync(`src/content/wrestlers/${s}.md`, 'utf8');
const factions = readdirSync('src/content/factions').map((f) => `/wrestlers/factions/${f.slice(0, -3)}/`);
const LISTS = ['/wrestlers/', '/wrestlers/all/', '/wrestlers/modern/', '/wrestlers/legends/', '/wrestlers/factions/', ...factions];
const PROFILES = slugs.map((s) => `/wrestlers/${s}/`);
const rows = (p) => [...main(p).matchAll(/<tr[^>]*data-wrestler="([^"]+)"/g)].map((m) => m[1]);

test('every wrestler page sits on the board, with one main heading and both menus', () => {
  for (const p of [...LISTS, ...PROFILES]) {
    const h = main(p);
    assert.match(h, /class="board wrap/, p);
    assert.equal((h.match(/<h1/g) ?? []).length, 1, p);
    assert.match(h.split('class="b-bar"')[1].split('</nav>')[0], /href="\/wrestlers\/" aria-current/, p);
    const sub = h.split('class="b-sub"')[1].split('</nav>')[0];
    for (const l of ['/wrestlers/all/', '/wrestlers/modern/', '/wrestlers/legends/', '/wrestlers/factions/', '/tributes/']) assert.ok(sub.includes(`href="${l}"`), `${p} ${l}`);
    assert.match(page(p), /src="\/js\/forum\.js/, p);
    assert.doesNotMatch(h, /class="card[ "]/, p);
  }
});

test('A to Z lists everybody once, under letters you can jump to', () => {
  const h = main('/wrestlers/all/'), list = rows('/wrestlers/all/');
  assert.deepEqual([...list].sort(), [...slugs].sort());
  const jumps = [...h.split('class="p-jump"')[1].split('</ul>')[0].matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
  assert.ok(jumps.length > 15);
  for (const j of jumps) assert.equal(h.split(`id="${j}"`).length, 2, j);
  const under = (l) => h.split(`id="letter-${l}"`)[1].split('<tbody')[0];
  assert.ok(under('P').includes('href="/wrestlers/cm-punk/"') === false && under('C').includes('href="/wrestlers/cm-punk/"'));
  assert.ok(under('R').includes('href="/wrestlers/randy-savage/"'), 'a nickname in quotes doesn’t count');
});

test('modern and legends hold exactly the right people', () => {
  for (const [p, era] of [['modern', 'modern'], ['legends', 'classic']]) {
    assert.deepEqual(rows(`/wrestlers/${p}/`).sort(), slugs.filter((s) => new RegExp(`^eras:.*${era}`, 'm').test(src(s))).sort(), p);
  }
});

test('a profile keeps the photo, facts, bio, and matches', () => {
  for (const p of PROFILES) {
    const h = main(p);
    for (const id of ['photo', 'about', 'career', 'matches']) assert.ok(h.includes(`id="${id}"`), `${p}: ${id}`);
    assert.match(h.split('id="career"')[1], /class="(prose|placeholder)"/, p);
  }
  assert.match(main('/wrestlers/bray-wyatt/').split('id="photo"')[1], /^>In memory</);
  const punk = main('/wrestlers/cm-punk/');
  assert.ok(punk.split('id="titles"')[1].includes('/titles/wwe-championship/'));
  assert.match(punk.split('id="matches"')[1], /data-match/);
});

test('no picture or link on the wrestler pages is broken', () => {
  for (const p of [...LISTS, ...PROFILES]) {
    const h = main(p);
    for (const [, s] of h.matchAll(/<img[^>]*src="(\/[^"?]+)/g)) assert.ok(existsSync(`dist${decodeURI(s)}`), `${p}: ${s}`);
    for (const [, l] of h.matchAll(/href="(\/[^"#?]*\/)["#?]/g)) assert.ok(existsSync(`dist${l}index.html`), `${p}: ${l}`);
    assert.doesNotMatch(h, /src="\/promotions\/(nwa|dragon-gate)/, p);
  }
});
