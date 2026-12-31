// The best of each year, and who says so. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const all = readdirSync('src/content/matches');
const YEARS = ['2023', '2024', '2025', '2026'];
const of = (y) => all.filter((f) => f.startsWith(`${y}-`));
for (const y of YEARS) assert.ok(of(y).length >= 20, `the ${y} list`);
const src = (f) => readFileSync(`src/content/matches/${f}`, 'utf8');
// The hand-picked ones, with the critics who chose them. Matches added in bulk have only their facts.
const files = YEARS.flatMap(of).filter((f) => /^picked_by:/m.test(src(f)));
assert.ok(files.length >= 80, String(files.length));

test('Top rated groups matches by year, newest first, with a jump link to each year', () => {
  const h = page('/matches/top-rated/');
  const years = [...h.matchAll(/<section[^>]*id="y(\d{4})"/g)].map((m) => Number(m[1]));
  assert.ok(years.length > 1 && years[0] === 2026, String(years));
  assert.deepEqual(years, [...years].sort((a, b) => b - a));
  for (const y of years) assert.ok(h.includes(`href="#y${y}"`), String(y));
  const inYear = (y) => h.split(`id="y${y}"`)[1].split('</section>')[0];
  for (const y of YEARS) for (const f of files.filter((x) => x.startsWith(y))) assert.ok(inYear(y).includes(`/matches/${f.slice(0, -3)}/`), f);
  const y26 = inYear('2026');
  assert.ok(y26.indexOf('ospreay-omega') < y26.indexOf('mason-latimer'), 'widest agreement first');
});

test('each year covers all six promotions, and every match has an official video', () => {
  for (const y of YEARS) {
    const promos = new Set(of(y).map((f) => src(f).match(/^promotion: (.+)$/m)[1]));
    for (const p of ['wwe', 'aew', 'nxt', 'mlw', 'njpw', 'nwa']) assert.ok(promos.has(p), `${y} ${p}`);
  }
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

const PEOPLE = {
  2025: ['kyle-fletcher', 'gabe-kidd', 'bandido', 'hirooki-goto', 'oba-femi', 'trick-williams', 'mariah-may',
    'mistico', 'volador-jr', 'montez-ford', 'angelo-dawkins', 'natalia-markova'],
  2024: ['pac', 'kris-statlander', 'kenta', 'hazuki', 'dijak', 'josh-briggs', 'ec3', 'matt-cardona'],
  2023: ['alex-hammerstone', 'jacob-fatu', 'el-hijo-del-vikingo', 'jimmy-uso', 'carmelo-hayes', 'cash-wheeler', 'dax-harwood',
    'juice-robinson', 'kamille', 'orange-cassidy', 'ricky-saints', 'shota-umino', 'claudio-castagnoli', 'wheeler-yuta'],
};
for (const [year, people] of Object.entries(PEOPLE)) {
  test(`the wrestlers behind the ${year} list have a bio, a photo and a link from their match`, () => {
    for (const slug of people) {
      const h = page(`/wrestlers/${slug}/`);
      const bio = h.split('<div class="prose">')[1]?.split('</div>')[0] ?? '';
      assert.ok((bio.match(/<p/g) ?? []).length >= 3, `${slug}: bio`);
      assert.ok(h.includes(`/wrestlers/${slug}.jpg`), `${slug}: photo`);
      assert.ok(of(year).some((f) => page(`/matches/${f.slice(0, -3)}/`).includes(`href="/wrestlers/${slug}/"`)), `${slug}: linked`);
    }
  });
}

test('PAC is remembered: his page says he died in September 2026, and lists no current promotion', () => {
  const h = page('/wrestlers/pac/');
  assert.match(h.split('<div class="prose">')[1], /died on September 27, 2026/);
  assert.equal(JSON.parse(readFileSync('src/data/now.json', 'utf8')).people.pac, undefined);
});

test('masked wrestlers are never unmasked', () => {
  for (const slug of ['mistico', 'bandido']) {
    const h = page(`/wrestlers/${slug}/`);
    assert.doesNotMatch(h, /Urive|Alvirde/, slug);
    assert.doesNotMatch(h, /Birth name|Real name/i, slug);
  }
});

test('the 2023 Forbidden Door match that never happened is gone, and its old address leads to the real one', () => {
  const old = '2023-06-25-ospreay-danielson-forbidden-door';
  assert.ok(!all.includes(`${old}.md`));
  const line = readFileSync('dist/_redirects', 'utf8').split('\n').find((l) => l.startsWith(`/matches/${old}/`));
  const [, to, code] = line.split(/\s+/);
  assert.equal(code, '301');
  assert.match(page(to), /Danielson vs\. Kazuchika Okada/);
});
