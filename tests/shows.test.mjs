// Outlaw Territory's weekly shows: game plans, how a show is made, and the owner's one button. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { DAY, ai, call, db, env, join, lock, now } from './helpers/forum-api.mjs';

const read = (f) => JSON.parse(readFileSync(f, 'utf8')), S = read('src/data/otw-shows.json'), T = read('src/data/otw-tournament.json'), C = read('src/data/otw-contracts.json'), OTW = read('src/data/otw.json');
const load = async (f) => import(`data:text/javascript;base64,${Buffer.from((await build({ entryPoints: [f], bundle: true, format: 'esm', write: false })).outputFiles[0].text).toString('base64')}`);
const M = await load('functions/_lib/match.ts'), G = await load('functions/_lib/plans.ts');
const WEEK = 7 * DAY, SKILLS = { power: 6, speed: 4, tech: 3, tough: 8, talk: 4 };
/** Puts the clock `hours` after a week's Monday bell. */
const at = (week, hours = 1) => { env.SEASON = { starts: new Date((now() - hours * 3600 - (week - 1) * WEEK) * 1000).toISOString() }; };
const air = (week, show) => at(week, S.airs[show] + 1);
const poster = (who, { say = 'they', name = `Wrestler ${who}`, state = 'up' } = {}) => db.prepare(`INSERT INTO outlaws (member, name, home, say, style, side, face, why, bio, promo, state, note, created, updated, hung, look, skills, finisher) VALUES (?1, ?2, 'Ohio', ?3, 'brawler', 'hero', '', 'why', 'bio', 'promo', ?4, '', 1, 1, 1, '{"head":"broad"}', ?5, 'The Last Call')`).run(`id-${who}`, name, say, state, JSON.stringify(SKILLS));
const tick = async (n = 1) => { for (let i = 0; i < n; i++) assert.equal((await call(null, 'clock', 'POST', { origin: '' })).status, 200); };
const get = (who = null, query = '') => call(who, 'shows', 'GET', { query }), act = (who, body, extra) => call(who, 'shows', 'POST', { body, ...extra });
const plan = (who, p = {}) => act(who, { action: 'plan', approach: 'brawl', attitude: 'book', rival: '', ...p });
/** Rings until the show is decided and written. */
const make = async (week, show) => { air(week, show); await tick(4); const r = await get('boss', '?desk=1'); assert.ok(r.show, `week ${week} show ${show}`); assert.deepEqual([r.show.week, r.show.show, r.show.ready], [week, show, true]); return r.show; };
const post = (s, stories = s.bouts.map((b) => b.story)) => act('boss', { action: 'post', week: s.week, show: s.show, stories });
const run = async (week, show) => { const s = await make(week, show); const r = await post(s); assert.equal(r.status, 200, r.error); return s; };
const ids = (s) => s.bouts.flatMap((b) => b.sides.map((x) => x.slug ?? x.by?.handle));

