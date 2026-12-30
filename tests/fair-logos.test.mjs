// Company logos that aren't free: small, only for closed companies, credited to their owner, never called free.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const block = (h, id) => h.split(`id="${id}"`)[1]?.split('</section>')[0] ?? '';

test('each one is small, credited and listed on its own', () => {
  const fair = json('src/data/fair-logos.json'), free = json('src/data/promotion-facts.json'), credits = page('/credits/');
  assert.deepEqual(Object.keys(fair), ['awa', 'world-class']);
  assert.match(page('/promotions/'), /shown small, as fair use/); assert.doesNotMatch(page('/promotions/'), /shown only where/);
  for (const [id, l] of Object.entries(fair)) {
    assert.ok(!free[id]?.logo, `${id}: has a free logo, use that`); assert.ok(l.width <= 300 && l.height <= 300 && existsSync(`dist${l.src}`));
    assert.doesNotMatch(readFileSync(`src/content/promotions/${id}.md`, 'utf8'), /^group: modern/m);
    for (const p of [`/promotions/${id}/`, `/vault/${id}/`]) assert.ok(page(p).includes(`src="${l.src}"`), p);
    const h = page(`/promotions/${id}/`); assert.match(h, new RegExp(`Logo: © ${l.owner} · <a href="/credits/#fair-logos">fair use</a>`)); assert.ok(h.includes(l.source));
    assert.ok(block(credits, 'fair-logos').includes(l.source)); assert.ok(!block(credits, 'logos').includes(l.source)); assert.match(block(credits, 'fair-logos'), /not free to reuse/);
  }
});
