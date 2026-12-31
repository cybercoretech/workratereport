// Columns: longer reads with pictures, matches and sources. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const main = (p) => page(p).split('<main')[1].split('</main>')[0];
const files = readdirSync('src/content/columns').filter((f) => f.endsWith('.md'));
const pathOf = (f) => `/columns/${f.slice(0, -3)}/`;

test('the first column is out, and the menus lead to it', () => {
  assert.ok(files.length > 0);
  assert.match(page('/'), /href="\/columns\/"/);
  for (const f of files) assert.ok(main('/columns/').includes(`href="${pathOf(f)}"`), f);
});
test('links in a column lead somewhere, and the reader sees where the facts came from', () => {
  for (const f of files) {
    const h = main(pathOf(f));
    for (const [, l] of h.matchAll(/href="(\/[^"#?]*)/g)) if (!l.startsWith('/forum/r/')) assert.ok(existsSync(`dist${l}${l.endsWith('/') ? 'index.html' : ''}`), `${f}: ${l}`);
    if (/^series: analysis/m.test(readFileSync(`src/content/columns/${f}`, 'utf8'))) assert.match(h, /Sources:[\s\S]*?href="https:\/\//, f);
  }
});
test('every photo in a column has a size, says what it shows, and is credited beside it and on the credits page', () => {
  const credits = page('/credits/');
  let seen = 0;
  for (const f of files) for (const fig of main(pathOf(f)).split('<figure').slice(1).map((x) => x.split('</figure>')[0])) {
    seen++;
    assert.match(fig, /width="\d+" height="\d+"/, f); assert.match(fig, /alt="[^"]{20,}"/, f);
    assert.ok(existsSync(`dist${fig.match(/src="([^"]+)"/)[1]}`), f);
    const source = fig.match(/href="(https:\/\/commons\.wikimedia\.org\/wiki\/File:[^"]+)"/)?.[1], license = fig.match(/href="(https:\/\/creativecommons\.org\/licenses\/[^"]+)"/)?.[1];
    assert.ok(source && license, f);
    assert.ok(credits.includes(source), `credits: ${source}`);
    assert.ok(credits.split(source)[0].slice(-400).includes(license), `license: ${source}`);
  }
  assert.ok(seen >= 3);
});
test('the Zayn and Owens column links the matches it talks about', () => {
  const h = main('/columns/2026-12-30-zayn-owens-fight-forever/');
  for (const m of ['2010-12-18-generico-steen-final-battle', '2012-03-30-steen-generico-showdown-in-the-sun', '2012-12-16-steen-generico-final-battle', '2015-02-11-owens-zayn-takeover-rival', '2016-05-01-owens-zayn-payback', '2016-07-24-zayn-owens-battleground', '2021-07-02-owens-zayn-smackdown', '2023-04-01-owens-zayn-usos-wrestlemania-39', '2025-03-01-owens-zayn-elimination-chamber'])
    assert.ok(h.split('id="matches"')[1].includes(`/matches/${m}/`), m);
});
test('the Danielson column argues both sides and links the matches it talks about', () => {
  const h = main('/columns/2026-12-31-bryan-danielson-goat/');
  assert.match(h, /<h3[^>]*>The case for/); assert.match(h, /<h3[^>]*>The case against/);
  for (const m of ['2006-09-16-danielson-kenta-glory-by-honor', '2013-08-18-cena-bryan-summerslam', '2014-04-06-bryan-triple-h-wrestlemania-30', '2014-04-06-orton-batista-bryan-wrestlemania-30', '2019-04-07-bryan-kingston-wrestlemania-35', '2021-09-22-omega-danielson-grand-slam', '2024-04-21-ospreay-danielson-dynasty', '2024-08-25-danielson-strickland-all-in'])
    assert.ok(h.split('id="matches"')[1].includes(`/matches/${m}/`), m);
});
test('tables in a column fit a phone: the first cell may wrap there', () => {
  const css = readFileSync('src/styles/pages.css', 'utf8');
  assert.match(css.split('@media (max-width: 560px) { .board .prose table')[1] ?? '', /td:first-child \{ min-width: 92px; white-space: normal/);
});
