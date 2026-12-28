// The promises on the privacy and security pages, checked against the site itself. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { build } from 'esbuild';
import { db, env } from './helpers/forum-api.mjs';

const page = (p) => readFileSync(`dist/${p}/index.html`, 'utf8');
const words = (p) => page(p).split('<main')[1].split('</main>')[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('every font comes from our own site', () => {
  for (const p of ['about', 'forum', 'tributes']) if (existsSync(`dist/${p}/index.html`)) assert.doesNotMatch(page(p), /fonts\.(googleapis|gstatic)\.com/, p);
  const css = readdirSync('dist/_astro').filter((f) => f.endsWith('.css')).map((f) => readFileSync(`dist/_astro/${f}`, 'utf8')).join('');
  for (const f of ['Anton', 'JetBrains Mono', 'Source Serif 4']) assert.match(css, new RegExp(`@font-face\\s*\\{[^}]*font-family:\\s*["']?${f}`), f);
  assert.doesNotMatch(css, /url\(["']?https?:/);
  assert.doesNotMatch(words('privacy'), /fonts from Google/);
  for (const f of ['anton', 'jetbrains-mono', 'source-serif-4']) assert.match(readFileSync(`src/fonts/OFL-${f}.txt`, 'utf8'), /SIL OPEN FONT LICENSE/i, f);
});
test('failed desk logins are counted without keeping the network address', async () => {
  const out = await build({ entryPoints: ['functions/api/desk/login.ts'], bundle: true, format: 'esm', platform: 'neutral', write: false });
  const { onRequestPost } = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
  db.exec('CREATE TABLE IF NOT EXISTS desk_login_attempts (ip TEXT NOT NULL, at INTEGER NOT NULL, ok INTEGER NOT NULL)');
  const go = (ip) => onRequestPost({ env, request: new Request('https://workratereport.com/api/desk/login', { method: 'POST', headers: { 'cf-connecting-ip': ip }, body: JSON.stringify({ password: '' }) }) });
  for (let i = 0; i < 5; i++) assert.equal((await go('198.51.100.7')).status, 401);
  assert.equal((await go('198.51.100.7')).status, 429, 'five misses and that address waits');
  assert.equal((await go('198.51.100.8')).status, 401, 'somebody else doesn’t');
  const kept = db.prepare('SELECT ip FROM desk_login_attempts').all().map((r) => r.ip);
  assert.equal(new Set(kept).size, 2); for (const k of kept) { assert.doesNotMatch(k, /198\.51/); assert.match(k, /^[\w+/=-]{40,}$/); }
});
test('security.txt tells people where to report, and is never out of date', () => {
  const t = readFileSync('dist/.well-known/security.txt', 'utf8'), at = (k) => [...t.matchAll(new RegExp(`^${k}: (.+)$`, 'gm'))].map((m) => m[1]);
  assert.deepEqual(at('Contact'), ['https://workratereport.com/contact/#security', 'mailto:security@workratereport.com']);
  assert.deepEqual(at('Canonical'), ['https://workratereport.com/.well-known/security.txt']); assert.deepEqual(at('Policy'), ['https://workratereport.com/security/']);
  const days = (Date.parse(at('Expires')[0]) - Date.now()) / 864e5; assert.ok(days > 30 && days < 365, `${days} days left`);
});
test('the report page says how, and promises nothing we can’t keep', () => {
  assert.match(page('security'), /href="\/contact\/#security"/); assert.match(words('security'), /security@workratereport\.com/);
  assert.doesNotMatch(words('security'), /bounty|reward|within \d+ (hours|days)/i);
  assert.match(page('about'), /<footer[\s\S]*href="\/security\/"/); assert.match(readFileSync('SECURITY.md', 'utf8'), /workratereport\.com\/security\//);
});
test('the code is MIT, and the license says what isn’t', () => {
  assert.match(readFileSync('LICENSE', 'utf8'), /^MIT License/); assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).license, 'MIT');
  const r = readFileSync('README.md', 'utf8').split('## ⚖️ License')[1] ?? ''; for (const w of ['name', 'logo', 'belts', 'characters', 'writing', 'photos', 'fonts']) assert.ok(r.includes(w), w);
});
test('the working notes stay off GitHub', () => {
  assert.equal(execFileSync('git', ['ls-files', 'AGENT_HANDOFF.md'], { encoding: 'utf8' }), ''); assert.match(readFileSync('.gitignore', 'utf8'), /^AGENT_HANDOFF\.md$/m);
  assert.equal(spawnSync('git', ['grep', '-l', 'AGENT_HANDOFF', '--', ':!.gitignore', ':!tests'], { encoding: 'utf8' }).stdout, '');
});
