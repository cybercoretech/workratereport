// Company pages, news stories and the news list keep their shape. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import data from '../src/data/happening.json' with { type: 'json' };

const page = (f) => readFileSync(`dist/${f}/index.html`, 'utf8').split('<main')[1].split('</main>')[0];

test('two style files never set the columns of the same layout', () => {
  // The one that loads last wins, so a new page can quietly squeeze an old one.
  const seen = new Map();
  for (const f of readdirSync('src/styles').filter((f) => f.endsWith('.css'))) {
    const css = readFileSync(`src/styles/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, name] of css.matchAll(/(?:^|[}\n])\s*(\.[\w-]+) \{[^}]*grid-template-columns/g)) seen.set(name, (seen.get(name) ?? new Set()).add(f));
  }
  assert.ok(seen.size > 20, `${seen.size} layouts`);
  assert.deepEqual([...seen].filter(([, files]) => files.size > 1).map(([n, files]) => `${n}: ${[...files]}`), []);
});

test('on a company page only the facts and the story share a row; every table gets the full width', () => {
  for (const f of ['promotions/aew', 'promotions/ecw', 'promotions/wwe']) {
    const [top, rest] = page(f).split('<div class="p-top">')[1].split('<!--/p-top-->');
    assert.match(top, /id="facts"/); assert.match(top, /id="story"/);
    assert.doesNotMatch(top, /b-table/, f);
    assert.match(rest, /b-table/, f);
  }
});

test('the news list shows two sources at most, and the rest are one tap away on the story', () => {
  const list = page('now').split('n-news">')[1].split('</table>')[0];
  for (const n of data.news) {
    const cell = list.split(`id="${n.id}"`)[1].split('class="b-last">')[1].split('</td>')[0];
    const out = [...cell.matchAll(/href="(https:[^"]+)"/g)].map((m) => m[1]);
    assert.equal(out.length, n.sources.length > 2 ? 1 : n.sources.length, n.id);
    if (n.sources.length > 2) assert.match(cell, new RegExp(`href="/now/${n.id}/#sources"[^>]*>and ${n.sources.length - 1} more<`));
    const story = page(`now/${n.id}`);
    assert.match(story, /id="sources"/);
    for (const s of n.sources) assert.ok(story.includes(`href="${s.url.replace(/&/g, '&#38;')}"`) || story.includes(`href="${s.url}"`), `${n.id}: ${s.name}`);
  }
});

test('a story keeps its sources and links under it, and only dates beside it', () => {
  const [left, right] = page('now/two-giants-one-weekend').split('<!--/n-main-->');
  assert.match(left, /id="story"[\s\S]*id="sources"[\s\S]*id="related"/);
  assert.match(right, /id="soon"/); assert.doesNotMatch(right, /id="sources"/);
});

test('on phones the news list is a picture beside its words, on every row', () => {
  // `:is(tr, .b-last)` counts as much as .b-last, so it used to beat the grid set on the rows right after it.
  const css = readFileSync('src/styles/portal.css', 'utf8').split('/* what\'s happening */')[1];
  assert.doesNotMatch(css, /\.n-news[^{]*:is\(tr, \.b-last\)/);
  assert.match(css, /\.n-news:not\(\.n-small\) tbody tr \{ display: grid; grid-template-columns: 84px/);
  assert.match(css, /\.n-news:not\(\.n-small\) \.b-icon \{ grid-row: span 2; width: auto;/);
});
