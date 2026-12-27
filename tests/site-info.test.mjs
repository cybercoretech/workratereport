// The info pages say what the site really does. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DAY, call, db, env, now } from './helpers/forum-api.mjs';

const read = (p) => readFileSync(`dist/${p}/index.html`, 'utf8');
const words = (p) => read(p).split('<main')[1].split('</main>')[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('the privacy page names every outside company a page load reaches', () => {
  const hosts = [...new Set([...read('about').matchAll(/<link rel="(?:preconnect|stylesheet)" href="https:\/\/([^/"]+)/g)].map((m) => m[1]))].sort();
  assert.deepEqual(hosts, ['cybercoretech.github.io', 'fonts.googleapis.com', 'fonts.gstatic.com'], 'a new one? add it to the privacy page');
  assert.match(words('privacy'), /fonts from Google and color themes from GitHub/);
});
test('the sign-in counter never keeps a network address, and old counts go away', async () => {
  Object.assign(env, { GOOGLE_CLIENT_ID: 'x', GOOGLE_CLIENT_SECRET: 'y' });
  db.prepare("INSERT INTO rate_limits (bucket, window, count) VALUES ('auth:203.0.113.9', ?, 1), ('post:id-ann', 5, 1)").run(now() - 2 * DAY);
  const r = await call(null, 'google', 'GET', { headers: { 'cf-connecting-ip': '198.51.100.7' } });
  assert.equal(r.status, 302);
  const kept = db.prepare('SELECT bucket FROM rate_limits').all().map((x) => x.bucket);
  assert.equal(kept.length, 2);
  assert.ok(!kept.join().match(/198\.51|203\.0/) && kept.includes('post:id-ann'), kept.join());
  assert.match(words('privacy'), /sign-in attempts/);
});
test('the copyright page covers members’ pictures and says what a request needs', () => {
  const t = words('copyright');
  for (const w of ['Pictures from members', 'under penalty of perjury', 'by mistake', 'keeps posting', 'Our own work']) assert.ok(t.includes(w), w);
});
test('no credit repeats itself', () => {
  for (const f of readdirSync('src/data').filter((x) => x.endsWith('.json'))) assert.doesNotMatch(readFileSync(`src/data/${f}`, 'utf8'), /Unknown authorUnknown author/, f);
});
test('the contact page points helpers to the tryout', () => assert.match(read('contact').split('<main')[1], /href="\/join\/"/));

test('the privacy page says how visits are counted', () => {
  const html = readFileSync('dist/privacy/index.html', 'utf8');
  assert.match(html, /Counting visits\./);
  assert.match(html, /Cloudflare Web Analytics/);
  assert.match(html, /no cookies/);
});
