// The OTW Heavyweight Title Tournament: the draw, how matches are decided, and the owner's one button. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { ai, call, db, env, join, lock, now } from './helpers/forum-api.mjs';

const T = JSON.parse(readFileSync('src/data/otw-tournament.json', 'utf8')), out = await build({ entryPoints: ['functions/_lib/match.ts'], bundle: true, format: 'esm', write: false }), M = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
const SK = (power, speed, tech, tough, talk) => ({ power, speed, tech, tough, talk }), LOOK = { head: 'broad', hair: 'mullet' };
const poster = (who, { state = 'up', skills = SK(6, 4, 3, 8, 4), name = `Wrestler ${who}`, look = LOOK } = {}) => db.prepare(`INSERT INTO outlaws (member, name, home, say, style, side, face, why, bio, promo, state, note, created, updated, hung, look, skills, finisher) VALUES (?1, ?2, 'Ohio', 'they', 'brawler', 'hero', '', 'why', 'bio', 'promo', ?3, '', 1, 1, 1, ?4, ?5, 'The Last Call')`).run(`id-${who}`, name, state, look ? JSON.stringify(look) : '', skills ? JSON.stringify(skills) : '');
const get = (who = null, desk = false) => call(who, 'tournament', 'GET', { query: desk ? '?desk=1' : '' }), act = (action, body = {}, who = 'boss') => call(who, 'tournament', 'POST', { body: { action, ...body } });
const STORY = 'It went long, it got loud, and somebody in the third row lost a hat. By the end nobody could say they were cheated.';
const draw = async () => { const r = await act('draw'); assert.equal(r.status, 200, r.error); return r; };
const play = async (round, spot) => { const r = await act('run', { round, spot }); assert.equal(r.status, 200, r.error); return r.match; };
const post = (round, spot, story = STORY) => act('post', { round, spot, story });

/* ---------- the draw ---------- */
test('our eight are seeded one to eight, and the roster fills any spots members leave open', async () => {
  poster('ann'); await draw(); const { entrants: e } = await get(); assert.equal(e.length, 16); assert.deepEqual(e.slice(0, 8).map((x) => x.slug), T.roster.slice(0, 8).map((x) => x.slug)); assert.equal(e.filter((x) => x.by).length, 1); assert.ok(e.find((x) => x.by).seed >= 9); assert.equal(e.filter((x) => x.slug).length, 15); assert.equal(new Set(e.map((x) => x.name)).size, 16);
});
test('with more than eight members only eight get in, and only wrestlers whose posters are up and finished', async () => {
  for (let i = 0; i < 12; i++) { join(`m${i}`); poster(`m${i}`); } poster('ann', { state: 'waiting' }); poster('bob', { skills: null }); poster('boss'); join('gone'); poster('gone'); db.prepare("UPDATE members SET banned = 1 WHERE id = 'id-gone'").run();
  const seen = new Set(); for (let i = 0; i < 12; i++) { await draw(); const { entrants: e } = await get(); const mem = e.filter((x) => x.by); assert.equal(mem.length, 8); mem.forEach((x) => seen.add(x.by.handle)); } for (const no of ['ann', 'bob', 'boss', 'gone']) assert.ok(!seen.has(no), no); assert.ok(seen.size > 8, 'it’s a random draw');
});
test('it’s a standard bracket: 1 meets 16, and 1 and 2 can only meet in the final', async () => {
  assert.deepEqual(T.order, [1, 16, 8, 9, 5, 12, 4, 13, 3, 14, 6, 11, 7, 10, 2, 15]); await draw(); const { rounds } = await get(); assert.deepEqual(rounds.map((r) => r.matches.length), [8, 4, 2, 1]); assert.deepEqual([rounds[0].matches[0].a, rounds[0].matches[0].b], [1, 16]);
});
test('only the owner makes the draw, runs a match or posts one, and only with the staff tools unlocked', async () => {
  for (const who of [null, 'ann', 'mod', 'deputy']) for (const a of ['draw', 'run', 'write', 'post']) assert.ok([401, 403].includes((await act(a, { round: 1, spot: 0 }, who)).status), `${who} ${a}`); lock('boss'); assert.equal((await act('draw')).status, 403); assert.equal((await get('ann', true)).status, 403);
});
test('once a match has been decided, the draw is final', async () => { await draw(); await play(1, 0); assert.equal((await act('draw')).status, 409); });

