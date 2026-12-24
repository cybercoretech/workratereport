// Credit and disclaimer checks on the built site. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const page = (path) => readFileSync(`dist${path}index.html`, 'utf8');
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const footer = (path) => { const h = page(path); return h.slice(h.indexOf('<footer class="site-footer"')); };
const FREE = /^(cc0|public domain|pd\b|cc by(-sa)? \d)/i;

test('every page ends with the disclaimer and its credit links', () => {
  for (const path of ['/', '/current/', '/promotions/nwa/', '/wrestlers/cm-punk/', '/matches/all/']) {
    const f = footer(path);
    for (const words of ['not affiliated', 'trademarks', 'Wikimedia Commons', 'Wikidata', 'Wikipedia', 'Dave Meltzer', 'YouTube']) assert.ok(f.includes(words), `${path}: ${words}`);
    for (const href of ['/credits/', '/copyright/', '/contact/']) assert.ok(f.includes(`href="${href}"`), `${path}: ${href}`);
  }
});

test('MLW and Evolve show their logos, with source and license', () => {
  const facts = json('src/data/promotion-facts.json');
  for (const id of ['mlw', 'evolve']) {
    const { logo } = facts[id];
    assert.ok(logo, id);
    assert.match(logo.source, /^https:\/\/(commons\.wikimedia|en\.wikipedia)\.org\/wiki\/File:/);
    assert.match(logo.license, FREE);
    assert.ok(existsSync(`dist${logo.src}`));
    assert.ok(page('/credits/').includes(logo.source), `${id} on the credits page`);
  }
});

test('every wrestler photo has a free license, a credit, a source and a file', () => {
  for (const [slug, { photo }] of Object.entries(json('src/data/wrestler-facts.json'))) {
    if (!photo) continue;
    assert.match(photo.license, FREE, slug);
    assert.ok(photo.credit, slug);
    assert.match(photo.source, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/, slug);
    assert.ok(existsSync(`dist${photo.src}`), slug);
  }
});

// Nobody has shared a freely licensed photo of these people (searched December 2026),
// so they have one small official picture each, shown as fair use.
const official = json('src/data/official-photos.json');

test('every wrestler has a photo', () => {
  const facts = json('src/data/wrestler-facts.json');
  const slugs = readdirSync('src/content/wrestlers').map((f) => f.slice(0, -3));
  assert.deepEqual(slugs.filter((s) => !facts[s]?.photo && !official[s]), []);
});

test('official photos are small, only used where no free one exists, and never called free', () => {
  const facts = json('src/data/wrestler-facts.json');
  const credits = page('/credits/');
  assert.ok(Object.keys(official).length > 0);
  for (const [slug, p] of Object.entries(official)) {
    assert.ok(!facts[slug]?.photo, `${slug}: has a free photo, use that`);
    assert.ok(existsSync(`dist${p.src}`), slug);
    assert.ok(p.width <= 400 && p.height <= 500, `${slug}: size`);
    assert.match(p.source, /^https:\/\/([a-z]+\.)?(wwe|mlw|luchalibreaaa|nationalwrestlingalliance|trillertv)\.com\//, slug);
    const html = page(`/wrestlers/${slug}/`);
    const credit = html.split('class="photo-credit"')[1]?.split('</p>')[0] ?? '';
    for (const words of [p.src]) assert.ok(html.includes(words), `${slug}: shown`);
    for (const words of [`© ${p.owner}`, 'fair use', p.source]) assert.ok(credit.includes(words), `${slug}: ${words}`);
    assert.ok(!credit.includes('Wikimedia'), slug);
    assert.ok(!(html.match(/<meta property="og:image"[^>]*>/)?.[0] ?? '').includes(p.src), `${slug}: not in share images`);
    assert.ok(credits.split('id="official"')[1]?.includes(p.source), `${slug}: on the credits page`);
  }
});

test('the footer does not claim that every photo is free', () => {
  const f = footer('/');
  assert.ok(!f.includes('Every photo is used under its free license'));
  assert.ok(f.includes('href="/credits/#official"'));
});

test('every current champion has a full profile', () => {
  const champions = [
    'roman-reigns', 'sami-zayn', 'liv-morgan', 'tiffany-stratton', 'chad-gable', 'damian-priest', 'jacy-jayne', 'penta', 'jevon-evans',
    'tama-tonga', 'talla-tonga', 'alexa-bliss', 'tatum-paxley', 'grayson-waller', 'kendal-grey', 'jackson-drake', 'izzi-dame', 'noam-dar',
    'harlem-lewis', 'nikkita-lyons', 'mjf', 'mercedes-mone', 'jon-moxley', 'matt-jackson', 'nick-jackson', 'darby-allin', 'austin-creed',
    'kofi-kingston', 'swerve-strickland', 'queen-aminata', 'kazuchika-okada', 'ilja-dragunov', 'jamie-hayter', 'alex-windsor',
    'josh-bishop', 'masha-slamovich', 'silas-mason', 'tiffany-nieves',
  ];
  for (const slug of champions) {
    const html = page(`/wrestlers/${slug}/`);
    const bio = html.split('<div class="prose">')[1]?.split('</div>')[0] ?? '';
    assert.ok((bio.match(/<p/g) ?? []).length >= 3, `${slug}: bio`);
    assert.ok(/champion|titles?/i.test(bio), `${slug}: says what they hold`);
  }
});

test('hand-picked photos are the ones on the site', () => {
  const facts = json('src/data/wrestler-facts.json');
  const picks = Object.entries(json('src/data/photo-picks.json'));
  assert.ok(picks.length > 0);
  for (const [slug, { file, crop }] of picks) {
    assert.equal(decodeURIComponent(facts[slug].photo.source).split('/File:')[1].replaceAll('_', ' '), file, slug);
    if (crop) assert.ok(crop.length === 4 && crop.every((n) => n >= 0 && n <= 1) && crop[0] + crop[2] <= 1.001 && crop[1] + crop[3] <= 1.001, `${slug} crop`);
  }
});

test('a wrestler with an official bio links to it', () => {
  assert.ok(page('/wrestlers/cm-punk/').includes('href="https://www.wwe.com/superstars/cmpunk"'));
  assert.ok(page('/wrestlers/mjf/').includes('href="https://www.allelitewrestling.com/roster/122"'));
});

test('logos with white lettering sit on a dark plate', () => {
  for (const id of ['mlw', 'nxt']) assert.match(page(`/promotions/${id}/`), /class="plogo is-lg on-dark/, id);
  assert.doesNotMatch(page('/promotions/wwe/'), /plogo is-lg on-dark/);
});
