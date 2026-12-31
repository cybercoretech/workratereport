// The Titantron video wall on the Current page. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const html = readFileSync('dist/current/index.html', 'utf8');
const { titles } = JSON.parse(readFileSync('src/data/champions.json', 'utf8'));
const attr = (tag, name) => (tag.match(new RegExp(`${name}="([^"]*)"`)) ?? [])[1]?.replaceAll('&#39;', "'").replaceAll('&amp;', '&');
const buttons = html.match(/<button[^>]*data-tron [^>]*>/g) ?? [];

test('the Current page opens on the Titantron', () => {
  const main = html.split('<main')[1];
  assert.ok(main.includes('class="tron'), 'video wall');
  assert.ok(main.indexOf('class="tron') < main.indexOf('id="current-champions"'), 'above the list of champions');
  assert.equal((main.match(/<h1/g) ?? []).length, 1);
});

test('every face on the wall is a current champion, with a real photo', () => {
  assert.ok(buttons.length >= 6, `${buttons.length} faces`);
  for (const b of buttons) {
    const slug = attr(b, 'data-slug');
    const held = titles.filter((t) => t.holders.includes(slug)).map((t) => t.title);
    assert.ok(held.includes(attr(b, 'data-title')), `${slug}: ${attr(b, 'data-title')}`);
    assert.ok(existsSync(`dist${attr(b, 'data-photo')}`), `${slug} photo`);
    if (attr(b, 'data-logo')) assert.ok(existsSync(`dist${attr(b, 'data-logo')}`), `${slug} logo`);
  }
});

test('the wall can be paused and works without scripts', () => {
  assert.match(html, /<button[^>]*data-tron-pause/);
  assert.match(html, /class="tron-still"[^>]*src="\/wrestlers\//);
});

test('the promotions band names every current promotion', () => {
  const band = html.slice(html.indexOf('class="tron-band"')).split('</section>')[0];
  for (const id of ['wwe', 'nxt', 'evolve', 'aaa', 'aew', 'tna', 'njpw', 'mlw', 'hog', 'nwa']) assert.ok(band.includes(`href="/promotions/${id}/"`), id);
});
