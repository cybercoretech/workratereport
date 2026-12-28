// Each page gives the right @workratereport.com address. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
const read = (f) => readFileSync(`dist/${f}`, 'utf8');
const main = (f) => read(f).split('<main')[1].split('</main>')[0];
const mails = (h) => [...new Set([...h.matchAll(/mailto:([^"?]+)/g)].map((m) => m[1].replace('@workratereport.com', '')))].sort();

test('the old address is gone from every page', () => {
  const old = readdirSync('dist', { recursive: true }).filter((f) => f.endsWith('.html') && read(f).includes('info@cybercoretech.net'));
  assert.deepEqual(old, []);
});
test('each page points to the address for the job', () => {
  assert.deepEqual(mails(main('contact/index.html')), ['about', 'admin', 'contact', 'copyright', 'darkstar', 'development', 'mods', 'press', 'privacy', 'security', 'support']);
  assert.deepEqual(mails(main('copyright/index.html')), ['copyright']);
  assert.deepEqual(mails(main('credits/index.html')), ['copyright']);
  assert.deepEqual(mails(main('privacy/index.html')), ['support']);
  assert.deepEqual(mails(main('forum/rules/index.html')), ['mods']);
  assert.deepEqual(mails(read('index.html').split('<footer')[1]), ['contact']);
});
test('the admin address is only on the contact page (owner’s decision, 2026-12-27)', () => {
  for (const f of ['index.html', 'privacy/index.html', 'about/index.html']) assert.doesNotMatch(read(f), /admin@workratereport/, f);
});
