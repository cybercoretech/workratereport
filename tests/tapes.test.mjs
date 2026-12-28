// The Tape Wall: shelves of matches, a TV and a VCR. On /tapes/ in full, and one shelf on the main page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
const read = (f) => readFileSync(f, 'utf8'), wall = (f) => { const h = read(f), at = h.indexOf('id="tapes"'); assert.ok(at > 0, f); return h.slice(at).split('<!--/tapes-->')[0]; };
const { shelves } = JSON.parse(read('src/data/tapes.json'));
const tapes = (h) => [...h.matchAll(/<button[^>]*data-tape="([^"]*)"/g)].map((m) => JSON.parse(m[1].replace(/&quot;|&#34;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')));

test('every tape is a real match, fits its label, and appears once on its shelf', () => {
  assert.equal(shelves.length, 6);
  for (const s of shelves) {
    assert.equal(s.tapes.length, 6, s.name); assert.equal(new Set(s.tapes.map(([id]) => id)).size, 6, s.name); assert.equal(new Set(s.tapes.map(([, l]) => l)).size, 6, s.name);
    for (const [id, label] of s.tapes) { assert.ok(existsSync(`src/content/matches/${id}.md`), id); assert.ok(label.length <= 24, label); }
  }
});
test('the page has every shelf, the main page has one, and the first tape is in without JavaScript', () => {
  const full = wall('dist/tapes/index.html'), home = wall('dist/index.html');
  assert.equal(tapes(full).length, 36); assert.equal(tapes(home).length, 6); assert.match(home, /href="\/tapes\/"/);
  assert.equal((full.match(/data-shelf="\d"[^>]* hidden/g) ?? []).length, 5);
  for (const h of [full, home]) {
    const [first] = tapes(h); assert.equal((h.match(/aria-pressed="true"[^>]*data-tape=|data-tape="[^"]*"[^>]*aria-pressed="true"/g) ?? []).length, 1);
    assert.ok(h.includes(`href="/matches/${first.id}/"`)); assert.match(h, /<img[^>]*src="\/wrestlers\/ric-flair/);
    for (const t of tapes(h)) { assert.ok(existsSync(`dist/matches/${t.id}/index.html`), t.id); for (const p of t.pics) assert.ok(existsSync(`dist${p}`), p); assert.ok(!('mine' in t), 'the owner’s rating is read live, never copied in'); }
  }
  assert.equal((read('dist/tapes/index.html').match(/<h1/g) ?? []).length, 1);
});
test('the menu and the matches menu lead to it', () => {
  assert.match(read('src/lib/site.ts'), /'\/tapes\/', 'The Tape Wall', '/); assert.ok(read('dist/about/index.html').includes('href="/tapes/"'));
});
test('its fonts are ours, with their licenses, and load only where the wall is', () => {
  assert.match(read('src/fonts/OFL-vt323.txt'), /SIL Open Font License/i); assert.match(read('src/fonts/LICENSE-permanent-marker.txt'), /Apache License/);
  const css = readdirSync('dist/_astro').filter((f) => f.endsWith('.css')).filter((f) => read(`dist/_astro/${f}`).includes('Permanent Marker'));
  assert.ok(css.length); for (const f of css) assert.ok(!read('dist/about/index.html').includes(f), f);
});
test('it holds still for people who ask for less motion', () => {
  const js = read('public/js/tapes.js'); assert.match(js, /prefers-reduced-motion/); assert.match(js, /\/api\/ratings\//);
});