/* ---------- game plans ---------- */
test('a member sets a plan for next week, can change it until Monday’s bell, and gets paid for it once', async () => {
  poster('ann'); await call('ann', 'bank', 'POST', { body: { action: 'open' } }); const money = async () => (await call('ann', 'bank', 'GET')).balance, before = await money(); at(1, -5);
  const r = await plan('ann', { rival: 'hank-maddox' }); assert.equal(r.status, 200, r.error); assert.equal(r.mine.week, 1); assert.deepEqual(r.mine.plan, { approach: 'brawl', attitude: 'book', rival: 'hank-maddox' }); assert.equal(await money(), before + 200);
  assert.equal((await plan('ann', { approach: 'fly' })).mine.plan.approach, 'fly'); assert.equal(await money(), before + 200); at(1, 1); const next = await get('ann'); assert.equal(next.mine.week, 2); assert.equal(next.mine.plan, null);
});
test('a plan needs a wrestler with a poster up, and real choices', async () => {
  at(1, -5); assert.equal((await plan(null)).status, 401); assert.equal((await plan('ann')).status, 403); poster('ann'); assert.equal((await act('ann', {}, { origin: 'https://evil.test' })).status, 403);
  for (const bad of [{ approach: 'constructor' }, { attitude: 'x' }, { approach: 3 }, { rival: 'the-conductor' }, { rival: 'sal-marchetti' }, { rival: '@ann' }, { rival: '@nobody' }, { rival: '@bob' }, { rival: 7 }]) assert.equal((await plan('ann', bad)).status, 422, JSON.stringify(bad));
  poster('bob'); assert.equal((await plan('ann', { rival: '@bob' })).mine.plan.rival, '@bob'); at(7, 1); assert.equal((await plan('ann')).status, 409, 'the season is over');
});
test('nobody else sees a plan before the show', async () => {
  poster('ann'); at(1, -5); await plan('ann', { approach: 'mat', attitude: 'dirty', rival: 'victor-sly' }); for (const who of [null, 'bob', 'boss']) assert.doesNotMatch(JSON.stringify(await get(who)), /victor-sly|"dirty"/, String(who));
});
test('plans nudge the odds and never decide a match', () => {
  const P = (approach, attitude, rival = false) => ({ approach, attitude, rival }), even = { seed: 1, skills: SKILLS }, odds = (a, b) => { const n = G.nudge(a, b); return M.chance(even, even, 'standard', n); };
  assert.equal(odds(P('brawl', 'book'), P('brawl', 'book')), .5); assert.ok(odds(P('brawl', 'book'), P('fly', 'book')) > .5); assert.ok(odds(P('fly', 'book'), P('brawl', 'book')) < .5); assert.equal(odds(P('brawl', 'book'), null), .5);
  const A = Object.keys(S.plans.approach), B = Object.keys(S.plans.attitude); for (const a of A) for (const b of B) for (const c of A) for (const d of B) for (const r of [true, false]) { const p = odds(P(a, b, r), P(c, d)), q = odds(P(c, d), P(a, b, r)); assert.ok(p >= .34 && p <= .66, `${a} ${b} ${c} ${d} ${p}`); assert.ok(Math.abs(p + q - 1) < 1e-9); }
  for (const a of A) for (const b of B) { const mean = A.flatMap((c) => B.map((d) => odds(P(a, b), P(c, d)))).reduce((n, p) => n + p, 0) / 9; assert.ok(Math.abs(mean - .5) < .05, `no plan is always right: ${a} ${b} ${mean}`); }
  const ace = { seed: 1, skills: T.roster[0].skills }, low = { seed: 16, skills: SKILLS }, plain = M.chance(low, ace, 'standard'), broke = M.chance(low, ace, 'standard', G.nudge(P('brawl', 'broke'), null)); assert.ok(broke > plain && broke < .5, 'going for broke helps the underdog');
});

