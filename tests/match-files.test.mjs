// Every match file, checked as a whole. Page tests need `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const DIR = 'src/content/matches/', files = readdirSync(DIR).filter((f) => f.endsWith('.md'));
const all = files.map((f) => { const t = readFileSync(DIR + f, 'utf8'), get = (k) => t.match(new RegExp(`^${k}: (.*)$`, 'm'))?.[1] ?? '';
  const list = (k) => [...get(k).matchAll(/"((?:[^"\\]|\\.)*)"|([\w-]+)/g)].map((m) => m[1] ?? m[2]);
  return { f, id: f.slice(0, -3), title: get('title').replace(/^"|"$/g, ''), date: get('date'), promo: get('promotion'), wrestlers: list('wrestlers'), also: list('also'), rating: get('meltzer_rating') }; });
const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');

test('New Japan has the most matches from the 90s on, and TNA has plenty', () => {
  const n = (p) => all.filter((m) => m.promo === p && m.date >= '1990').length;
  assert.ok(n('njpw') >= 350, `njpw ${n('njpw')}`); assert.ok(n('tna') >= 150, `tna ${n('tna')}`);
  for (const p of new Set(all.map((m) => m.promo))) assert.ok(p === 'njpw' || n(p) < n('njpw'), p);
});
test('no match is on file twice, and every one names its people', () => {
  const seen = new Map();
  for (const m of all) {
    const sides = m.title.toLowerCase().replace(/[^a-z .]/g, '').split(/ vs?\.? /).map((s) => s.trim().split(' ').pop()).sort().join(' ');
    const key = `${m.date} ${sides}`; assert.ok(!seen.has(key), `${m.f} and ${seen.get(key)}`); seen.set(key, m.f);
    assert.ok(m.wrestlers.length + m.also.length >= 1, `${m.f} names nobody`); assert.doesNotMatch(m.title, /<|\(c|\[\[|\{\{|  /, m.f);
    assert.ok(m.date <= new Date().toISOString().slice(0, 10), `${m.f} hasn't happened`); assert.ok(m.f.startsWith(m.date), m.f);
    for (const w of m.wrestlers) assert.ok(existsSync(`src/content/wrestlers/${w}.md`), `${m.f} ${w}`);
  }
});
test('people without a page yet are still named on the match, and can be searched for', () => {
  const m = all.find((x) => x.also.includes('Tomohiro Ishii')); assert.ok(m);
  assert.match(page(`/matches/${m.id}/`).split('id="people"')[1].split('</ul>')[0], /<li><span><i><\/i>Tomohiro Ishii<\/span><\/li>/);
  const row = page('/matches/all/').split('<tr').find((r) => r.includes(`/matches/${m.id}/`)); assert.match(row, /data-search="[^"]*tomohiro ishii/);
});
test('the credits say where match facts and star ratings come from', () => assert.match(page('/credits/'), /id="match-facts"[\s\S]{0,900}List_of_professional_wrestling_matches_rated_5_or_more_stars/));
