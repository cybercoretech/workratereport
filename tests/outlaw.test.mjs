// Outlaw Territory Wrestling: the league's page, a page for each title, and the leather and
// color buttons. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { existsSync, readFileSync } from 'node:fs';

const { titles, colors, leathers, shows } = JSON.parse(readFileSync('src/data/otw.json', 'utf8'));
const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const words = (html) => html.replace(/<script.*?<\/script>|<[^>]+>/gs, ' ').replace(/\s+/g, ' ');

test('every belt has a picture in every leather and color, in both sizes', () => {
  assert.equal(titles.length, 8); assert.equal(leathers.length * colors.length, 12);
  for (const t of titles) for (const [l] of leathers) for (const [c] of colors) for (const s of ['', '-small']) {
    const f = `public/outlaw/belts/${t.slug}-${l}-${c}${s}.webp`; assert.ok(existsSync(f), f);
  }
});
test('the league page shows all eight titles and says it is made up and when it starts', () => {
  const html = page('/outlaw/'), text = words(html);
  for (const t of titles) assert.ok(html.includes(`href="/outlaw/${t.slug}/"`), t.slug);
  assert.match(text, /Every territory needs an outlaw/); assert.match(text, /made up/); assert.match(text, /The first bell is Monday, January 18, 2027/); assert.match(text, /1985/);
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
test('the league keeps its own name: no WRW titles, and “Outlaw” never stands alone, except on the money', () => {
  for (const p of ['/outlaw/', ...titles.map((t) => `/outlaw/${t.slug}/`)]) {
    const main = words(page(p).match(/<div class="b-page">.*<\/main>/s)[0]);
    assert.doesNotMatch(main, /WRW [\w’ ]*(?:Title|Champion)/, p); assert.doesNotMatch(main, /\bOutlaw (?!Territory|Bucks)/, p);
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

/* the roster */
const roster = JSON.parse(readFileSync('src/data/otw-roster.json', 'utf8')), cast = roster.flatMap((g) => g.people);
test('the whole Season One cast is on the roster page, each with a poster and a reason', () => {
  const html = page('/outlaw/roster/'), text = words(html);
  assert.equal(cast.length, 43); assert.equal(new Set(cast.map((p) => p.slug)).size, 43); assert.equal(new Set(cast.map((p) => p.why)).size, 43);
  for (const g of roster) assert.match(html, new RegExp(`id="${g.id}"`));
  for (const p of cast) {
    assert.ok(html.includes(`href="/outlaw/roster/${p.slug}/"`), p.slug); assert.ok(text.includes(p.why), p.slug);
    assert.ok(existsSync(`public/outlaw/roster/${p.slug}.webp`), p.slug); assert.ok(existsSync(`public/outlaw/roster/${p.slug}-share.jpg`), p.slug);
  }
  assert.match(text, /made up/); assert.match(text, /Nobody here is based on a real person/);
});
test('each of them has a wanted poster page with its own share picture', () => {
  for (const p of cast) {
    const html = page(`/outlaw/roster/${p.slug}/`), text = words(html);
    assert.ok(html.match(/<h1[^>]*>(.*?)<\/h1>/)[1] === p.name, p.slug); assert.ok(text.includes(p.why) && text.includes(p.line), p.slug); assert.match(text, /made up/);
    assert.match(html, new RegExp(`property="og:image" content="[^"]*/outlaw/roster/${p.slug}-share.jpg"`));
  }
});
test('every stable has one manager, first on the list', () => {
  for (const g of roster.filter((g) => g.stable)) { assert.equal(g.people[0].role, 'Manager', g.id); assert.equal(g.people.filter((p) => p.role === 'Manager').length, 1, g.id); }
});
test('the roster keeps the league’s name whole, and the menus lead to it', () => {
  for (const u of ['/outlaw/roster/', ...cast.map((p) => `/outlaw/roster/${p.slug}/`)]) assert.doesNotMatch(words(page(u).match(/<div class="b-page">.*<\/main>/s)[0]), /\bOutlaw (?!Territory)|WRW [\w’ ]*Title/, u);
  assert.match(page('/'), /href="\/outlaw\/roster\/"/); assert.match(page('/outlaw/'), /href="\/outlaw\/roster\/"/);
});
test('league wrestlers stay out of the real wrestler list and the member avatars', () => {
  const all = page('/wrestlers/all/'); for (const p of cast) { assert.ok(!all.includes(`>${p.name}<`), p.slug); assert.ok(!existsSync(`public/avatars/${p.slug}.webp`), p.slug); }
});
test('the forum has a Fantasy League room with its own icon, at the same address as before', () => {
  const r = JSON.parse(readFileSync('functions/_lib/rooms.json', 'utf8')).find((r) => r.id === 'booking');
  assert.equal(r.name, 'Fantasy League'); assert.equal(r.icon, 'otw'); assert.ok(existsSync('public/avatars/otw.webp'));
  const room = page('/forum/r/booking/'), text = words(room);
  assert.match(text, /Outlaw Territory Wrestling\. Every territory needs an outlaw\./); assert.doesNotMatch(text, /outlaw\.\./); assert.match(room, /href="\/outlaw\/roster\/"/); assert.match(text, /hasn’t opened yet/);
  assert.doesNotMatch(page('/forum/'), /fantasy booking/i);
});

/* Season One: the Workers, the crew and the three shows */
const group = (id) => roster.find((g) => g.id === id)?.people.map((p) => p.name);
test('the Primordials are The Workers now, and their old addresses still lead somewhere', () => {
  assert.deepEqual(group('workers'), ['Mortimer Pike', '“The Foreman” Stone Hayes', 'Ragin’ Red Stevens', 'Blackout']);
  assert.doesNotMatch(readFileSync('src/data/otw-roster.json', 'utf8'), /primordial|cronus|hyperion|erebus/i);
  const lines = readFileSync('public/_redirects', 'utf8').split('\n');
  for (const [old, now] of [['cronus', 'stone-hayes'], ['hyperion', 'ragin-red-stevens'], ['erebus', 'blackout']]) {
    assert.ok(lines.includes(`/outlaw/roster/${old}/ /outlaw/roster/${now}/ 301`), old); assert.ok(existsSync(`dist/outlaw/roster/${now}/index.html`), now);
    assert.ok(!existsSync(`public/outlaw/roster/${old}.webp`), `${old}: old picture still there`);
  }
});
test('the shows have a full crew: two at the table, the interviews, the ring and the count', () => {
  const crew = roster.find((g) => g.id === 'announcers').people, has = (role) => crew.some((p) => p.role.includes(role));
  assert.equal(crew.length, 8); for (const role of ['Play-by-play', 'Color commentary', 'Interviews', 'Ring announcer', 'Referee', 'Agent']) assert.ok(has(role), role);
});
test('three shows a week, each with its night and the people who call it', () => {
  assert.deepEqual(shows.map((s) => s.name), ['Monday Night Mayhem', 'Friday Frenzy', 'Saturday Morning Madness']);
  const html = page('/outlaw/'), text = words(html);
  for (const s of shows) {
    assert.ok(text.includes(s.name) && text.includes(s.note) && text.includes(s.when), s.id);
    assert.ok(s.crew.length >= 2, s.id); for (const slug of s.crew) assert.ok(cast.some((p) => p.slug === slug) && html.includes(`href="/outlaw/roster/${slug}/"`), slug);
  }
});
test('every Outlaw Territory page ends with the same line: it’s all made up', () => {
  for (const p of ['', 'bank/', 'contracts/', 'roster/', 'roster/ace-sterling/', 'tournament/', 'wall/', 'territory-crown/']) assert.match(words(page(`/outlaw/${p}`)), /Outlaw Territory, its money and everyone in it are made up\. We hope you enjoy our fantasy promotion and its stars\./, p);
});
