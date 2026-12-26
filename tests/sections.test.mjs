// Each section's own 3D picture: at the top of its page, and when a link is shared. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';

const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const share = (p) => page(p).match(/<meta property="og:image" content="https:\/\/workratereport\.com([^"?]+)/)[1];
const HEADERS = { '/matches/': 'matches', '/wrestlers/': 'wrestlers', '/vault/': 'vault', '/titles/': 'champions', '/now/': 'now', '/columns/': 'columns', '/lists/': 'lists', '/watch/': 'watch', '/dna/': 'dna' };

test('each section page opens with its own picture, behind one heading', () => {
  for (const [p, pic] of Object.entries(HEADERS)) {
    const h = page(p), hero = h.match(/<header class="s-hero[\s\S]*?<\/header>/)?.[0] ?? '';
    assert.match(hero, new RegExp(`src="/sections/${pic}\\.webp"[^>]*alt=""`), p);
    assert.match(hero, /<h1[ >]/, p);
    assert.equal(h.match(/<h1[ >]/g).length, 1, p);
    assert.ok(statSync(`dist/sections/${pic}.webp`).size < 130_000, `${pic} is light`);
  }
});
test('shared links show the section they belong to', () => {
  const want = { ...HEADERS, '/matches/all/': 'matches', '/wrestlers/ric-flair/': 'wrestlers', '/current/': 'current', '/promotions/aew/': 'current', '/forum/': 'forum', '/ratings/': 'lists', '/join/': 'join', '/team/': 'join', '/help/': 'help' };
  for (const [p, pic] of Object.entries(want)) {
    assert.equal(share(p), `/sections/share/${pic}.jpg`, p);
    const b = readFileSync(`dist${share(p)}`); assert.ok(b[0] === 0xff && b[1] === 0xd8 && b.length < 200_000, `${pic}: a light JPEG`);
  }
});
test('the home page and the pages about the site keep the WRW card', () => {
  for (const p of ['/', '/about/', '/privacy/']) assert.equal(share(p), '/brand/og-card.png', p);
});
test('tributes stay quiet: no clay characters, on the page or in a shared link', () => {
  const lost = JSON.parse(readFileSync('src/data/tributes.json', 'utf8'));
  const slugs = (Array.isArray(lost) ? lost : lost.people).map((x) => x.slug);
  assert.ok(slugs.length > 3);
  for (const p of ['/tributes/', ...slugs.flatMap((s) => [`/tributes/${s}/`, `/wrestlers/${s}/`])]) {
    if (!existsSync(`dist${p}index.html`)) continue;
    assert.equal(share(p), '/brand/og-card.png', p); assert.doesNotMatch(page(p), /\/sections\/[a-z]+\.webp/, p);
  }
});
