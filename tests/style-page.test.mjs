// The style page: every shared part in one place, for the owner only. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { build } from 'esbuild';
import { env, SITE } from './helpers/forum-api.mjs';
import look from '../src/look.json' with { type: 'json' };
import board from '../functions/_lib/board.json' with { type: 'json' };
import otw from '../src/data/otw.json' with { type: 'json' };

const html = () => readFileSync('dist/style/index.html', 'utf8');
const main = () => html().split('<main')[1].split('</main>')[0];
const gate = async () => {
  const out = await build({ entryPoints: ['functions/style/[[path]].ts'], bundle: true, format: 'esm', platform: 'neutral', mainFields: ['browser', 'module', 'main'], write: false, logLevel: 'error' });
  return import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
};
/** The site's files: the style page is there, anything else is the "not found" page. */
const files = { fetch: async (u) => { const p = new URL(u.url ?? u).pathname; return p === '/style/' ? new Response('THE STYLE PAGE') : new Response('not found page', { status: 404 }); } };
const open = async (who, { method = 'GET', path = '/style/' } = {}) => {
  const { onRequest } = await gate();
  const r = await onRequest({ request: new Request(SITE + path, { method, headers: who ? { cookie: `wr_member=token-${who}` } : {} }), env: { ...env, ASSETS: files } });
  return { status: r.status, text: await r.text(), cache: r.headers.get('cache-control'), robots: r.headers.get('x-robots-tag') };
};

test('only the owner can open it; everyone else gets the normal "not found" page', async () => {
  for (const who of [null, 'nobody', 'ann', 'mod', 'deputy']) {
    const r = await open(who); assert.deepEqual([r.status, r.text], [404, 'not found page'], String(who));
  }
  const r = await open('boss');
  assert.deepEqual([r.status, r.text], [200, 'THE STYLE PAGE']);
  assert.match(r.cache, /private.*no-store/); assert.match(r.robots, /noindex/);
});
test('no other address or kind of request gets around that', async () => {
  for (const path of ['/style', '/style/index.html', '/style/x/', '/style/?a=1']) for (const method of ['GET', 'HEAD', 'POST']) assert.equal((await open('ann', { path, method })).status, 404, `${method} ${path}`);
});
test('if the member list can’t be read, it stays shut', async () => {
  const { onRequest } = await gate();
  const r = await onRequest({ request: new Request(`${SITE}/style/`, { headers: { cookie: 'wr_member=token-boss' } }), env: { ...env, ASSETS: files, DB: { prepare() { throw new Error('down'); } } } });
  assert.equal(r.status, 404);
});
test('nothing on the public site points to it', () => {
  assert.match(html(), /name="robots" content="noindex/);
  assert.ok(!readFileSync('dist/sitemap-pages.xml', 'utf8').includes('/style/'));
  for (const f of readdirSync('dist', { recursive: true }).filter((f) => f.endsWith('.html') && !f.startsWith('style/') && !f.startsWith('pagefind'))) assert.ok(!readFileSync(`dist/${f}`, 'utf8').includes('href="/style/"'), f);
  assert.doesNotMatch(readFileSync('dist/robots.txt', 'utf8'), /style/);
});
test('it shows every colour, scene, belt and avatar we have', () => {
  const h = main();
  for (const s of Object.values(look.background.scenes)) assert.ok(h.includes(s.header), s.header);
  for (const t of board.titles) assert.ok(h.includes(`/board/belts/${t.slug}.webp`), t.slug);
  for (const t of otw.titles) assert.ok(h.includes(`/outlaw/belts/`) && h.includes(t.name.replaceAll('&', '&amp;')), t.slug);
  for (const f of readdirSync('public/sections').filter((f) => f.endsWith('.webp'))) assert.ok(h.includes(`/sections/${f}`), f);
  for (const v of ['--accent', '--plate', '--b-row', '--b-head', '--b-tab', '--text', '--soft', '--line']) assert.ok(h.includes(`data-swatch="${v}"`), v);
});
test('every part says where to change it, and that file exists', () => {
  const parts = main().split('class="p-block sp-part"').slice(1);
  assert.ok(parts.length >= 12, `${parts.length} parts`);
  for (const p of parts) {
    const named = [...p.split('class="sp-from"')[1].split('</p>')[0].matchAll(/<code>([^<]+)<\/code>/g)].map((m) => m[1]);
    assert.ok(named.length, p.slice(0, 80)); for (const f of named) assert.ok(existsSync(f), f);
  }
});
test('the owner’s control page links to it, and only the owner’s', () => {
  assert.match(readFileSync('public/js/staff.js', 'utf8'), /\$\{owner \? '[^']*<a [^>]*href="\/style\/"/);
});
test('a button that can’t be pressed looks that way, everywhere', () => {
  assert.match(readFileSync('src/styles/global.css', 'utf8'), /\.btn:disabled \{[^}]*opacity: \.\d+[^}]*cursor: not-allowed/);
});
