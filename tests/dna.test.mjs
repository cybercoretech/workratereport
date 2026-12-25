// Territory DNA: documented facts only, each with a date and a source. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync('dist/dna/mjf-ric-flair/index.html', 'utf8');
const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
const items = main.match(/<li class="charge[\s\S]*?<\/li>/g) ?? [];
const side = (s) => items.filter((i) => i.includes(`data-side="${s}"`));

test('the MJF and Ric Flair page has no placeholders left except the verdict', () => {
  assert.ok(!main.includes('Coming soon'));
  assert.ok(!main.includes('Draft'));
  assert.equal((main.match(/<h1/g) ?? []).length, 1);
});

test('both rap sheets are filled in, and every entry has a past date, an event and a source', () => {
  assert.ok(side('modern').length >= 12, `modern: ${side('modern').length}`);
  assert.ok(side('classic').length >= 12, `classic: ${side('classic').length}`);
  const today = new Date().toISOString().slice(0, 10);
  for (const i of items) {
    const date = i.match(/<time[^>]* datetime="(\d{4}-\d\d-\d\d)"/)?.[1];
    assert.ok(date && date <= today, i.slice(0, 200));
    assert.match(i, /class="charge-event"[^>]*>[^<]{4,}/);
    assert.match(i, /<a [^>]*href="https:\/\/[^"]+"/);
  }
});

test('each rap sheet runs in date order inside its group', () => {
  for (const g of main.match(/<ol class="charges"[\s\S]*?<\/ol>/g) ?? []) {
    const d = [...g.matchAll(/datetime="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(d, [...d].sort());
  }
});

test('facts, traits, shared threads and quotes all name their source', () => {
  for (const c of ['fact', 'trait', 'thread', 'said']) {
    const blocks = main.match(new RegExp(`<(\\w+) data-doc="${c}"[\\s\\S]*?</\\1>`, 'g')) ?? [];
    assert.ok(blocks.length >= 4, `${c}: ${blocks.length}`);
    for (const b of blocks) assert.match(b, /href="https:\/\//, `${c}: ${b.slice(0, 160)}`);
  }
});

test('the parking-lot attack is never pinned on Ric Flair', () => {
  assert.ok(!/baseball bat/i.test(side('classic').join('')));
});

test('every section is complete on both sides, and every card names a source', () => {
  for (const id of ['tape', 'gold', 'road', 'rap-sheet', 'look', 'crews', 'rivals', 'traits', 'threads', 'quotes', 'matches', 'verdict']) {
    assert.ok(main.includes(`id="${id}"`), `section ${id}`);
    assert.ok(main.includes(`href="#${id}"`), `jump link ${id}`);
  }
  for (const id of ['road', 'look', 'crews', 'rivals']) {
    const s = main.slice(main.indexOf(`id="${id}"`)).split('</section>')[0];
    for (const side of ['modern', 'classic']) {
      const cards = s.match(new RegExp(`<li class="dcard[^"]*" data-side="${side}"[\\s\\S]*?</li>`, 'g')) ?? [];
      assert.ok(cards.length >= 4, `${id} ${side}: ${cards.length}`);
      for (const c of cards) assert.match(c, /href="https:\/\//, c.slice(0, 160));
    }
  }
});

test('the gold comes from the title histories', () => {
  const gold = main.slice(main.indexOf('id="gold"')).split('</section>')[0];
  for (const t of ['aew-world', 'aew-international', 'nwa-world', 'wcw-world', 'wwe-championship']) assert.ok(gold.includes(`/titles/${t}/`), t);
});

test('Ric Flair is shown as the 1980s champion, and MJF gets credit for the CZW title', () => {
  assert.ok(main.includes('Ric_Flair,_NWA_World_Heavyweight_Champion,_1982.png'));
  assert.ok(main.slice(main.indexOf('id="gold"')).split('</section>')[0].includes('/titles/czw-world/'));
});
