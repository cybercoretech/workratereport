// The World Class page tells the whole story, from the 1966 start to the last card in 1990.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('the World Class page covers its years, on both of its pages', () => {
  for (const p of ['/promotions/world-class/', '/vault/world-class/']) {
    const h = readFileSync(`dist${p}index.html`, 'utf8'), story = h.slice(h.indexOf('id="story"'));
    for (const words of ['Ed McLemore', 'Sportatorium', 'Mickey Grant', 'Christmas night, 1982', 'May 6, 1984', '32,000', 'Gary Hart', 'Gino Hernandez', 'Tel Aviv', 'Ken Mantell', 'Eric Embry', 'February 2003']) assert.ok(story.includes(words), `${p}: ${words}`);
    for (const id of ['kerry-von-erich', 'kevin-von-erich', 'michael-hayes', 'terry-gordy', 'ric-flair', 'rick-rude', 'undertaker', 'steve-austin']) assert.ok(story.includes(`href="/wrestlers/${id}/"`), `${p}: ${id}`);
    assert.ok(story.includes('href="/promotions/memphis/"')); assert.ok(story.includes('href="https://www.wwe.com/classics/wccw/history-of-wccw"'), `${p}: sources`);
  }
});
