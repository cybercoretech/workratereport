// The Support page. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const main = (p) => page(p).split('<main')[1].split('</main>')[0];

test('the support page links to the real Buy Me a Coffee page in a new tab', () => {
  assert.match(main('/support/'), /<a class="btn" href="https:\/\/buymeacoffee\.com\/cybercoretech" target="_blank" rel="noopener"/);
});
test('it says who gets the money, and that it buys no ratings', () => {
  assert.match(main('/support/'), /Cybercore Tech/);
  assert.match(main('/support/'), /doesn['’]t change a rating/);
});
test('it loads nothing from the payment site', () => {
  assert.doesNotMatch(page('/support/'), /(src|srcset)="[^"]*buymeacoffee/);
});
test('visitors can find it from every page, and privacy covers it', () => {
  for (const p of ['/', '/forum/', '/about/']) assert.match(page(p), /href="\/support\/"/, p);
  assert.match(main('/privacy/'), /Buy Me a Coffee/);
});
