// Darkstar's rating stands by itself and can earn the Purple Star. Fans keep their own average. Other sites are quoted, by hand, with a link.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { build } from 'esbuild';
import { call, db } from './helpers/forum-api.mjs';
const ID = 'flair-steamboat', rate = (who, rating) => call(who, 'ratings', 'PUT', { params: { match: ID }, body: { rating } }), see = (who) => call(who, 'ratings', 'GET', { params: { match: ID } });
const out = await build({ entryPoints: ['functions/_lib/content.ts'], bundle: true, format: 'esm', write: false, logLevel: 'error' });
const { validateMatch, matchFile } = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');

test('Darkstar’s rating shows by itself and stays out of the fan average', async () => {
  await rate('ann', 4); await rate('bob', 3);
  const r = await rate('boss', 4.89);
  assert.deepEqual([r.status, r.count, r.average, r.isOwner, r.mine], [200, 2, 3.5, true, 4.89]);
  const v = await see(null);
  assert.deepEqual([v.count, v.average, v.isOwner, v.mine, v.owner], [2, 3.5, false, null, 4.89]);
});
test('only Darkstar goes past five, and six is the ceiling', async () => {
  assert.equal((await rate('boss', 5.37)).owner, 5.37);
  assert.equal((await rate('boss', 6)).owner, 6);
  for (const bad of [6.01, 5.371, -1]) assert.equal((await rate('boss', bad)).status, 422, String(bad));
  for (const who of ['ann', 'mod', 'deputy']) for (const bad of [5.25, 4.89]) assert.equal((await rate(who, bad)).status, 422, `${who} ${bad}`);
});
test('taking Darkstar’s rating off leaves the fans’ alone', async () => {
  await rate('ann', 4); await rate('boss', 5.5);
  const r = await call('boss', 'ratings', 'DELETE', { params: { match: ID } });
  assert.deepEqual([r.owner, r.count, r.average, r.mine], [null, 1, 4, null]);
});
test('match pages show Darkstar, then Meltzer with the other sites, then the fans', () => {
  const h = page('/matches/2026-08-30-ospreay-omega-all-in/');
  assert.match(h, /<th scope="col">Darkstar<\/th><th scope="col">Dave Meltzer and other sites<\/th><th scope="col">Fans<\/th>/);
  assert.match(h, /data-owner-rating/);
  assert.match(h, /<a href="https:\/\/bleacherreport\.com\/articles\/25494541[^"]*"[^>]*>Bleacher Report<\/a>[\s\S]{0,40}<b>A\+<\/b>/);
  assert.match(h, /data-stand/);
  assert.ok(!/My rating|who="Mine"|>Mine</.test(h));
});
test('the Purple Star is explained on How we rate', () => assert.match(page('/ratings/'), /Purple Star[\s\S]*star-purple/));

const cat = { wrestlers: ['ric-flair'], promotions: ['nwa'], dna: [] }, base = { title: 'A vs. B', date: '1989-01-01', promotion: 'nwa', event: 'E', wrestlers: ['ric-flair'], era: 'classic', type: 'singles' };
const other = (site, score, url) => validateMatch({ ...base, other_ratings: [{ site, score, url }] }, cat);
test('the desk takes each site’s own kind of score, with a link to that site', () => {
  for (const [s, v, u] of [['cagematch', '9.42', 'https://www.cagematch.net/?id=111&nr=1'], ['411mania', '4.5', 'https://411mania.com/x/'], ['bleacher-report', 'A+', 'https://bleacherreport.com/x'], ['cbs-sports', 'B-', 'https://www.cbssports.com/x'], ['cultaholic', 'D', 'https://www.cultaholic.com/x']]) {
    const r = other(s, v, u); assert.deepEqual(r.errors, [], s); assert.deepEqual(r.data.other_ratings, [{ site: s, score: v, url: u }]);
  }
  for (const [s, v, u] of [['cagematch', '10.5', 'https://www.cagematch.net/x'], ['cagematch', 'A', 'https://www.cagematch.net/x'], ['411mania', '4.3', 'https://411mania.com/x'], ['bleacher-report', '5', 'https://bleacherreport.com/x'], ['bleacher-report', 'A', 'https://bleacherreport.com.evil.test/x'], ['cbs-sports', 'A', 'javascript:alert(1)'], ['cbs-sports', 'A', ''], ['nobody', 'A', 'https://x.test/']]) assert.ok(other(s, v, u).errors.length, `${s} ${v} ${u}`);
});
test('publishing from the desk keeps other ratings, critics’ picks and the video note', () => {
  const picks = [{ who: 'A Critic', note: 'No. 1', url: 'https://x.test/a' }];
  const { data, errors } = validateMatch({ ...base, my_rating: 5.37, picked_by: picks, video_note: 'Highlights', other_ratings: [{ site: 'cbs-sports', score: 'A', url: 'https://www.cbssports.com/x' }] }, cat);
  assert.deepEqual(errors, []);
  const f = matchFile(data, 'Hi');
  for (const x of ['my_rating: 5.37', `picked_by: ${JSON.stringify(picks)}`, 'video_note: "Highlights"', 'other_ratings: [{"site":"cbs-sports"']) assert.ok(f.includes(x), x);
  assert.ok(validateMatch({ ...base, my_rating: 6.01 }, cat).errors.length);
});

test('the lists can ask for every rating of Darkstar’s at once, and get nobody else’s', async () => {
  await rate('ann', 4); assert.deepEqual((await call(null, 'darkstar', 'GET')).mine, {});
  await rate('boss', 5.82); assert.deepEqual((await call(null, 'darkstar', 'GET')).mine, { [ID]: 5.82 });
  await call('boss', 'ratings', 'DELETE', { params: { match: ID } }); assert.deepEqual((await call(null, 'darkstar', 'GET')).mine, {});
});
test('every match row has a place for Darkstar’s rating next to Meltzer’s, long lists and short ones', () => {
  for (const p of ['/matches/', '/matches/all/', '/matches/top-rated/', '/me-vs-meltzer/']) {
    const rows = page(p).match(/<tr[^>]*>(?:(?!<\/tr>)[\s\S])*?href="\/matches\/\d{4}[\s\S]*?<\/tr>/g); assert.ok(rows.length, p);
    for (const r of rows) { assert.match(r, /<div data-mine="[a-z0-9-]+"/, p); assert.match(r, /<span data-mine-text="[a-z0-9-]+"/, p); }
  }
  const row = page('/matches/all/').match(/<div data-mine="2017-01-04-okada-omega-wk11"[\s\S]*?<\/td>/)[0];
  assert.match(row, /Meltzer/);
});
test('Me vs. Meltzer sorts by who rated it higher, and a quarter star apart is agreeing', () => {
  const c = vm.createContext({}); vm.runInContext(readFileSync('public/js/versus.js', 'utf8'), c);
  const r = c.WRVersus.split([{ id: 'a', mine: 4.95, dave: 5 }, { id: 'b', mine: 5.82, dave: 5 }, { id: 'c', mine: 4, dave: 5 }, { id: 'd', mine: null, dave: 5 }, { id: 'e', mine: 6, dave: 5 }]);
  assert.deepEqual(['higher', 'lower', 'agree', 'waiting'].map((k) => r[k].map((x) => x.id).join('')), ['eb', 'c', 'a', 'd']);
  assert.equal(r.score.join('|'), '4|1|2|1|+0.19'); assert.equal(c.WRVersus.split([]).score.join('|'), '0|0|0|0|—');
});
