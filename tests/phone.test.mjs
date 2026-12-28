// Pages that fit a phone: a short banner, menus in one row, a folded footer. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = (f) => readFileSync(`dist/${f}`, 'utf8');
const drawer = (f) => page(f).split('id="siteDrawer"')[1].split('</aside>')[0];
const foot = (f) => page(f).split('<footer class="site-footer"')[1].split('class="footer-bar"')[0];

test('the style switch is in the drawer, except on the quiet tributes, where it does nothing', () => {
  for (const f of ['index.html', 'matches/all/index.html', 'forum/index.html'])
    for (const s of ['night', 'blue']) assert.match(drawer(f), new RegExp(`data-board-style="${s}"`), `${f}: ${s}`);
  assert.doesNotMatch(drawer('tributes/index.html'), /data-board-style/);
});

test('every group of links in the footer has a button that names and controls it', () => {
  const groups = foot('about/index.html').split('class="foot-group"').slice(1);
  assert.equal(groups.length, 6);
  for (const g of groups) {
    const id = g.match(/<button class="foot-open"[^>]*aria-controls="([^"]+)"/)?.[1];
    assert.ok(id, 'no button');
    assert.match(g, /<button class="foot-open"[^>]*aria-expanded="false"/);
    assert.match(g, /<button class="foot-open"[^>]*aria-label="[A-Z][^"]+ links"/);
    assert.match(g, new RegExp(`<ul[^>]* id="${id}"`));
  }
});

test('the footer stays open when scripts are off', () => {
  const css = readFileSync('src/styles/global.css', 'utf8');
  assert.match(css, /@media \(max-width: 600px\) and \(scripting: enabled\) \{[^@]*\.foot-open\[aria-expanded="false"\]/);
});

test('each number in the rank table carries its own label, for the cards on phones', () => {
  const table = page('forum/titles/index.html').split('b-ranks">')[1].split('</table>')[0];
  const rows = table.split('<tbody>')[1].split('<tr>').slice(1);
  assert.equal(rows.length, 7);
  for (const r of rows) assert.deepEqual([...r.matchAll(/data-label="([^"]+)"/g)].map((m) => m[1]), ['Posts', 'Links', 'Pictures']);
});