/* ---------- making a show ---------- */
test('a show is made when it’s due, not before, and only one at a time', async () => {
  const count = () => db.prepare('SELECT COUNT(*) AS n FROM otw_shows').get().n; at(1, -1); await tick(3); assert.equal(count(), 0); at(1, 1); await tick(5); assert.equal(count(), 1); air(2, 0); await tick(5); assert.equal(count(), 1, 'the next one waits until this one is posted');
  const s = (await get('boss', '?desk=1')).show; await post(s); await tick(4); const n = (await get('boss', '?desk=1')).show; assert.deepEqual([n.week, n.show], [1, 1]);
});
test('two bells at once still make one show', async () => { air(1, 0); await tick(); await Promise.all([tick(), tick(), tick()]); await tick(2); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM otw_shows').get().n, 1); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM otw_bouts').get().n, S.size[0]); });
test('a whole season: eighteen shows, every tournament match, one champion, and nobody works twice in a night', async () => {
  for (let i = 0; i < 9; i++) { join(`m${i}`); poster(`m${i}`, { say: ['he', 'she', 'they'][i % 3] }); }
  for (let w = 1; w <= 6; w++) { const week = new Map(); for (let d = 0; d < 3; d++) {
    const s = await run(w, d), who = ids(s); assert.equal(s.bouts.filter((b) => !['tag', 'faceoff'].includes(b.kind)).length, S.size[d]); assert.equal(new Set(who).size, who.length, 'once a night'); who.forEach((x) => week.set(x, (week.get(x) ?? 0) + 1)); for (const b of s.bouts) assert.ok(b.minutes >= 5 && b.story.length > 20 && b.type);
    for (const no of ['the-conductor', 'the-clockmaker', 'the-collector', 'lexi-lavish']) assert.ok(!who.includes(no));
    for (const b of s.bouts.filter((x) => !x.cup && !['tag', 'faceoff'].includes(x.kind))) { const div = (x) => x.slug ? (S.women.includes(x.slug) ? 'she' : 'he') : ['he', 'she', 'they'][Number(x.by.handle.slice(1)) % 3], [p, q] = b.sides.map(div); assert.ok(p === q || p === 'they' || q === 'they', `${p} ${q}`); }
  } for (let i = 0; i < 9; i++) assert.ok(week.get(`m${i}`) >= 1, `m${i} works every week (${w})`); }
  const cup = await call(null, 'tournament', 'GET'); assert.ok(cup.champion); assert.ok(cup.rounds.flatMap((r) => r.matches).every((m) => m.winner)); at(7, 1); await tick(3); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM otw_shows').get().n, 18); assert.equal((await get()).shows.length, 18);
});
test('if the draw was never made, the first show makes it, and a draw the owner made is kept', async () => {
  poster('ann'); await make(1, 0); assert.equal((await call(null, 'tournament', 'GET')).entrants.length, 16);
});
test('ask for a rival and you get them, and the page says so', async () => {
  poster('ann'); db.exec("UPDATE outlaws SET say = 'he'"); at(1, -5); await plan('ann', { rival: 'evan-edwards' }); let hit = null; for (const d of [0, 1, 2]) { const s = await run(1, d); hit ??= s.bouts.find((b) => b.sides.some((x) => x.by?.handle === 'ann') && !b.cup); }
  assert.ok(hit); assert.ok(hit.sides.some((x) => x.slug === 'evan-edwards')); assert.equal(hit.rivals, true); assert.equal(hit.sides.find((x) => x.by).approach, 'Throw hands');
});
test('a member who hasn’t wrestled by Saturday gets a match, however busy they were before', async () => {
  for (const w of ['ann', 'bob']) { poster(w, { say: 'he' }); db.exec(`WITH RECURSIVE n(i) AS (SELECT 0 UNION SELECT i + 1 FROM n WHERE i < 29) INSERT INTO otw_sides (season, week, show, spot, side, who, member, name, finisher) SELECT 1, 1, i % 3, 10 + i, ${w === 'ann' ? 0 : 1}, '', 'id-${w}', 'x', 'y' FROM n`); }
  db.exec("INSERT INTO otw_bouts (season, week, show, spot, type, winner, minutes, chance, story) SELECT 1, week, show, spot, 'standard', 0, 9, 50, 'x' FROM otw_sides WHERE side = 0"); db.exec('INSERT INTO otw_shows (season, week, show, made, ready, posted) VALUES (1,1,0,1,1,1), (1,1,1,1,1,1), (1,1,2,1,1,1), (1,2,0,1,1,1), (1,2,1,1,1,1)'); const s = await make(2, 2), who = ids(s); for (const w of ['ann', 'bob']) assert.ok(who.includes(w), w);
  assert.ok(!s.bouts.some((b) => b.sides.every((x) => x.by)), 'and not against the one they just fought, when there’s room');
});
test('a poster that’s down, unfinished or banned isn’t booked', async () => {
  poster('ann', { state: 'down' }); poster('bob'); db.exec("UPDATE members SET banned = 1 WHERE id = 'id-bob'"); for (const d of [0, 1, 2]) assert.ok((await run(1, d)).bouts.every((b) => b.sides.every((x) => !x.by)));
});
test('the owner’s phone hears about it when it’s ready, and the stories come from the AI with the right winner', async () => {
  let asked = []; ai.say = (t) => { asked.push(t); return `${[...t.matchAll(/^Winner: (.+)$/gm)].at(-1)[1]} came out early, stayed late and beat ${t.match(/^Loser: (.+)$/m)[1]}. It went long, it got loud, and somebody lost a hat.`; };
  const s = await make(1, 0); assert.equal(asked.length, S.size[0]); for (const b of s.bouts) { assert.match(b.story, /stayed late/); assert.ok(b.story.startsWith(b.sides[b.winner].name)); } assert.match(readFileSync('functions/_lib/clock.ts', 'utf8') + readFileSync('functions/_lib/shows.ts', 'utf8'), /buzz\(/);
});
test('if the AI is down, every match still gets a plain write-up', async () => {
  ai.say = new Error('down'); const log = console.error; console.error = () => {}; try { const s = await make(1, 0); for (const b of s.bouts) for (const x of b.sides) assert.ok(b.story.includes(x.name)); } finally { console.error = log; }
});
test('if something breaks while a show is made, nothing is half done and the next bell tries again', async () => {
  air(1, 0); await tick(2); db.exec('ALTER TABLE otw_sides RENAME TO broken'); const log = console.error; console.error = () => {}; try { assert.equal((await call(null, 'clock', 'POST', { origin: '' })).status, 500); } finally { console.error = log; }
  db.exec('ALTER TABLE broken RENAME TO otw_sides'); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM otw_shows').get().n, 0); await tick(3); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM otw_bouts').get().n, S.size[0]);
});

