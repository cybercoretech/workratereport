// PPV and PLE: every big show with its full card, and the In Your House spotlight. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const main = (p) => page(p).split('<main')[1].split('</main>')[0];
const { series, shows } = JSON.parse(readFileSync('src/data/ppv.json', 'utf8'));
const of = (id) => shows.filter((s) => s.series === id), url = (s) => `/ppv/${s.series}/${s.id}/`;
const esc = (s) => s.replaceAll('&', '&#38;').replaceAll('"', '&#34;').replaceAll("'", '&#39;');
const has = (h, s) => h.includes(s) || h.includes(esc(s)) || h.includes(s.replaceAll('&', '&amp;'));

test('the data is whole: real dates, one address each, and every match has a result', () => {
  assert.equal(new Set(shows.map((s) => s.id)).size, shows.length);
  const today = new Date().toISOString().slice(0, 10);
  for (const s of shows) {
    assert.match(s.date, /^\d{4}-\d\d-\d\d$/, s.id); assert.ok(s.date <= today, s.id); assert.ok(s.venue && s.city, `${s.id}: place`);
    assert.ok(series.some((x) => x.id === s.series), s.id); assert.ok(!s.dates || s.dates.length === s.nights.length, `${s.id}: nights`);
    const year = s.name.match(/\b(?:19|20)\d\d\b/)?.[0]; if (year && s.id !== 'wrestlemania-2000') assert.equal(year, s.date.slice(0, 4), s.id);
    for (const [who] of s.nights.flat()) { assert.ok(who, s.id); assert.doesNotMatch(who, /[[\]{}<>|]|''/, s.id); }
  }
  for (const x of series) assert.ok(of(x.id).length > 3, x.id);
});

test('all 27 In Your House shows are there, in order, from May 1995 to February 1999', () => {
  const list = of('in-your-house');
  assert.deepEqual(list.map((s) => s.no), Array.from({ length: 27 }, (_, i) => i + 1));
  assert.equal(list[0].date, '1995-05-14'); assert.equal(list[26].date, '1999-02-14');
  assert.deepEqual(list[7].dates, ['1996-05-26', '1996-05-28'], 'Beware of Dog ran twice after the power went out');
});

