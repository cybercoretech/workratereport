// The era cards on the About page and the pages behind them. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
const main = (p) => readFileSync(`dist${p}index.html`, 'utf8').split('<main')[1].split('</main>')[0];
const plain = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const about = main('/about/');
const cards = [...about.matchAll(/<li class="e-card[^"]*"><a href="(\/eras\/[a-z0-9-]+\/)"/g)].map((m) => m[1]);
const pages = () => cards.map((c) => [c, main(c)]);

test('the About page opens as a student of the game, with a card for each era', () => {
  assert.match(plain(about), /student of the game/i);
  assert.equal(cards.length, 9);
  assert.deepEqual([...cards].sort(), readdirSync('dist/eras', { withFileTypes: true }).filter((d) => d.isDirectory()).map(({ name: d }) => `/eras/${d}/`).sort());
});
test('every era has its own picture', () => {
  const pics = pages().map(([, h]) => h.match(/src="(\/eras\/[a-z]+\.webp)"/)[1]);
  assert.equal(new Set(pics).size, cards.length);
  for (const p of pics) assert.ok(existsSync(`dist${p}`), p);
});
test('the Attitude Era page has the ticket, the moments and the title changes, in order', () => {
  const h = main('/eras/attitude/'), t = plain(h);
  assert.match(h, /<img src="\/about\/raw-ticket-1999\.webp" width="1200" height="\d+" alt="[^"]{30,}"/);
  assert.match(t, /Bud Light/); assert.match(t, /Oh hell yeah/);
  for (const list of ['a-moments', 'a-titles']) {
    const days = [...h.split(`class="${list}"`)[1].split('</ol>')[0].matchAll(/<time datetime="([\d-]+)"/g)].map((m) => m[1]);
    assert.ok(days.length >= 6, `${list} ${days.length}`);
    assert.deepEqual(days, [...days].sort());
  }
  assert.match(h, /class="is-me">(?:(?!<\/li>)[\s\S])*Tucson/);
  assert.doesNotMatch(t, /Booker/);
});
test('title changes on era pages match the title history', () => {
  const all = JSON.stringify(JSON.parse(readFileSync('src/data/title-history.json', 'utf8')));
  for (const [c, h] of pages()) for (const m of (h.split('class="a-titles"')[1]?.split('</ol>')[0] ?? '').matchAll(/<time datetime="([\d-]+)"/g)) assert.ok(all.includes(`"date":"${m[1]}"`), c + m[1]);
});
test('era pages lead back to the cards and on to their neighbors', () => {
  for (const [c, h] of pages()) { assert.match(h, /href="\/about\/#eras"/, c); assert.match(h, /class="a-next"/, c); }
});