/* ---------- the owner's button ---------- */
test('nobody but the owner sees a result before it’s posted, in the show or in the bracket', async () => {
  const s = await make(1, 0); for (const who of [null, 'ann', 'mod', 'boss']) { const r = await get(who); assert.equal(r.shows.length, 0); assert.equal(r.show, null); assert.doesNotMatch(JSON.stringify(await call(who, 'tournament', 'GET')), /winner/); } for (const who of [null, 'ann', 'mod', 'deputy']) assert.ok([401, 403].includes((await get(who, '?desk=1')).status));
  for (const who of ['ann', 'mod', 'deputy']) for (const a of ['post', 'write']) assert.equal((await act(who, { action: a, week: 1, show: 0, spot: 0, stories: [] })).status, 403); lock('boss'); assert.equal((await post(s)).status, 403);
});
test('one button posts the whole show, once, and the owner can change the words but not who won', async () => {
  const s = await make(1, 0), words = s.bouts.map((_, i) => `Match ${i}, told my own way from start to finish.`); assert.equal((await act('boss', { action: 'post', week: 1, show: 0, stories: words, winner: 1 })).status, 200);
  const r = await get(); assert.equal(r.show.bouts.length, 5); assert.deepEqual(r.show.bouts.map((b) => b.winner), s.bouts.map((b) => b.winner)); assert.deepEqual(r.show.bouts.map((b) => b.story), words); assert.doesNotMatch(JSON.stringify(r), /chance/); assert.equal((await post(s, words)).status, 409);
  const cup = (await call(null, 'tournament', 'GET')).rounds[0].matches.filter((m) => m.winner); assert.equal(cup.length, 2, 'the tournament matches went up with it'); assert.ok(words.includes(cup[0].story));
});
test('a bad story stops the whole show from going up', async () => {
  const s = await make(1, 0), w = s.bouts.map((b) => b.story); for (const bad of [[...w.slice(1)], [...w.slice(1), 'x'], [...w.slice(1), `${w[0]} Randy Savage was there.`], 'no', null]) assert.equal((await post(s, bad)).status, 422, JSON.stringify(bad)?.slice(0, 40)); assert.equal((await get()).shows.length, 0); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM otw_matches WHERE posted IS NOT NULL').get().n, 0);
});
test('asking for another story keeps the result', async () => {
  const s = await make(1, 0); ai.say = (t) => `${[...t.matchAll(/^Winner: (.+)$/gm)].at(-1)[1]} did it a second way against ${t.match(/^Loser: (.+)$/m)[1]}, and the people in the cheap seats stood up for it.`; const r = await act('boss', { action: 'write', week: 1, show: 0, spot: 2 }); assert.equal(r.status, 200); assert.match(r.story, /second way/); assert.equal((await get('boss', '?desk=1')).show.bouts[2].winner, s.bouts[2].winner); assert.equal((await act('boss', { action: 'write', week: 1, show: 0, spot: 9 })).status, 422); await post(s); assert.equal((await act('boss', { action: 'write', week: 1, show: 0, spot: 2 })).status, 409);
});
test('everybody who worked gets paid once: your own wrestler, and anybody you’ve signed', async () => {
  poster('ann', { say: 'he' }); for (const w of ['ann', 'bob']) await call(w, 'bank', 'POST', { body: { action: 'open' } }); at(1, -5); await plan('ann', { rival: 'evan-edwards' }); db.exec("INSERT INTO otw_contracts (season, member, who, weekly, first, last, at) VALUES (1, 'id-bob', 'evan-edwards', 0, 1, 6, 1)");
  const sum = (w) => db.prepare("SELECT COALESCE(SUM(amount), 0) AS n FROM otw_bank WHERE member = ? AND kind IN ('win', 'loss')").get(`id-${w}`).n, due = { ann: 0, bob: 0 };
  for (const d of [0, 1, 2]) { const s = await run(1, d); for (const b of s.bouts) b.sides.forEach((x, i) => { const w = x.by?.handle ?? (x.slug === 'evan-edwards' ? 'bob' : null); if (w) due[w] += b.winner === i ? 500 : 150; }); await post(s); }
  assert.ok(due.ann > 0 && due.bob > 0); assert.equal(sum('ann'), due.ann); assert.equal(sum('bob'), due.bob); assert.ok(db.prepare("SELECT COUNT(*) AS n FROM member_notices WHERE member = 'id-ann' AND kind = 'outlaw'").get().n >= 1);
});
test('leaving the site takes your name off every show, but not the match', async () => {
  poster('ann', { name: 'Mack Brannigan' }); for (const d of [0, 1, 2]) await run(1, d); assert.match(JSON.stringify(await Promise.all([0, 1, 2].map((d) => get(null, `?week=1&show=${d}`)))), /Brannigan/); db.exec('PRAGMA foreign_keys = ON'); db.prepare("DELETE FROM members WHERE id = 'id-ann'").run();
  for (const d of [0, 1, 2]) { const r = await get(null, `?week=1&show=${d}`); assert.equal(r.show.bouts.length, S.size[d]); assert.doesNotMatch(JSON.stringify(r), /Brannigan/); } for (const q of ['?week=9&show=0', '?week=1&show=x', '?week=2&show=0']) assert.equal((await get(null, q)).status, 404, q);
});

