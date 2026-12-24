// Current champions and "where they are now". Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const page = (path) => readFileSync(`dist${path}index.html`, 'utf8');
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const main = (path) => page(path).split('<main')[1].split('</main>')[0];
const esc = (s) => s.replaceAll('&', '&amp;').replaceAll("'", '&#39;');
const has = (html, s) => html.includes(s) || html.includes(esc(s));

test('every champion shows the title and the promotion logo on their profile and card', () => {
  const { titles } = json('src/data/champions.json');
  const facts = json('src/data/promotion-facts.json');
  const roster = page('/wrestlers/modern/');
  for (const { title, promotion, holders } of titles) {
    for (const slug of holders) {
      const hero = main(`/wrestlers/${slug}/`);
      const card = roster.slice(roster.indexOf(`featured" href="/wrestlers/${slug}/"`) + 1 || roster.indexOf(`reveal" href="/wrestlers/${slug}/"`)).split('</a>')[0];
      for (const [where, html] of [['profile', hero], ['card', card]]) {
        const plates = html.split('class="champ-plate').slice(1);
        assert.ok(plates.some((p) => has(p.slice(0, 900), title)), `${slug} ${where}: ${title}`);
      }
      const logo = facts[promotion]?.logo?.src;
      if (logo) assert.ok(hero.split('class="champ-plate').slice(1).some((p) => p.slice(0, 600).includes(logo)), `${slug}: ${promotion} logo`);
    }
    assert.ok(has(main(`/promotions/${promotion}/`), title), `${promotion} page: ${title}`);
  }
});

test('nobody is shown as a champion without being listed', () => {
  assert.ok(!main('/wrestlers/alberto-del-rio/').includes('champ-plate'));
});

test('every living modern wrestler says where they are now', () => {
  const now = json('src/data/now.json').people;
  const facts = json('src/data/wrestler-facts.json');
  for (const f of readdirSync('src/content/wrestlers')) {
    const slug = f.slice(0, -3);
    if (facts[slug]?.died || !/^eras:.*modern/m.test(readFileSync(`src/content/wrestlers/${f}`, 'utf8'))) continue;
    assert.ok(now[slug]?.text, slug);
    assert.ok(has(main(`/wrestlers/${slug}/`), now[slug].text), `${slug}: shown`);
    if (now[slug].at) assert.ok(existsSync(`src/content/promotions/${now[slug].at}.md`), `${slug}: ${now[slug].at}`);
  }
});

test('old employers are labelled as the past, not the present', () => {
  const html = main('/wrestlers/alberto-del-rio/');
  assert.doesNotMatch(html, /Modern · WWE/);
  assert.match(html, /Career/);
});

test('nobody is listed as both now and before on a promotion page', () => {
  for (const id of ['wwe', 'aew', 'tna', 'njpw', 'mlw', 'roh', 'aaa']) {
    const cards = [...main(`/promotions/${id}/`).matchAll(/class="card wcard[^"]*" href="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(cards.filter((c, i) => cards.indexOf(c) !== i), [], id);
  }
});

test('/current/ names every champion of the current promotions', () => {
  const html = main('/current/');
  const current = ['wwe', 'nxt', 'evolve', 'aaa', 'aew', 'mlw', 'hog', 'nwa'];
  for (const t of json('src/data/champions.json').titles.filter((x) => current.includes(x.promotion))) assert.ok(has(html, t.title), t.title);
});

test('Masha Slamovich, not Shotzi, is the MLW women\'s champion', () => {
  const held = json('src/data/champions.json').titles.find((t) => t.title === "MLW Women's World Champion");
  assert.deepEqual(held.holders, ['masha-slamovich']);
  assert.ok(!main('/wrestlers/shotzi/').includes('champ-plate'));
});

test('every AAA champion has a profile with a bio, a current employer and a title plate', () => {
  const aaa = json('src/data/champions.json').titles.filter((t) => t.promotion === 'aaa');
  const people = json('src/data/now.json').people;
  assert.equal(new Set(aaa.flatMap((t) => t.holders)).size, 11);
  for (const t of aaa) {
    assert.deepEqual(t.also ?? [], [], t.title);
    for (const slug of t.holders) {
      assert.ok(people[slug]?.text, `${slug} has no current employer`);
      const page = main(`/wrestlers/${slug}/`);
      assert.ok(page.includes('champ-plate'), slug);
      assert.ok(has(page, t.title), `${slug}: ${t.title}`);
    }
  }
});
