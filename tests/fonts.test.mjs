// The reading font: Barlow, served by us. Headlines stay in Anton.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const css = readdirSync('dist/_astro').filter((f) => f.endsWith('.css')).map((f) => readFileSync(`dist/_astro/${f}`, 'utf8')).join('\n');
// The font names are settings (src/look.json), so they're in the page itself.
const look = readFileSync('dist/index.html', 'utf8').match(/<style data-look>([^<]*)/)[1], all = css + look;
test('reading text is Barlow from our own site, and headlines are still Anton', () => {
  assert.match(look, /--read: ?['"]?WRW Barlow/); assert.match(look, /--display: ?['"]?Anton/);
  const files = [...css.matchAll(/url\(["']?(\/_astro\/barlow[^"')]+)/g)].map((m) => m[1]);
  assert.equal(new Set(files).size, 8);
  for (const f of files) assert.ok(existsSync(`dist${f}`), f);
});
test('no style names an old reading font on its own', () => {
  assert.equal((all.match(/Verdana/g) ?? []).length, 1, 'only as the stand-in while Barlow loads'); assert.doesNotMatch(all, /\bInter\b/);
});
test('the main weight loads early, and Inter isn’t downloaded for nothing', () => {
  const html = readFileSync('dist/index.html', 'utf8'), early = html.match(/<link rel="preload" href="(\/_astro\/barlow-500[^"]+)" as="font" type="font\/woff2" crossorigin/)?.[1];
  assert.ok(early && existsSync(`dist${early}`)); assert.doesNotMatch(html, /family=Inter|&amp;family=Inter/); assert.match(html, /<link rel="preload" href="\/_astro\/anton\.[^"]+" as="font"/);
});
