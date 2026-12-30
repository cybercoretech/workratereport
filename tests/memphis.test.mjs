// The Memphis page tells the whole story, from the 1977 split to the end of the USWA.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('Memphis closed as the USWA in 1997, not when it changed its name', () => {
  const h = readFileSync('dist/promotions/memphis/index.html', 'utf8'); assert.match(h, /Status<\/th><td>Closed in 1997/); assert.match(h, /plogo is-lg is-badge is-long/);
});
test('the Memphis page covers its twenty years, on both of its pages', () => {
  for (const p of ['/promotions/memphis/', '/vault/memphis/']) {
    const h = readFileSync(`dist${p}index.html`, 'utf8'), story = h.slice(h.indexOf('id="story"'));
    for (const words of ['Nick Gulas', 'Lance Russell', 'Tupelo', 'Terry Funk', 'April 5, 1982', 'Fabulous Ones', 'Austin Idol', 'USWA', 'Flex Kavana', '372', 'November 1997']) assert.ok(story.includes(words), `${p}: ${words}`);
    for (const id of ['jerry-lawler', 'randy-savage', 'jeff-jarrett', 'the-rock', 'bret-hart', 'ricky-morton']) assert.ok(story.includes(`href="/wrestlers/${id}/"`), `${p}: ${id}`);
    assert.ok(story.includes('href="https://www.wwe.com/classics/kaufman-and-the-king-30-years-later"'), `${p}: sources`);
  }
});
