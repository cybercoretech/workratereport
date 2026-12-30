// The AWA page tells the whole story, from the split with the NWA to the end.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');

test('the AWA page covers its thirty years, on both of its pages', () => {
  for (const p of ['/promotions/awa/', '/vault/awa/']) {
    const h = page(p), story = h.slice(h.indexOf('id="story"'));
    for (const words of ['Wally Karbo', 'Chanhassen', 'Super Sunday', 'Comiskey Park', 'Metrodome', 'ESPN', 'SuperClash III', 'Team Challenge Series', '2003']) assert.ok(story.includes(words), `${p}: ${words}`);
    for (const id of ['nick-bockwinkel', 'hulk-hogan', 'ric-flair', 'curt-hennig', 'jerry-lawler', 'shawn-michaels']) assert.ok(story.includes(`href="/wrestlers/${id}/"`), `${p}: ${id}`);
    assert.ok(story.includes('href="https://www.wwe.com/classics/awa/history-of-awa"'), `${p}: sources`);
  }
});
test('Curt Hennig is linked under who made it', () => { assert.match(page('/promotions/awa/').split('id="stars"')[1].split('</section>')[0], /href="\/wrestlers\/curt-hennig\/"/); });