test('the front puts In Your House up top: one lit window per show, then every series once', () => {
  const h = main('/ppv/'), house = h.split('data-house')[1].split('<!--/house-->')[0];
  assert.deepEqual([...house.matchAll(/<a[^>]*href="([^"]+)"/g)].map((m) => m[1]).filter((u) => u !== '/ppv/in-your-house/'), of('in-your-house').map(url));
  assert.ok(h.indexOf('data-house') < h.indexOf('data-series'));
  assert.deepEqual([...h.matchAll(/<tr[^>]*data-series="([^"]+)"/g)].map((m) => m[1]).sort(), series.map((s) => s.id).sort());
});

test('a series lists its shows, and each show has its whole card', () => {
  for (const x of series) assert.deepEqual([...main(`/ppv/${x.id}/`).matchAll(/<tr[^>]*data-show="([^"]+)"/g)].map((m) => m[1]).sort(), of(x.id).map((s) => s.id).sort(), x.id);
  for (const s of shows) {
    const h = main(url(s));
    assert.equal((h.match(/<h1/g) ?? []).length, 1, s.id); assert.equal((h.match(/<tr data-bout/g) ?? []).length, s.nights.flat().length, s.id);
    assert.ok(h.includes(`datetime="${s.date}"`) && has(h, s.venue), s.id);
  }
});

test('a match we have a page for links to it, and that page links back to the show', () => {
  const show = '/ppv/in-your-house/badd-blood-in-your-house/', links = [...main(show).matchAll(/href="(\/matches\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(links.length > 0);
  for (const l of links) { assert.ok(existsSync(`dist${l}index.html`), l); assert.ok(main(l).includes(`href="${show}"`), l); }
  let n = 0;
  for (const s of shows) for (const [, l] of main(url(s)).matchAll(/data-bout[\s\S]*?<\/tr>/g).map((m) => [0, m[0].match(/href="\/matches\/(\d{4}-\d\d-\d\d)/)?.[1]])) if (l) { n++; assert.ok([s.date, ...(s.dates ?? [])].includes(l), `${s.id}: ${l}`); }
  assert.ok(n > 250, `${n} linked`);
});

test('the section is in the Matches menu, the drawer and the jump list, and the credits say where the cards come from', () => {
  const home = page('/');
  assert.ok(home.split('id="menu-matches"')[1].split('<!--/menu-->')[0].includes('href="/ppv/"'));
  const drawer = home.split('id="siteDrawer"')[1].split('</aside>')[0];
  for (const u of ['/ppv/', '/ppv/in-your-house/', '/ppv/wrestlemania/']) assert.ok(drawer.includes(`href="${u}"`), u);
  const jump = JSON.parse(readFileSync('dist/data/jump.json', 'utf8')); for (const s of shows) assert.ok(jump.some((j) => j.u === url(s)), s.id);
  assert.match(page('/credits/').split('id="match-facts"')[1].split('</section>')[0], /href="\/ppv\/"/);
});

const notes = existsSync('src/data/ppv-notes.json') ? JSON.parse(readFileSync('src/data/ppv-notes.json', 'utf8')) : {};
const show = (id) => shows.find((s) => s.id === id);

test('the shows we were missing are in: Starrcade 85, King of the Ring 2006 and Wrestlepalooza 2000', () => {
  for (const [id, date, n] of [['starrcade-85-the-gathering', '1985-11-28', 12], ['king-of-the-ring-2006', '2006-04-14', 7], ['wrestlepalooza-2000', '2000-04-16', 8]]) {
    assert.ok(show(id), id); assert.equal(show(id).date, date); assert.equal(show(id).nights.flat().length, n, id);
  }
  assert.match(show('king-of-the-ring-2006').nights.at(-1)[0][0], /^Booker T defeated Bobby Lashley/);
});

test('the Great American Bash tours list every night with its own city', () => {
  const y86 = show('the-great-american-bash-1986'), y87 = show('the-great-american-bash-1987');
  assert.equal(y86.nights.length, 14); assert.equal(y86.dates[0], '1986-07-01'); assert.equal(y86.dates.at(-1), '1986-08-02');
  assert.equal(y87.nights.length, 4); assert.equal(y87.dates.at(-1), '1987-07-31');
  for (const s of shows.filter((x) => x.places)) {
    assert.equal(s.places.length, s.nights.length, s.id); assert.deepEqual(s.dates, [...s.dates].sort(), s.id);
    const h = main(url(s)); for (const p of s.places) assert.ok(has(h, p), `${s.id}: ${p}`);
  }
  assert.ok(main('/ppv/great-american-bash/').includes('14 nights'), 'a long tour is one short row, not 14 lines');
});

test('all 27 In Your House shows tell the story: before, the matches, and after', () => {
  for (const s of of('in-your-house')) {
    const x = notes[s.id], h = main(url(s)), flat = s.nights.flat();
    assert.ok(x, `${s.id}: no story`); assert.ok(x.hook && x.buys && x.call, `${s.id}: hook, buys or announcers`);
    for (const p of [...x.before, ...x.after, ...x.know, ...Object.values(x.bouts), x.hook]) assert.ok(has(h, p) || p === x.hook, `${s.id}: ${p.slice(0, 50)}`);
    assert.ok(x.before.length && x.after.length && x.know.length, s.id);
    const aired = flat.map((b, i) => [b, i]).filter(([b]) => !b[3]);
    assert.ok(x.bouts[aired.at(-1)[1]], `${s.id}: the main event needs its story`);
    assert.ok(aired.filter(([, i]) => x.bouts[i]).length >= aired.length / 2, `${s.id}: half the matches need a story`);
  }
});

test('each match story sits under the right match', () => {
  for (const [id, x] of Object.entries(notes)) for (const [i, text] of Object.entries(x.bouts)) {
    const b = show(id).nights.flat()[i]; assert.ok(b, `${id} ${i}`);
    assert.ok(b[0].split(/[^\p{L}\d']+/u).some((w) => w.length > 2 && !['The', 'and', 'defeated', 'ended'].includes(w) && text.includes(w)), `${id} ${i}: ${text.slice(0, 60)}`);
  }
});

test('every In Your House show has at least one match page of its own', () => {
  let n = 0;
  for (const s of of('in-your-house')) { const k = (main(url(s)).match(/href="\/matches\/\d{4}-/g) ?? []).length; assert.ok(k > 0, s.id); n += k; }
  assert.ok(n >= 40, `${n} pages`);
});

test('the credits name the site the tour results came from', () => {
  assert.match(page('/credits/').split('id="match-facts"')[1].split('</section>')[0], /href="https:\/\/thehistoryofwwe\.com\/"/);
});
test('no stray wiki or page code in a show, a match or a wrestler’s facts', () => {
  const stray = /\{\{[a-z]|'''|<\/?(s|ref|small|span|sup|br)\b/;
  for (const d of ['ppv', 'wrestler-facts']) for (const line of readFileSync(`src/data/${d}.json`, 'utf8').split('\n')) assert.doesNotMatch(line, stray, line.slice(0, 90));
  for (const f of readdirSync('src/content/matches')) assert.doesNotMatch(readFileSync(`src/content/matches/${f}`, 'utf8').split('\n---')[0], stray, f);
});
