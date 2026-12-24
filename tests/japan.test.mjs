// Dragon Gate and All Japan pages. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const PROMOS = { ajpw: ['kento-miyahara', 5], 'dragon-gate': ['yoshiki-kato', 4] };

test('each page has its history, roster with source, champions and title histories', () => {
  const picks = json('src/data/title-picks.json');
  for (const [id, [champ, n]] of Object.entries(PROMOS)) {
    const h = page(`/promotions/${id}/`);
    const roster = h.split('data-roster')[1].split('</ul>')[0];
    assert.ok((roster.match(/<li>/g) ?? []).length >= 20, `${id}: roster`);
    assert.ok(roster.includes(`/wrestlers/${champ}/`), `${id}: champion linked in the roster`);
    assert.match(h, /official roster<\/a>/);
    const titles = picks.filter((t) => t.promotion === id);
    assert.equal(titles.length, n, id);
    for (const t of titles) assert.ok(h.includes(`href="/titles/${t.id}/"`), t.id);
    assert.ok(page('/promotions/').includes(`href="/promotions/${id}/"`));
  }
});

test('real belts are shown and credited where we have one', () => {
  const belts = json('src/data/title-belts.json');
  const ours = Object.keys(belts).filter((k) => /^(ajpw|dg)-/.test(k));
  assert.equal(ours.length, 8);
  for (const k of ours) { assert.ok(existsSync(`dist/titles/${k}.webp`), k); assert.ok(page('/credits/').includes(belts[k].source.replaceAll("'", '&#39;')), k); }
});

test('the GAORA TV change uses the date on All Japan’s own site', () => {
  const last = json('src/data/title-history.json')['ajpw-gaora'].reigns.at(-1);
  assert.deepEqual([last.champion, last.date], ['Oddyssey', '2026-11-03']);
});

test('preview copies point people to the real site to sign in', () => {
  const js = readFileSync('public/js/account.js', 'utf8');
  const re = new RegExp(js.match(/if \(\/(.+?)\/\.test\(location\.hostname\)/)[1]);
  assert.ok(re.test('feat-forum.workrate-report.pages.dev'));
  assert.ok(!re.test('workrate-report.pages.dev'));
});