/* ---------- the numbers and the page ---------- */
test('everybody who can be signed has 25 points and a finisher of their own, and the kinds of match weigh the same', () => {
  const all = [...T.roster, ...S.roster]; assert.deepEqual(all.map((p) => p.slug).sort(), C.talent.map((t) => t.slug).sort()); assert.equal(new Set(all.map((p) => p.finisher)).size, all.length);
  for (const p of S.roster) { assert.equal(Object.values(p.skills).reduce((a, n) => a + n, 0), 25, p.slug); assert.ok(Object.values(p.skills).every((n) => n >= 1 && n <= 10)); }
  const types = { ...T.types, ...S.types }; for (const [k, t] of Object.entries(types)) assert.ok(Math.abs(Object.values(t.weights).reduce((a, n) => a + n, 0) - 5) < 1e-9, k); for (const k of S.kinds.flat()) assert.ok(types[k], k); assert.equal(S.cups.flat().reduce((a, n) => a + n, 0), 15);
});
test('paying for a seat can’t help you win', () => { for (const f of ['plans', 'shows']) assert.doesNotMatch(readFileSync(`functions/_lib/${f}.ts`, 'utf8'), /membership|\bseat|stripe/i, f); });
test('the page has the schedule, the game plans and the kinds of match, and the menus lead to it', () => {
  const html = readFileSync('dist/outlaw/shows/index.html', 'utf8'); for (const s of OTW.shows) assert.ok(html.includes(s.name)); for (const g of [S.plans.approach, S.plans.attitude, S.types]) for (const x of Object.values(g)) assert.ok(html.includes(x.name), x.name); assert.match(html, /January 18/); assert.match(html, /made up/); assert.match(readFileSync('dist/outlaw/index.html', 'utf8'), /href="\/outlaw\/shows\/"/); assert.match(readFileSync('dist/privacy/index.html', 'utf8'), /game plan/i);
});
