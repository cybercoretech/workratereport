// The owner's story on the About page. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
const html = readFileSync('dist/about/index.html', 'utf8').split('<main')[1].split('</main>')[0];
const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('the story runs in order, from 1980 to today', () => {
  const at = ['started watching wrestling in 1980', 'Hulk Hogan', 'Bill Watts', 'Prime Time', 'lucha libre', 'Nitro', 'IWA Mid-South', 'Bullet Club', '14.4k'].map((w) => text.indexOf(w));
  assert.ok(at.every((n, i) => n > (at[i - 1] ?? -1)), at.join());
  assert.doesNotMatch(text, /on the way/);
});
test('home towns stay off the page', () => assert.doesNotMatch(text, /Marysville|Montague|Brattleboro|Phoenix|Roseville|Tucson|Portland, Oregon/));
test('every wrestler and promotion it links to has a page', () => {
  const links = [...html.matchAll(/href="(\/(?:wrestlers|promotions)\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(new Set(links).size > 25, String(links.length));
  for (const l of links) assert.ok(existsSync(`dist${l}index.html`), l);
});
