// Old photos on company pages: free, and credited beside the picture and on the credits page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const COUNT = { awa: 3, memphis: 4, 'world-class': 4, 'mid-south': 4 };

for (const [id, count] of Object.entries(COUNT)) test(`${id}: every photo is free and credited`, () => {
  const credits = page('/credits/');
  for (const p of [`/promotions/${id}/`, `/vault/${id}/`]) {
    const figures = (page(p).split('id="photos"')[1]?.split('</section>')[0] ?? '').split('<figure').slice(1); assert.equal(figures.length, count, p);
    for (const f of figures) {
      const source = f.match(/href="(https:\/\/commons\.wikimedia\.org\/wiki\/File:[^"]+)"/)?.[1]; assert.ok(source && credits.includes(source), `${p}: ${source}`);
      assert.match(f, /Public domain|CC BY/); assert.match(f, /alt="[^"]{12,}"/); assert.ok(existsSync(`dist${f.match(/src="([^"]+)"/)[1]}`));
      if (/CC BY/.test(f)) { const license = f.match(/href="(https:\/\/creativecommons\.org\/licenses\/[^"]+)"/)?.[1]; assert.ok(license, `${p}: license link`); assert.ok(credits.split(source)[0].slice(-400).includes(license)); }
    }
  }
});
test('a company without photos has no empty box', () => { assert.doesNotMatch(page('/promotions/wcw/'), /id="photos"/); });
