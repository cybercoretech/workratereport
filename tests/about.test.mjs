// The owner's story: the About page and its eras. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
const main = (p) => readFileSync(`dist${p}index.html`, 'utf8').split('<main')[1].split('</main>')[0];
const about = main('/about/');
const html = about + [...about.matchAll(/<a href="(\/eras\/[a-z0-9-]+\/)"/g)].map((m) => main(m[1])).join('');
const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('the story runs in order, from 1980 to today', () => {
  const at = ['started watching wrestling in 1980', 'first saw Hulk Hogan', 'Bill Watts turned', 'Prime Time Wrestling', 'brought me AAA', 'Nitro went live', 'Canadian Stampede', 'the future stars', 'over ninety minutes', 'I watched all of Ring of Honor', 'Amazing Red', '645 days', 'Nigel won the World title', 'since Bullet Club started', 'their father, Haku', 'That was the Firing Squad'].map((w) => text.indexOf(w));
  assert.ok(at.every((n, i) => n > (at[i - 1] ?? -1)), at.join());
  assert.doesNotMatch(text, /on the way/);
});
test('home towns stay off the page (Tucson is there as the arena on the ticket)', () => assert.doesNotMatch(text, /Marysville|Montague|Brattleboro|Phoenix|Roseville|Portland, Oregon/));
test('every wrestler and promotion it links to has a page', () => {
  const links = [...html.matchAll(/href="(\/(?:wrestlers|promotions)\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(new Set(links).size > 25, String(links.length));
  for (const l of links) assert.ok(existsSync(`dist${l}index.html`), l);
});
test('it says why the site is purple', () => assert.match(text, /purple as a nod to classic ’90s Undertaker/));
