// Long lists you can search, no zero counts, readable small print, and a blue style that is blue. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const main = (f) => readFileSync(`dist/${f}index.html`, 'utf8').split('<main')[1].split('</main>')[0];
const css = (f) => readFileSync(`src/styles/${f}.css`, 'utf8');
const rule = (f, sel) => { const s = css(f), i = s.indexOf(`${sel} {`); assert.ok(i >= 0, `${f}.css has no ${sel}`); return s.slice(i, s.indexOf('}', i)); };

test('the long lists start with a box to type a name in', () => {
  for (const p of ['credits/', 'wrestlers/all/', 'wrestlers/modern/', 'wrestlers/legends/']) {
    const h = main(p);
    assert.match(h, /<form class="b-find"[^>]* hidden[\s\S]*?<label[^>]*>[^<]*name[\s\S]*?<input type="search"/, p);
    assert.match(h, /data-find-count[^>]*aria-live="polite"/, p);
    assert.ok(readFileSync(`dist/${p}index.html`, 'utf8').includes('src="/js/find.js'), p);
  }
  assert.equal((main('wrestlers/all/').match(/data-find="/g) ?? []).length, readdirSync('src/content/wrestlers').filter((f) => f.endsWith('.md')).length);
});
test('photo credits fold up by letter, and every credit is still on the page', () => {
  const h = main('credits/'), photos = h.split('id="photos"')[1].split('<!--/block-->')[0];
  const letters = [...photos.matchAll(/<details class="fold"[^>]*><summary>([^<]+)</g)].map((m) => m[1].trim());
  assert.ok(letters.length > 15, letters.join()); assert.deepEqual(letters, [...letters].sort());
  assert.equal((h.match(/class="credit-item"/g) ?? []).length, (h.match(/data-find="/g) ?? []).length);
  assert.ok(photos.indexOf('Savage') > photos.indexOf('>R <'), 'a nickname in front doesn’t count');
});
test('nothing on the site is counted as zero matches', () => {
  const bad = readdirSync('dist', { recursive: true }).filter((f) => f.endsWith('index.html') && !f.startsWith('pagefind'))
    .filter((f) => { const h = readFileSync(`dist/${f}`, 'utf8'); return /[^0-9,]0 matches/.test(h) || /class="b-num"[^>]*>0</.test(h); });
  assert.deepEqual(bad, []);
});
test('small print is 13 pixels or more', () => {
  for (const [f, sel] of [['global', '.eyebrow'], ['global', '.cites'], ['global', '.dna-tape .who'], ['tributes', '.tphoto small'], ['tributes', '.wy-credit']])
    assert.doesNotMatch(rule(f, sel), /font(-size)?:[^;]*\b1[0-2](\.\d+)?px/, `${f}: ${sel}`);
  assert.doesNotMatch(css('home'), /12\.5px/);
});
test('the 2003 blue style paints these with its own colour, not the theme’s purple', () => {
  assert.match(css('about'), /\[aria-selected=true\] \{ background: var\(--b-tab\)/);
  assert.match(css('pages'), /\.board \.tron-band \{[^}]*background: var\(--b-tab\)/);
  assert.match(rule('trust', '.tr-steps li::before'), /background: var\(--b-tab\)/);
});
