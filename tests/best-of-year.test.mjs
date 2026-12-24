// The best of each year, and who says so. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const files = readdirSync('src/content/matches').filter((f) => f.startsWith('2026-'));
assert.ok(files.length >= 20, 'the 2026 list');
const src = (f) => readFileSync(`src/content/matches/${f}`, 'utf8');

test('Top rated groups matches by year, newest first, with a jump link to each year', () => {
  const h = page('/matches/top-rated/');
  const years = [...h.matchAll(/<section[^>]*id="y(\d{4})"/g)].map((m) => Number(m[1]));
  assert.ok(years.length > 1 && years[0] === 2026, String(years));
  assert.deepEqual(years, [...years].sort((a, b) => b - a));
  for (const y of years) assert.ok(h.includes(`href="#y${y}"`), String(y));
  const y26 = h.split('id="y2026"')[1].split('</section>')[0];
  for (const f of files) assert.ok(y26.includes(`/matches/${f.slice(0, -3)}/`), f);
  assert.ok(y26.indexOf('ospreay-omega') < y26.indexOf('mason-latimer'), 'widest agreement first');
});

test('2026 covers all six promotions, and every match has an official video', () => {
  const promos = new Set(files.map((f) => src(f).match(/^promotion: (.+)$/m)[1]));
  for (const p of ['wwe', 'aew', 'nxt', 'mlw', 'njpw', 'nwa']) assert.ok(promos.has(p), p);
  for (const f of files) {
    assert.match(src(f), /^youtube: "[\w-]{11}"/m, f);
    assert.match(page(`/matches/${f.slice(0, -3)}/`), /class="video-note[ "]/, f);
  }
});

test('each match says who picked it, with a link, and the owner’s rating stays empty until they rate it', () => {
  for (const f of files) {
    const h = page(`/matches/${f.slice(0, -3)}/`);
    const picks = h.split('data-picks')[1]?.split('</ul>')[0] ?? '';
    assert.match(picks, /href="https:\/\//, f);
    assert.match(src(f), /^my_rating: null/m, f);
  }
});
