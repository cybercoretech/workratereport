// The Mid-South page tells the whole story, from the 1979 start to the last UWF title match.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('it links Bill Watts to our tribute, and shows the owner\'s Sting memory once', () => {
  assert.match(readFileSync('dist/tributes/index.html', 'utf8'), /id="bill-watts"/);
  for (const p of ['/promotions/mid-south/', '/vault/mid-south/']) {
    const h = readFileSync(`dist${p}index.html`, 'utf8'); assert.ok(h.includes('href="/tributes/#bill-watts"'), p);
    assert.equal(h.split('id="memory"').length, 2, p); const box = h.split('id="memory"')[1].split('</section>')[0];
    assert.match(box, /Darkstar remembers/); assert.match(box, /<blockquote[^>]*>.*Sting when he was barely a pro/s); assert.match(h, /Hot Stuff International/);
  }
  assert.doesNotMatch(readFileSync('dist/promotions/wcw/index.html', 'utf8'), /id="memory"/);
});
test('the Mid-South page covers its years, on both of its pages', () => {
  for (const p of ['/promotions/mid-south/', '/vault/mid-south/']) {
    const h = readFileSync(`dist${p}index.html`, 'utf8'), story = h.slice(h.indexOf('id="story"'));
    for (const words of ['Leroy McGuirk', 'August 2, 1980', 'loaded glove', 'Stagger Lee', 'The Last Stampede', 'Jim Cornette', 'Ernie Ladd', 'Blade Runners', 'April 9, 1987', 'Starrcade', 'November 17, 2026']) assert.ok(story.includes(words), `${p}: ${words}`);
    for (const id of ['junkyard-dog', 'ted-dibiase', 'michael-hayes', 'bobby-eaton', 'ricky-morton', 'steve-williams', 'sting']) assert.ok(story.includes(`href="/wrestlers/${id}/"`), `${p}: ${id}`);
    for (const id of ['memphis', 'world-class', 'uwf-abrams']) assert.ok(story.includes(`href="/promotions/${id}/"`), `${p}: ${id}`);
    assert.ok(story.includes('href="https://prowrestlingstories.com/pro-wrestling-stories/mid-south-wrestling/"'), `${p}: sources`);
  }
});
