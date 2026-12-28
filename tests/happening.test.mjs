// What's happening: news, coming up and results. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const page = (p) => readFileSync(`dist${p}index.html`, 'utf8').split('<main')[1].split('</main>')[0];
const data = JSON.parse(readFileSync('src/data/happening.json', 'utf8'));
const plain = (h) => h.replace(/<[^>]+>/g, ' ').replaceAll('&#39;', "'").replaceAll('&#38;', '&').replace(/\s+/g, ' ');
const block = (h, id) => { const at = h.indexOf(`id="${id}"`); assert.ok(at > 0, id); return h.slice(at).split('<!--/block-->')[0]; };
const OFFICIAL = /^https:\/\/(www\.)?(wwe\.com|allelitewrestling\.com|tnawrestling\.com|wrestlekingdom\.njpw\.co\.jp|njpw1972\.com|mlw\.com|houseofglorywrestling\.com|tickettailor\.com\/events\/houseofglorywrestling|wwr-stardom\.com|nationalwrestlingalliance\.com|cmll\.com|luchalibreaaa\.com|rohwrestling\.com|eventbrite\.com\/e\/the-2027-collective-ticket-packages-tickets-2006468189367$)(\/|$)/;

test('every item is dated, sourced and from the promotion itself or two other sources', () => {
  for (const n of data.news) {
    assert.match(n.date, /^\d{4}-\d\d-\d\d$/, n.id);
    assert.ok(n.date <= data.checked, `${n.id}: dated after the last check`);
    assert.ok(n.sources.some((s) => OFFICIAL.test(s.url)) || n.sources.length >= 2, `${n.id}: sources`);
  }
  for (const s of [...data.shows, ...data.results]) assert.match(s.source, OFFICIAL, s.id);
  const ids = [...data.news, ...data.shows, ...data.results].map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('results are only for shows that have happened', () => {
  for (const r of data.results) assert.ok(r.date <= data.checked, r.id);
});

test('the page shows all three parts with sources', () => {
  const h = page('/now/');
  assert.equal((h.match(/<h1/g) ?? []).length, 1);
  for (const n of data.news) { const b = block(h, 'news'); assert.ok(b.includes(n.sources[0].url), n.id); assert.ok(plain(b).includes(n.text), n.id); }
  for (const s of data.shows) assert.ok(block(h, 'soon').includes(`data-until="${s.ends ?? s.date}"`), s.id);
  assert.match(plain(h), /Every item is checked/);
});

test('results stay hidden until the reader opens them', () => {
  const h = page('/now/'), done = block(h, 'done');
  assert.equal((done.match(/<details/g) ?? []).length, data.results.length);
  assert.doesNotMatch(done, /<details[^>]*\sopen/);
});

test('shows are in date order and carry the date that takes them down', () => {
  const dates = data.shows.map((s) => s.date);
  assert.deepEqual(dates, [...dates].sort());
  const next = page('/now/').match(/data-next/g) ?? [];
  assert.equal(next.length, data.shows.filter((s) => s.big).length);
});

test('a show with more than one day stays up through its last day', () => {
  const soon = block(page('/now/'), 'soon'), days = { 'the-collective-2027': '2027-04-10', 'wrestlemania-43': '2027-04-11', 'fantastica-mania-2027': '2027-02-27' };
  for (const [id, last] of Object.entries(days)) {
    const s = data.shows.find((x) => x.id === id);
    assert.equal(s?.ends, last, id);
    assert.ok(soon.includes(`<li data-until="${last}"><time class="n-date" datetime="${s.date}">`), `${id}: list`);
  }
  for (const s of data.shows.filter((x) => x.ends)) assert.ok(s.ends > s.date, s.id);
  assert.ok(page('/now/').includes('data-next data-until="2027-04-11"'), 'next big show');
  assert.equal((soon.match(/FANTASTICA|Fantastica/g) ?? []).length, 1, 'listed once');
});

test('the list comes down the day after the last day, and not before', () => {
  const run = (day) => {
    const el = { dataset: { until: '2027-04-11' }, hidden: false }, RealDate = Date;
    const document = { querySelectorAll: (q) => (q.startsWith('li') ? [el] : []), querySelector: () => null };
    new Function('document', 'Date', readFileSync('public/js/happening.js', 'utf8'))(document, class extends RealDate { constructor() { super(`${day}T12:00:00`); } });
    return el.hidden;
  };
  assert.deepEqual(['2027-04-10', '2027-04-11', '2027-04-12'].map(run), [false, false, true]);
});

// The main page's news: the top story, then the next headlines.
const front = (h) => block(h, 'top-story') + block(h, 'headlines');

test('the main page opens with the top story, then the match of the week, then the headlines', () => {
  const h = page('/'), at = (id) => { const i = h.indexOf(`id="${id}"`); assert.ok(i > 0, id); return i; };
  assert.ok(at('top-story') < at('motw') && at('motw') < at('headlines'));
  const top = block(h, 'top-story'), [first, ...rest] = data.news;
  assert.ok(top.includes(`href="/now/${first.id}/"`), 'the first story is the top story');
  assert.ok(!block(h, 'headlines').includes(`href="/now/${first.id}/"`), 'and is not listed twice');
  for (const n of rest.slice(0, 6)) assert.ok(block(h, 'headlines').includes(`href="/now/${n.id}/"`), n.id);
});

test('the main page has the headlines and dates, without giving results away', () => {
  const h = page('/'), news = plain(front(h));
  assert.ok(block(h, 'soon').includes('data-until'));
  for (const n of data.news.filter((x) => x.teaser)) assert.ok(!news.includes(n.headline) && !news.includes(n.text), `${n.id}: spoiler`);
  assert.ok(h.includes('href="/now/"'));
});

test('links and pictures on the page exist, and it is in the menus', () => {
  const h = page('/now/'), all = readFileSync('dist/index.html', 'utf8');
  for (const [, l] of h.matchAll(/href="(\/[^"#?]*)/g)) assert.ok(existsSync(`dist${l}${l.endsWith('/') ? 'index.html' : ''}`), l);
  for (const [, src] of h.matchAll(/<img[^>]*src="(\/[^"]+)"/g)) assert.ok(existsSync(`dist${src.split("?")[0]}`), src);
  const menu = all.indexOf('id="menu-current"');
  assert.ok(all.slice(menu, all.indexOf('<!--/menu-->', menu)).includes('href="/now/"'), 'menu');
  assert.ok(all.slice(all.indexOf('id="siteDrawer"')).split('</aside>')[0].includes('href="/now/"'), 'drawer');
});

test('every headline opens its own story with sources and links', () => {
  const home = front(page('/')), list = block(page('/now/'), 'news');
  for (const n of data.news) {
    const url = `/now/${n.id}/`, h = page(url), words = n.story.join(' ').split(/\s+/).length;
    assert.ok(words >= 80, `${n.id}: only ${words} words`);
    for (const p of n.story) assert.ok(plain(h).includes(p), `${n.id}: ${p.slice(0, 40)}`);
    for (const s of n.sources) assert.ok(h.includes(s.url), s.url);
    for (const [, l] of h.matchAll(/href="(\/[^"#?]*)/g)) assert.ok(existsSync(`dist${l}${l.endsWith('/') ? 'index.html' : ''}`), l);
    assert.ok(list.includes(`href="${url}"`), `${n.id}: list`);
  }
  for (const n of data.news.slice(0, 3)) assert.ok(home.includes(`href="/now/${n.id}/"`), `${n.id}: main page`);
});
