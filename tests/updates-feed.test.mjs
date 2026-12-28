// The feed the Discord bot reads: /api/v1/updates. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { build } from 'esbuild';
import champions from '../src/data/champions.json' with { type: 'json' };
import happening from '../src/data/happening.json' with { type: 'json' };

const built = () => JSON.parse(readFileSync('dist/data/updates.json', 'utf8'));
const LISTS = ['news', 'results', 'shows', 'championships', 'rumors'];

test('every title names its champions, the way people write them', () => {
  const list = built().championships;
  assert.equal(list.length, champions.titles.length);
  list.forEach((t, i) => {
    const raw = champions.titles[i];
    assert.equal(t.champions.length, raw.holders.length + (raw.also?.length ?? 0), t.title);
    for (const n of t.champions) assert.ok(n && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(n), `${t.title}: ${n}`);
  });
  const tna = champions.titles.find((t) => t.title === 'TNA World Champion');
  assert.deepEqual(list.find((t) => t.title === 'TNA World Champion').champions.slice(-1), tna.also?.slice(-1) ?? list.find((t) => t.title === 'TNA World Champion').champions.slice(-1));
});
test('every item links to a page, and a spot on it, that exists', () => {
  const d = built();
  for (const k of LISTS) for (const x of d[k]) {
    const u = new URL(x.url); assert.equal(u.origin, 'https://workratereport.com', x.url);
    const file = `dist${u.pathname}index.html`; assert.ok(existsSync(file), x.url);
    if (u.hash) assert.ok(readFileSync(file, 'utf8').includes(`id="${u.hash.slice(1)}"`), x.url);
  }
  assert.equal(d.news[0].url, `https://workratereport.com/now/${happening.news[0].id}/`);
});
test('shows follow the site’s rule: in date order, one per company and day unless we wrote both', () => {
  const { shows } = built(), hand = new Set(happening.shows.map((s) => s.id));
  assert.deepEqual(shows.map((s) => s.date), shows.map((s) => s.date).toSorted());
  for (const s of shows.filter((s) => !hand.has(s.id))) assert.equal(shows.filter((x) => x.promotion === s.promotion && x.date === s.date).length, 1, s.name);
});
test('every item has its own id, and rumors say they’re unconfirmed', () => {
  const d = built();
  for (const k of LISTS.filter((k) => k !== 'championships')) assert.equal(new Set(d[k].map((x) => x.id)).size, d[k].length, k);
  assert.equal(new Set(d.championships.map((t) => `${t.promotion}:${t.title}`)).size, d.championships.length);
  assert.ok(d.rumors.every((r) => r.status === 'UNCONFIRMED'));
});
test('the address serves that file, to anyone, for five minutes at a time', async () => {
  const out = await build({ entryPoints: ['functions/api/v1/updates.ts'], bundle: true, format: 'esm', write: false, logLevel: 'error' });
  const { onRequestGet } = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
  const get = (ASSETS) => onRequestGet({ request: new Request('https://site.test/api/v1/updates/'), env: { ASSETS } });
  const r = await get({ fetch: async (u) => (new URL(u).pathname === '/data/updates.json' ? new Response(readFileSync('dist/data/updates.json')) : new Response('', { status: 404 })) });
  assert.equal(r.status, 200); assert.equal((await r.json()).ok, true);
  assert.match(r.headers.get('content-type'), /json/); assert.match(r.headers.get('cache-control'), /max-age=300/); assert.equal(r.headers.get('access-control-allow-origin'), '*');
  const bad = await get({ fetch: async () => new Response('', { status: 404 }) });
  assert.equal(bad.status, 503); assert.equal((await bad.json()).ok, false); assert.doesNotMatch(bad.headers.get('cache-control') ?? '', /max-age=300/);
});
