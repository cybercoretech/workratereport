// Title histories: data, links, belts and the no-spoiler rule. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';

const page = (path) => (existsSync(`dist${path}index.html`) ? readFileSync(`dist${path}index.html`, 'utf8') : '');
const main = (path) => { const h = page(path); return h.slice(h.indexOf('<main'), h.indexOf('</main>')); };
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const picks = json('src/data/title-picks.json');
const history = json('src/data/title-history.json');
const champs = json('src/data/champions.json');
const nameOf = (id) => readFileSync(`src/content/wrestlers/${id}.md`, 'utf8').match(/^name: "(.*)"$/m)[1].replace(/\\"/g, '"');
const words = (s) => s.normalize('NFD').replace(/[^\p{L}\p{N} ]/gu, '').toLowerCase().split(' ').filter((w) => w.length > 2);
const same = (a, b) => words(a).some((w) => words(b).includes(w));

test('every title has a page with one h1 and its full list of reigns', () => {
  assert.ok(picks.length > 60);
  for (const t of picks) {
    const h = main(`/titles/${t.id}/`);
    assert.equal((h.match(/<h1/g) ?? []).length, 1, t.id);
    assert.equal((h.match(/<tr data-reign/g) ?? []).length, history[t.id].reigns.length, `${t.id}: rows`);
  }
});

test('the hub links to every title, with current and retired titles apart', () => {
  const h = main('/titles/');
  for (const t of picks) assert.ok(h.includes(`href="/titles/${t.id}/"`), t.id);
  assert.ok(h.indexOf('id="active"') > 0 && h.indexOf('id="retired"') > h.indexOf('id="active"'));
  const retired = h.slice(h.indexOf('id="retired"'));
  for (const id of ['wcw-world', 'ecw-world', 'awa-world', 'divas']) assert.ok(retired.includes(`/titles/${id}/`), id);
  assert.ok(!retired.includes('/titles/wwe-championship/'));
});

test('reigns are in date order, dated in the past, with clean names', () => {
  const today = new Date().toISOString().slice(0, 10);
  for (const [id, { reigns }] of Object.entries(history)) {
    let last = '';
    for (const r of reigns) {
      assert.match(r.date, /^\d{4}(-\d\d(-\d\d)?)?$/, id);
      assert.ok(r.date <= today, `${id} ${r.date}`);
      // A change can be taped up to a month before one that aired first.
      const n = Math.min(last.length, r.date.length), taped = n === 10 && Date.parse(last) - Date.parse(r.date) < 31 * 864e5;
      assert.ok(taped || last.slice(0, n) <= r.date.slice(0, n), `${id}: ${last} then ${r.date}`);
      last = r.date;
      assert.doesNotMatch(r.champion, /\(\d+\)|\[|\bTB[AD]\b|\n/, id);
    }
  }
});

test('the latest champion agrees with the champions list', () => {
  for (const t of picks.filter((x) => x.current)) {
    const c = champs.titles.find((x) => x.promotion === t.promotion && x.title === t.current);
    assert.ok(c, `${t.id}: ${t.current}`);
    const last = history[t.id].reigns.at(-1).champion;
    const now = [...c.holders.map(nameOf), ...(c.also ?? []), c.team ?? ''];
    assert.ok(now.some((n) => same(n, last)), `${t.id}: ${last} / ${now}`);
  }
});

test('no spoilers: a change after our last check is only shown once we confirmed it', () => {
  for (const t of picks) {
    const last = history[t.id].reigns.at(-1);
    if (last.champion === 'Vacant') continue;
    if (last.date > champs.checked) assert.fail(`${t.id}: ${last.date} is newer than champions.json (${champs.checked})`);
  }
});

test('champions link to their profile only on an exact name', () => {
  const h = main('/titles/wwe-championship/');
  for (const id of ['bob-backlund', 'hulk-hogan', 'randy-savage', 'steve-austin', 'cm-punk']) assert.ok(h.includes(`href="/wrestlers/${id}/"`), id);
  assert.ok(main('/titles/wwf-tag/').includes('Benoit'));
  for (const t of picks) assert.doesNotMatch(main(`/titles/${t.id}/`), /<a[^>]*>[^<]*(Benoit|Snuka)/, t.id);
});

test('a retired title has ended: nobody is still champion and no later claims are listed', () => {
  for (const t of picks.filter((x) => x.retired)) {
    assert.doesNotMatch(main(`/titles/${t.id}/`), /so far|is-now|>Champion<\/b>/, t.id);
    const list = history[t.id].reigns, numbered = list.some((r) => r.no);
    // Lists that number no reigns are judged from their last champion.
    const end = numbered ? list.findLastIndex((r) => r.no) : list.findLastIndex((r) => r.champion !== 'Vacant');
    assert.ok(list.slice(end + 1).filter((r) => r.champion === 'Vacant').length <= 1 && (!numbered || list.at(-1).champion === 'Vacant'), t.id);
  }
});

test('records are worked out correctly', () => {
  const h = main('/titles/wwe-championship/').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(h, /Longest reign Bruno Sammartino 2,803 days/);
  assert.match(h, /Most reigns John Cena 14/);
  assert.match(h, /First champion Buddy Rogers/);
  assert.match(h, /154 reigns 56 champions/);
});

test('titles are linked from the menu, drawer, footer, promotions, champions and profiles', () => {
  const home = page('/');
  const menu = home.indexOf('id="menu-current"');
  assert.ok(home.slice(menu, home.indexOf('<!--/menu-->', menu)).includes('href="/titles/"'), 'menu');
  assert.ok(home.slice(home.indexOf('id="siteDrawer"'), home.indexOf('</aside>')).includes('href="/titles/"'), 'drawer');
  assert.ok(home.slice(home.indexOf('<footer class="site-footer"')).includes('href="/titles/"'), 'footer');
  for (const p of new Set(picks.map((t) => t.promotion))) for (const t of picks.filter((x) => x.promotion === p)) assert.ok(main(`/promotions/${p}/`).includes(`href="/titles/${t.id}/"`), `${p}: ${t.id}`);
  const punk = main('/wrestlers/cm-punk/');
  assert.ok(punk.includes('href="/titles/wwe-championship/"') && punk.includes('href="/titles/roh-world/"'));
  // Reigns the promotion does not count stay out of the totals.
  assert.match(main('/wrestlers/bob-backlund/').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '), /WWE Championship 2 reigns/);
});

test('every title shows its real belt, credited on its page and on the credits page', () => {
  const belts = json('src/data/title-belts.json');
  const credits = main('/credits/');
  assert.deepEqual(picks.map((t) => t.id).filter((id) => !belts[id]), ['mlw-junior', 'ajpw-tag', 'uwfa-world', 'uwfa-tag', 'uwfa-womens', 'uwfa-southern', 'uwfa-north-american', 'uwfa-israeli', 'uwfa-intercontinental', 'uwfa-americas', 'uwfa-mgm', 'uwfa-junior', 'uwfa-minis', 'iwams-heavy', 'iwams-womens', 'iwams-junior', 'iwams-hardcore', 'iwams-tv', 'iwams-deathmatch']);
  // The owner picked this picture of the Southern Crown belt.
  assert.match(belts['mlw-southern-crown'].source, /thesmackdownhotel\.com/);
  for (const [id, b] of Object.entries(belts)) {
    const h = main(`/titles/${id}/`), fig = h.slice(h.indexOf('<figure class="belt-big"'), h.indexOf('</figure>'));
    assert.ok(fig.includes(`src="/titles/${id}.webp"`) && existsSync(`dist/titles/${id}.webp`), `${id}: belt`);
    assert.ok(statSync(`public/titles/${id}.webp`).size < 130 * 1024, `${id}: too heavy`);
    assert.ok(b.owner && fig.includes(`Belt design © ${b.owner}`), `${id}: owner`);
    assert.match(b.source, /^https:\/\/((en|commons)\.wiki[mp]edia\.org\/wiki\/File:|prowrestling\.fandom\.com\/wiki\/File:|www\.accelerator3359\.com\/|mlw\.com\/wp-content\/uploads\/|www\.thesmackdownhotel\.com\/title-history\/mlw-southern-crown-championship$)/, id);
    const src = b.source.replaceAll('&', '&#38;');
    for (const p of [fig, credits]) assert.ok(p.includes(b.source) || p.includes(src), `${id}: source`);
    // Only a real free license may be shown as one.
    if (b.license) assert.match(b.license, /^(cc0|public domain|cc by(-sa)? \d)/i, id);
    assert.equal(/background changed/.test(fig), !!b.license, id);
  }
  assert.match(credits, /id="belts"[\s\S]*fair use[\s\S]*take it down/);
  assert.match(main('/titles/ajpw-tag/'), /belt-none/);
});

test('belt pictures stay off share images', () => {
  assert.doesNotMatch(page('/').match(/property="og:image"[^>]*/)[0], /titles/);
  for (const t of picks) assert.doesNotMatch(page(`/titles/${t.id}/`).match(/property="og:image"[^>]*/)[0], /titles/, t.id);
});

test('every belt file belongs to a title', () => {
  const ids = new Set(picks.map((t) => `${t.id}.webp`));
  for (const f of readdirSync('public/titles').filter((x) => x.endsWith('.webp'))) assert.ok(ids.has(f), f);
});

test('Wikipedia is credited as the source of the dates', () => {
  for (const t of picks) assert.match(main(`/titles/${t.id}/`), /href="https:\/\/en\.wikipedia\.org\/wiki\//, t.id);
  assert.match(main('/credits/'), /href="\/titles\/"/);
});

test('photos of champions are free to use, big enough and credited twice', () => {
  const photos = json('src/data/title-photos.json');
  assert.ok(Object.keys(photos).length > 25);
  for (const [id, p] of Object.entries(photos)) {
    assert.match(p.license, /^(cc0|public domain|pd\b|cc by(-sa)? \d)/i, id);
    assert.ok(p.credit && p.alt, id);
    assert.ok(p.width >= 300, `${id}: ${p.width}px`);
    assert.ok(main(`/titles/${id}/`).includes(p.source), `${id}: credited on its page`);
    assert.ok(main('/credits/').includes(p.source), `${id}: on the credits page`);
  }
  for (const f of readdirSync('public/titles/photos')) assert.ok(photos[f.replace('.jpg', '')], `${f}: unused`);
});