/* ---------- a match ---------- */
test('a result is decided once and stays that way, whatever anybody presses or changes', async () => {
  poster('ann'); await draw(); const m = await play(1, 0), again = await act('run', { round: 1, spot: 0 }); assert.equal(again.status, 409); db.prepare("UPDATE outlaws SET skills = ?").run(JSON.stringify(SK(1, 1, 1, 1, 1)));
  assert.equal((await act('post', { round: 1, spot: 0, story: STORY, winner: m.loser })).status, 200); assert.equal((await get()).rounds[0].matches[0].winner, m.winner); assert.equal((await post(1, 0)).status, 409, 'and it’s posted once');
});
test('nobody but the owner knows a result before it’s posted', async () => {
  await draw(); const m = await play(1, 0); for (const who of [null, 'ann', 'mod', 'boss']) { const r = await get(who); assert.equal(r.rounds[0].matches[0].winner, undefined); assert.doesNotMatch(JSON.stringify(r), /chance|decided/, String(who)); assert.ok(!JSON.stringify(r).includes(m.story)); }
  assert.equal((await get('boss', true)).rounds[0].matches[0].winner, m.winner);
});
test('the next round waits for both results to be posted', async () => {
  await draw(); await play(1, 0); await play(1, 1); await post(1, 0); assert.equal((await act('run', { round: 2, spot: 0 })).status, 409); await post(1, 1); const { rounds } = await get(); assert.deepEqual([rounds[1].matches[0].a, rounds[1].matches[0].b], [rounds[0].matches[0].winner, rounds[0].matches[1].winner]); await play(2, 0);
  for (const bad of [{ round: 0, spot: 0 }, { round: 5, spot: 0 }, { round: 1, spot: 8 }, { round: 1.5, spot: 0 }, { round: '1', spot: 0 }, {}]) assert.equal((await act('run', bad)).status, 422, JSON.stringify(bad));
});
test('a whole tournament ends with one champion', async () => {
  await draw(); for (let r = 1; r <= 4; r++) for (let s = 0; s < 16 >> r; s++) { await play(r, s); assert.equal((await post(r, s)).status, 200); } const g = await get(); assert.ok(g.champion); assert.equal(g.champion, g.rounds[3].matches[0].winner); assert.ok(g.rounds.flatMap((r) => r.matches).every((m) => m.winner && m.story && m.minutes > 3));
});
test('the rules are fair: the better seed is favored, upsets happen, and no style runs away with it', () => {
  const odds = (a, b, type = 'standard') => M.chance(a, b, type), ace = { seed: 1, skills: T.roster[0].skills }, n = 16;
  for (const [name, s] of Object.entries({ brawler: SK(6, 4, 3, 8, 4), flyer: SK(3, 9, 5, 4, 4), tech: SK(4, 5, 9, 4, 3), power: SK(9, 2, 3, 8, 3), showman: SK(4, 5, 4, 3, 9), wild: SK(5, 6, 3, 7, 4) })) { const p = odds(ace, { seed: n, skills: s }); assert.ok(p > .55 && p < .88, `${name} ${p}`); }
  assert.ok(Math.abs(odds(ace, ace) - .5) < 1e-9); const a = { seed: 9, skills: SK(9, 2, 3, 8, 3) }, b = { seed: 9, skills: SK(3, 9, 5, 4, 4) }; assert.ok(odds(a, b, 'cage') > .5); assert.ok(odds(b, a, 'standard') > .5); assert.ok(Math.abs(odds(a, b) + odds(b, a) - 1) < 1e-9);
  for (const k of ['power', 'speed', 'tech', 'tough', 'talk']) assert.ok(Math.abs(Object.values(T.types).reduce((x, t) => x + t.weights[k], 0) - 4) < 1e-9, `${k} counts as much as the others over the four rounds`);
});
test('paying for a seat can’t help you win', () => { for (const f of ['match', 'tournament']) assert.doesNotMatch(readFileSync(`functions/_lib/${f}.ts`, 'utf8'), /membership|seat|plan\b|stripe/i, f); });
test('everybody on our side has the same 25 points as the members, and a finisher', () => {
  assert.equal(T.roster.length, 16); for (const p of T.roster) { assert.equal(Object.values(p.skills).reduce((a, n) => a + n, 0), 25, p.slug); assert.ok(Object.values(p.skills).every((n) => n >= 1 && n <= 10)); assert.ok(p.finisher); } assert.equal(new Set(T.roster.map((p) => p.finisher)).size, 16);
});

