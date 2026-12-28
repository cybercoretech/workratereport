// The lit WRW signs, the tagline and the clock: one part each, the same on every page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';

const html = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const { tagline } = JSON.parse(readFileSync('src/look.json', 'utf8'));
const PAGES = ['/', '/forum/', '/matches/', '/titles/', '/outlaw/', '/about/'];

test('the logo and the belt hang on lit signs, left and right of the name', () => {
  for (const p of PAGES) {
    const b = html(p).split('class="b-banner"')[1].split('class="b-bar"')[0];
    assert.match(b, /class="sign s-logo"[\s\S]*mark-logo\.webp[\s\S]*name-line\.webp[\s\S]*class="motto"[\s\S]*class="sign s-belt"[\s\S]*mark-belt\.webp/, p);
    assert.equal(b.match(/frame-tron\.webp/g).length, 2, p);
  }
});
test('the logo sign is still the way home', () => {
  assert.match(html('/matches/'), /<a href="\/" class="sign s-logo" aria-label="WRW home"/);
  assert.match(html('/forum/'), /<a href="\/forum\/" class="sign s-logo" aria-label="WRW forum index"/);
});
test('the tagline comes from the settings file, in the banner and the footer', () => {
  assert.deepEqual(tagline, ['Est. 1980', 'Still ringside']);
  for (const p of PAGES) assert.equal(html(p).match(/<p class="motto">/g).length, 2, p);
  assert.match(html('/tributes/bray-wyatt/').split('<footer')[1], /class="motto"/);
});
test('there is one clock on a page, in the top bar, and screen readers skip it', () => {
  for (const p of [...PAGES, '/tributes/bray-wyatt/']) {
    const h = html(p); assert.equal(h.match(/data-clock /g).length, 1, p);
    assert.match(h.split('<header class="site-header"')[1].split('</header>')[0], /<p class="onair" data-clock hidden aria-hidden="true">/, p);
  }
});
test('the sign pictures stay light', () => {
  for (const f of ['frame-tron', 'mark-logo', 'mark-belt']) { assert.ok(existsSync(`dist/brand/${f}.webp`), f); assert.ok(statSync(`dist/brand/${f}.webp`).size < 80 * 1024, f); }
});
test('“Est. 1980” stays readable on the banner in both board styles', () => {
  // The 2003 blue style turns --canvas dark, and the banner is dark in both.
  assert.match(readFileSync('src/styles/global.css', 'utf8'), /^\.motto \{[^}]*color: white;/m);
});
