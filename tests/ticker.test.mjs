// The scrolling strip is gone; its links live in the footer and on the main page. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const page = (p) => readFileSync(`dist/${p}index.html`, 'utf8');

test('no page has the moving strip', () => {
  for (const p of ['', 'forum/', 'wrestlers/mjf/']) assert.doesNotMatch(page(p), /ticker/, p);
  for (const f of ['pyro.js', 'onthisday.js']) assert.doesNotMatch(readFileSync(`public/js/${f}`, 'utf8'), /ticker/i, f);
});
test('the footer lists the six latest matches on every page', () => {
  for (const p of ['', 'forum/', 'wrestlers/mjf/']) {
    const list = page(p).match(/<ul data-latest[^>]*>([\s\S]*?)<\/ul>/)?.[1] ?? '';
    assert.equal([...list.matchAll(/<a href="\/matches\/20[^"]+\/">/g)].length, 6, p);
  }
});
test('the main page has an On this day box', () => assert.match(page(''), /<h2 id="otd">On this day<\/h2>[\s\S]{0,200}data-otd="small"/));
