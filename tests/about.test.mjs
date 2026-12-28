// The owner's story: the About page and its eras. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
const main = (p) => readFileSync(`dist${p}index.html`, 'utf8').split('<main')[1].split('</main>')[0];
const about = main('/about/');
const html = about + [...about.matchAll(/class="e-card"><a href="(\/eras\/[a-z0-9-]+\/)"/g)].map((m) => main(m[1])).join('');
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

// The tabs
const TABS = ['story', 'game', 'code', 'favorites', 'site'];
const words = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const panel = (id) => about.split(`id="${id}" data-tab-panel`)[1].split('<!--/tab-->')[0];
test('five tabs, and every one of them can be read without JavaScript', () => {
  assert.equal(about.split('data-tab-panel').length - 1, TABS.length);
  for (const id of TABS) { assert.match(about, new RegExp(`<a href="#${id}"[^>]*data-tab`), id); assert.ok(words(panel(id)).length > 300, id); }
  assert.doesNotMatch(about, /data-tab-panel[^>]* hidden/);
  assert.equal(about.split('<h1').length - 1, 1); assert.match(about, /src="\/avatars\/darkstar\.webp"/);
});
test('the old addresses still land in a tab', () => {
  for (const [id, tab] of [['eras', 'game'], ['online', 'code'], ['why', 'site']]) assert.ok(panel(tab).includes(`id="${id}"`), id);
});
test('the bio says what the owner told us, and nothing they ruled out', () => {
  const story = words(panel('story')), code = words(panel('code'));
  for (const w of ['helping my dad change the oil', 'Master Tech', 'dealerships', 'open source', 'the hard way', 'old-school hacker', 'Cybercore Tech']) assert.ok(story.includes(w), w);
  for (const w of ['Windows 3.0', '98SE', 'Netscape', 'Tucson', 'XDA', 'Ubuntu 9.10', 'sudo', 'Xfce', 'Omarchy', 'CachyOS', 'Rust', 'some Go', 'Dreamweaver', 'love-hate', 'FrontPage', 'Paint Shop Pro', 'Notepad++', 'Eclipse', 'Vim', 'CompUSA']) assert.ok(code.includes(w), w);
  assert.doesNotMatch(story + code, /Ruby|Perl|Delphi|Visual Studio|Napster|Kazaa|LimeWire/);
  assert.match(panel('game'), /src="\/about\/raw-ticket-1999\.webp"/); assert.match(words(panel('game')), /still have the ticket/);
  const built = readFileSync('dist/built-with/index.html', 'utf8'); assert.match(built, /dealerships and independents/); assert.doesNotMatch(built, /my entire life/);
});
