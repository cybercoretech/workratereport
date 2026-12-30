// The AWA page tells the whole story, from the split with the NWA to the end.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');

test('the AWA page covers its thirty years, on both of its pages', () => {
  for (const p of ['/promotions/awa/', '/vault/awa/']) {
    const h = page(p), story = h.slice(h.indexOf('id="story"'));
    for (const words of ['Wally Karbo', 'Chanhassen', 'Super Sunday', 'Comiskey Park', 'Metrodome', 'ESPN', 'SuperClash III', 'Team Challenge Series', '2003']) assert.ok(story.includes(words), `${p}: ${words}`);
    for (const id of ['nick-bockwinkel', 'hulk-hogan', 'ric-flair', 'curt-hennig', 'jerry-lawler', 'shawn-michaels']) assert.ok(story.includes(`href="/wrestlers/${id}/"`), `${p}: ${id}`);
    assert.ok(story.includes('href="https://www.wwe.com/classics/awa/history-of-awa"'), `${p}: sources`);
  }
});
test('its photos are free, credited beside the picture and on the credits page', () => {
  const credits = page('/credits/');
  for (const p of ['/promotions/awa/', '/vault/awa/']) {
    const box = page(p).split('id="photos"')[1]?.split('</section>')[0] ?? '';
    const figures = box.split('<figure').slice(1); assert.equal(figures.length, 3, p);
    for (const f of figures) {
      const source = f.match(/href="(https:\/\/commons\.wikimedia\.org\/wiki\/File:[^"]+)"/)?.[1]; assert.ok(source && credits.includes(source), `${p}: ${source}`);
      assert.match(f, /Public domain/); assert.match(f, /alt="[^"]{12,}"/); assert.ok(existsSync(`dist${f.match(/src="([^"]+)"/)[1]}`));
    }
  }
  assert.doesNotMatch(page('/promotions/wcw/'), /id="photos"/);
});
test('Curt Hennig is linked under who made it', () => { assert.match(page('/promotions/awa/').split('id="stars"')[1].split('</section>')[0], /href="\/wrestlers\/curt-hennig\/"/); });
