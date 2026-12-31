// The Rumor mill: always labelled, always sourced, never mixed with the news. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const { checked, rumors } = JSON.parse(readFileSync('src/data/rumors.json', 'utf8'));
const news = JSON.parse(readFileSync('src/data/happening.json', 'utf8')).news;
const html = readFileSync('dist/now/index.html', 'utf8');
const mill = html.slice(html.indexOf('id="rumors"')).split('<!--/block-->')[0];
const plain = (h) => h.replace(/<[^>]+>/g, ' ').replaceAll('&#39;', "'").replaceAll('&amp;', '&').replace(/\s+/g, ' ');

test('every rumor says who reported it, how firm it is, and what nobody knows', () => {
  assert.match(checked, /^\d{4}-\d\d-\d\d$/);
  for (const r of rumors) {
    assert.ok(['Well sourced', 'Reporters disagree', 'One report'].includes(r.firm), r.id);
    assert.ok(r.said.length && r.unknown.length > 40, r.id);
    for (const s of r.said) { assert.match(s.url, /^https:\/\//); assert.ok(s.date <= checked, r.id); }
    if (r.firm === 'One report') assert.equal(new Set(r.said.map((s) => s.who)).size, 1, `${r.id}: one reporter`);
    else assert.ok(new Set(r.said.map((s) => s.who)).size >= 2, `${r.id}: two reporters`);
  }
});

test('the page labels them as rumors and links every report', () => {
  assert.match(plain(mill), /Nothing here is confirmed/);
  for (const r of rumors) {
    for (const words of [r.headline, r.firm, r.unknown]) assert.ok(plain(mill).includes(words), `${r.id}: ${words}`);
    for (const s of r.said) assert.ok(mill.includes(s.url.replaceAll('&', '&amp;')), s.url);
    for (const w of r.who) { assert.ok(mill.includes(`href="/wrestlers/${w}/"`), w); assert.ok(existsSync(`dist/wrestlers/${w}/index.html`), w); }
  }
});

test('rumors stay out of the news and off the main page', () => {
  const home = plain(readFileSync('dist/index.html', 'utf8').split('<main')[1]);
  for (const r of rumors) { assert.ok(!news.some((n) => n.id === r.id || n.headline === r.headline), r.id); assert.ok(!home.includes(r.headline), r.id); }
  assert.ok(html.indexOf('id="news"') < html.indexOf('id="rumors"'));
  assert.doesNotMatch(plain(html), /No rumors\./);
});

test('a rumor about someone we have no picture of still uses the whole width', () => {
  const css = readFileSync('src/styles/portal.css', 'utf8');
  assert.match(css, /\.n-mill article:not\(:has\(> \.n-faces\)\) \{ grid-template-columns: minmax\(0, ?1fr\)/);
});
