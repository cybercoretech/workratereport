// CZW, GCW, RevPro, PWG and Mid-South/UWF pages. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const picks = json('src/data/title-picks.json');
const TITLES = { czw: 3, gcw: 3, revpro: 4, pwg: 2, 'mid-south': 5 };

test('each page has a real history and every title', () => {
  for (const [id, n] of Object.entries(TITLES)) {
    const h = page(`/promotions/${id}/`);
    assert.ok((h.split('class="prose"')[1].split('</div>')[0].match(/<p>/g) ?? []).length >= 3, `${id}: history`);
    const mine = picks.filter((t) => t.promotion === id);
    assert.equal(mine.length, n, id);
    for (const t of mine) assert.ok(h.includes(`href="/titles/${t.id}/"`), t.id);
  }
});

test('rosters say where the names come from', () => {
  for (const [id, words] of [['revpro', /official roster<\/a>/], ['czw', /recent cards/], ['gcw', /December 19, 2026 card/]]) {
    const h = page(`/promotions/${id}/`);
    assert.ok((h.split('data-roster')[1].split('</ul>')[0].match(/<li>/g) ?? []).length >= 20, `${id}: roster`);
    assert.match(h, words, id);
  }
  assert.doesNotMatch(page('/promotions/gcw/'), /official roster<\/a>/);
});

test('tournament winners are listed by year with a source, and link to profiles', () => {
  for (const [id, name, years] of [['pwg', 'Battle of Los Angeles', 17], ['czw', 'Tournament of Death', 28], ['czw', 'Best of the Best', 20], ['gcw', 'Tournament of Survival', 11], ['revpro', 'British J-Cup', 9]]) {
    const box = page(`/promotions/${id}/`).split(`data-tournament="${name}"`)[1]?.split('</section>')[0];
    assert.ok(box, `${id}: ${name}`);
    assert.equal((box.match(/<tr>/g) ?? []).length, years, name);
    assert.match(box, /rel="noopener"[^>]*>[^<]+<\/a>/);
  }
  assert.match(page('/promotions/pwg/'), /2009[\s\S]{0,80}\/wrestlers\/kenny-omega\//);
});

test('PWG is shown as on hiatus, not active', () => {
  const h = text(page('/promotions/pwg/'));
  assert.match(h, /Status On hiatus since 2023/);
  assert.doesNotMatch(h, /2003–present/);
});

test('the CZW tag titles are vacant and nobody is shown as champion', () => {
  const last = json('src/data/title-history.json')['czw-tag'].reigns.slice(-2);
  assert.deepEqual(last.map((r) => [r.champion, r.date]), [['Post Game (Mike Walker and Vinny Tallota)', '2026-02-28'], ['Vacant', '2026-06-27']]);
  assert.doesNotMatch(text(page('/titles/czw-tag/')).slice(0, 4000), /Held by/);
});
