import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');

test('a rating never shows a second, typed row of stars beside the drawn one', () => {
  for (const p of ['/', '/ratings/', '/matches/top-rated/', '/matches/2024-10-05-punk-mcintyre-bad-blood/']) {
    const typed = [...page(p).matchAll(/class="stars-text"[^>]*>([^<]*)</g)].map((m) => m[1]);
    assert.deepEqual(typed.filter((t) => t.includes('★★') || t === '★'), [], p);
  }
});

test('whole ratings are stars only; part stars also say the number', () => {
  const h = page('/ratings/');
  const row = (n) => h.split('<th').find((c) => c.includes(`aria-label="${n} out of 5 stars"`));
  assert.ok(row(5) && !row(5).includes('stars-text'));
  const part = [...page('/matches/top-rated/').matchAll(/class="stars-text"[^>]*>([^<]*)</g)].map((m) => m[1]);
  assert.ok(part.includes('4.96★'), 'precise ratings keep their number');
});