/* ---------- the story ---------- */
test('the AI hears who won and writes it up, and the owner can change the words but not the winner', async () => {
  await draw(); let asked = ''; ai.say = (t) => { asked = t; return `${[...t.matchAll(/^Winner: (.+)$/gm)].at(-1)[1]} came out early, stayed late and beat ${t.match(/^Loser: (.+)$/m)[1]}. ${STORY}`; }; const m = await play(1, 0), names = (await get()).entrants;
  assert.match(asked, new RegExp(names.find((e) => e.seed === m.winner).name)); assert.match(m.story, /stayed late/); assert.equal((await post(1, 0, 'x')).status, 422); assert.equal((await post(1, 0, 'A cleaner way to say all of that, in my own words.')).status, 200); assert.match((await get()).rounds[0].matches[0].story, /my own words/);
});
test('if the AI is down, rambles or names the wrong winner, a plain write-up takes its place', async () => {
  await draw(); let i = 0; for (const say of [new Error('down'), 'No.', `Nobody won this one. ${STORY}`]) { ai.say = say; const log = console.error; console.error = () => {}; const m = await play(1, i++); console.error = log; const e = (await get()).entrants; assert.ok(m.story.includes(e.find((x) => x.seed === m.winner).name)); assert.ok(m.story.includes(e.find((x) => x.seed === m.loser).name)); assert.match(m.story, /minutes/); }
});
test('no real wrestlers in a story', async () => { await draw(); await play(1, 0); assert.match((await post(1, 0, `${STORY} Randy Savage was there.`)).error, /Randy Savage/); });
test('asking for another story keeps the same result', async () => { await draw(); const m = await play(1, 0), r = await act('write', { round: 1, spot: 0 }); assert.equal(r.match.winner, m.winner); await post(1, 0); assert.equal((await act('write', { round: 1, spot: 0 })).status, 409); });

/* ---------- the money ---------- */
test('posting a result pays both sides at the bank once: your own wrestler, and anybody you’ve signed', async () => {
  poster('ann'); await call('ann', 'bank', 'POST', { body: { action: 'open' } }); await call('bob', 'bank', 'POST', { body: { action: 'open' } }); await draw(); const mine = (await get()).entrants.find((e) => e.by).seed, spot = T.order.indexOf(mine) >> 1, money = async (w) => (await call(w, 'bank', 'GET')).balance, other = T.order[T.order.indexOf(mine) ^ 1];
  env.SEASON = { starts: new Date((now() - 3600) * 1000).toISOString() }; db.prepare("INSERT INTO otw_contracts (season, member, who, weekly, first, last, at) VALUES (1, 'id-bob', ?, 100, 1, 2, 1)").run(T.roster[other - 1].slug); db.prepare('INSERT INTO otw_rounds (season, round, settled) VALUES (1, 1, 1)').run();
  const [a, b] = [await money('ann'), await money('bob')], m = await play(1, spot); assert.equal(await money('ann'), a, 'not before it’s posted'); await post(1, spot); const won = m.winner === mine; assert.equal(await money('ann') - a, won ? 500 : 150); assert.equal(await money('bob') - b, won ? 150 : 500); assert.equal(db.prepare("SELECT COUNT(*) AS n FROM member_notices WHERE member = 'id-ann' AND kind = 'outlaw'").get().n, 1);
});
test('the champion gets the title money too', async () => {
  for (let i = 0; i < 8; i++) { join(`m${i}`); poster(`m${i}`, { name: `Fan ${i}` }); await call(`m${i}`, 'bank', 'POST', { body: { action: 'open' } }); } await draw(); db.prepare('UPDATE otw_entrants SET skills = ? WHERE seed < 9').run(JSON.stringify(SK(-900, -900, -900, -900, -900)));
  for (let r = 1; r <= 4; r++) for (let s = 0; s < 16 >> r; s++) { await play(r, s); await post(r, s); } const g = await get(), c = g.entrants.find((e) => e.seed === g.champion); assert.ok(c.by); assert.equal(db.prepare("SELECT SUM(amount) AS n FROM otw_bank WHERE member = ? AND kind IN ('win', 'title')").get(`id-${c.by.handle}`).n, 4 * 500 + 2500);
});
test('leaving the site takes your name off the bracket but not the match', async () => {
  poster('ann', { name: 'Mack Brannigan' }); await draw(); db.exec('PRAGMA foreign_keys = ON'); db.prepare("DELETE FROM members WHERE id = 'id-ann'").run(); const r = await get(); assert.equal(r.entrants.length, 16); assert.doesNotMatch(JSON.stringify(r), /Brannigan/);
});
test('the page shows the bracket before the draw, the rules, and says it’s all made up', () => {
  const html = readFileSync('dist/outlaw/tournament/index.html', 'utf8'); for (const p of T.roster.slice(0, 8)) assert.ok(html.includes(`/outlaw/roster/${p.slug}.webp`), p.slug); for (const t of Object.values(T.types)) assert.ok(html.includes(t.name)); assert.match(html, /Territory Crown/); assert.match(html, /made up/); assert.match(readFileSync('dist/outlaw/index.html', 'utf8'), /href="\/outlaw\/tournament\/"/);
});
