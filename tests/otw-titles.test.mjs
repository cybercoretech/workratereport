// The Women's and Hardcore titles on the weekly shows. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAY, ai, call, db, env, join, now } from './helpers/forum-api.mjs';

const S = JSON.parse(readFileSync('src/data/otw-shows.json', 'utf8')), W = S.titles.womens, H = S.titles.hardcore, FRI = 1;
const poster = (who, say = 'he', skills = { power: 6, speed: 4, tech: 3, tough: 8, talk: 4 }) => db.prepare(`INSERT INTO outlaws (member, name, home, say, style, side, face, why, bio, promo, state, note, created, updated, hung, look, skills, finisher) VALUES (?1, ?2, 'Ohio', ?3, 'brawler', 'hero', '', 'why', 'bio', 'promo', 'up', '', 1, 1, 1, '{"head":"broad"}', ?4, 'The Last Call')`).run(`id-${who}`, `Wrestler ${who}`, say, JSON.stringify(skills));
const many = (n, say) => { for (let i = 0; i < n; i++) { join(`m${i}`); poster(`m${i}`, say); } };
const clock = (week, show, hours = 1) => { env.SEASON = { starts: new Date((now() - (S.airs[show] + hours) * 3600 - (week - 1) * 7 * DAY) * 1000).toISOString() }; };
const shows = (who = null, query = '') => call(who, 'shows', 'GET', { query }), titles = () => shows(null, '?titles=1');
const make = async (week, show) => { clock(week, show); for (let i = 0; i < 4; i++) assert.equal((await call(null, 'clock', 'POST', { origin: '' })).status, 200); const s = (await shows('boss', '?desk=1')).show; assert.deepEqual([s?.week, s?.show, s?.ready], [week, show, true]); return s; };
const post = async (s) => { const r = await call('boss', 'shows', 'POST', { body: { action: 'post', week: s.week, show: s.show, stories: s.bouts.map((b) => b.story) } }); assert.equal(r.status, 200, r.error); };
/** Plays every show up to and including this one. */
const season = async (week, show) => { const out = []; for (let w = 1; w <= week; w++) for (let d = 0; d < 3 && (w < week || d <= show); d++) { const s = await make(w, d); await post(s); out.push(s); } return out; };
const of = (list, name) => list.flatMap((s) => s.bouts.filter((b) => b.title?.startsWith(name)).map((b) => ({ ...b, week: s.week, show: s.show }))), id = (x) => x.slug ?? `@${x.by?.handle}`, win = (b) => id(b.sides[b.winner]);
const champ = async (slug) => (await titles()).champs.find((c) => c.title === slug);
const money = (who, kind) => db.prepare('SELECT COALESCE(SUM(amount), 0) AS n FROM otw_bank WHERE member = ? AND kind = ?').get(`id-${who}`, kind).n;

test('the Women’s Title: eight women, seven matches, one champion, all of them on the right nights', async () => {
  many(3, 'she'); const all = of(await season(6, 0), 'Women’s Title'); assert.equal(all.length, 7); assert.deepEqual(all.map((b) => [b.week, b.show]), W.card.map(([w, d]) => [w, d]));
  const first = all.filter((b) => /quarterfinal/.test(b.title)), semi = all.filter((b) => /semifinal/.test(b.title)), final = all.at(-1), field = first.flatMap((b) => b.sides.map(id)); assert.equal(new Set(field).size, 8); assert.ok(field.every((x) => x.startsWith('@') || S.women.includes(x)));
  assert.equal(field.filter((x) => x.startsWith('@')).length, 3, 'every woman a member made got in'); assert.deepEqual(semi.flatMap((b) => b.sides.map(id)), first.map(win)); assert.deepEqual(final.sides.map(id), semi.map(win)); const c = await champ('womens'); assert.equal(c.slug ?? `@${c.by.handle}`, win(final)); assert.equal(final.prize, 'title');
});
test('with no members’ women there are seven, so one goes straight to the semifinals', async () => { const all = of(await season(6, 0), 'Women’s Title'); assert.equal(all.length, 6); assert.equal(new Set(all.flatMap((b) => b.sides.map(id))).size, 7); assert.ok((await champ('womens')).slug); });
test('no more than four spots go to members, so our own roster is always in it', async () => { many(9, 'she'); const f = of(await season(3, 2), 'Women’s Title').flatMap((b) => b.sides.map(id)); assert.equal(f.length, 8); assert.equal(f.filter((x) => x.startsWith('@')).length, 4); });
test('the Hardcore Title: a battle royal, then a defense every Friday', async () => {
  many(4); const all = of(await season(6, FRI), 'Hardcore Title'); assert.deepEqual(all.map((b) => [b.week, b.show]), [2, 3, 4, 5, 6].map((w) => [w, FRI])); const [royal, ...rest] = all; assert.equal(royal.sides.length, H.size); assert.equal(new Set(royal.sides.map(id)).size, H.size); assert.equal(royal.prize, 'title'); assert.ok(royal.sides.every((x) => !S.women.includes(x.slug)));
  let holder = win(royal); for (const b of rest) { assert.equal(id(b.sides[0]), holder, 'the champion defends it'); assert.notEqual(id(b.sides[1]), holder); assert.equal(b.prize, b.winner === 0 ? 'defense' : 'title'); holder = win(b); } const c = await champ('hardcore'); assert.equal(c.slug ?? `@${c.by.handle}`, holder);
});
test('nobody still alive in the big tournament is in the battle royal or gets a title shot', async () => {
  for (let w = 1; w <= 4; w++) for (let d = 0; d < 3; d++) { const s = await make(w, d); for (const b of s.bouts.filter((x) => x.title?.startsWith('Hardcore'))) { const cup = await call(null, 'tournament', 'GET'), out = (seed) => cup.rounds.some((r) => r.matches.some((m) => m.winner && (m.a === seed || m.b === seed) && m.winner !== seed)); for (const x of b.sides) { const e = cup.entrants.find((y) => (y.slug ?? `@${y.by?.handle}`) === id(x)); assert.ok(!e || out(e.seed), id(x)); } } await post(s); }
});
test('title matches never cost a member their weekly match, with a dozen members in any mix', async () => {
  const say = ['he', 'she', 'they']; for (let i = 0; i < 12; i++) { join(`m${i}`); poster(`m${i}`, say[crypto.getRandomValues(new Uint8Array(1))[0] % 3]); }
  const all = await season(6, 2); for (let w = 1; w <= 6; w++) { const on = new Set(all.filter((s) => s.week === w).flatMap((s) => s.bouts.flatMap((b) => b.sides.map(id)))); for (let i = 0; i < 12; i++) assert.ok(on.has(`@m${i}`), `m${i} in week ${w}`); }
});
test('ask for the champion and you’re first in line', async () => {
  many(9); await season(3, 0); const c = await champ('hardcore'), cup = await call(null, 'tournament', 'GET'), lost = cup.rounds.flatMap((r) => r.matches).filter((m) => m.winner).map((m) => (m.winner === m.a ? m.b : m.a));
  const mine = Array.from({ length: 9 }, (_, i) => `m${i}`).find((m) => { const e = cup.entrants.find((x) => x.by?.handle === m); return m !== c.by?.handle && (!e || lost.includes(e.seed)); }); assert.ok(mine); db.prepare('DELETE FROM otw_sides WHERE member = ? AND week > 1').run(`id-${mine}`);
  db.prepare("INSERT OR REPLACE INTO otw_plans (season, week, member, approach, attitude, rival, rival_member, at) VALUES (1, 3, ?, 'brawl', 'book', ?, ?, 1)").run(`id-${mine}`, c.slug ?? '', c.by ? `id-${c.by.handle}` : null); const b = of([await make(3, FRI)], 'Hardcore')[0]; assert.equal(id(b.sides[1]), `@${mine}`); assert.equal(b.rivals, true);
});
test('if the champion leaves, the title is empty and the next Friday fills it', async () => {
  many(8); await season(2, 2); db.exec("UPDATE otw_sides SET who = '', member = 'id-ann', name = 'Ghost Town' WHERE (week, show, spot, side) IN (SELECT week, show, spot, winner FROM otw_bouts WHERE title = 'hardcore')"); assert.equal(await champ('hardcore'), undefined, 'ann has no poster up'); assert.doesNotMatch(JSON.stringify(await titles()), /Ghost Town/);
  await post(await make(3, 0)); const s = await make(3, FRI), b = of([s], 'Hardcore')[0]; assert.equal(b.sides.length, 2); assert.equal(b.prize, 'title'); await post(s); const c = await champ('hardcore'); assert.equal(c.slug ?? `@${c.by.handle}`, win(b)); assert.equal(c.defenses, 0);
});
test('if a semifinalist leaves, the one they beat takes the spot', async () => {
  const q = of(await season(3, 2), 'Women’s Title'); db.prepare("UPDATE otw_sides SET who = '', member = NULL WHERE (week, show, spot, side) IN (SELECT week, show, spot, winner FROM otw_bouts WHERE title = 'womens' AND title_round = 1 AND title_spot = 0)").run(); await post(await make(4, 0)); await post(await make(4, 1)); const b = of([await make(4, 2)], 'Women’s Title')[0]; assert.equal(id(b.sides[0]), id(q[0].sides[1 - q[0].winner]));
});
test('winning a title pays, defending it pays, and everybody in the battle royal gets paid once', async () => {
  many(8); for (let i = 0; i < 8; i++) await call(`m${i}`, 'bank', 'POST', { body: { action: 'open' } }); const all = of(await season(6, FRI), 'Hardcore'), due = {}; for (const b of all) { const w = b.sides[b.winner].by?.handle; if (w) (due[w] ??= { title: 0, defense: 0 })[b.prize] += b.prize === 'title' ? 2500 : 1000; }
  const cup = await call(null, 'tournament', 'GET'), crown = cup.entrants.find((e) => e.seed === cup.champion)?.by?.handle; for (let i = 0; i < 8; i++) { const w = `m${i}`; assert.equal(money(w, 'title'), (due[w]?.title ?? 0) + (crown === w ? 2500 : 0), w); assert.equal(money(w, 'defense'), due[w]?.defense ?? 0, w); }
  const r = all[0]; for (const [i, x] of r.sides.entries()) if (x.by) assert.equal(db.prepare("SELECT COUNT(*) AS n FROM otw_bank WHERE member = ? AND kind = ? AND ref LIKE 's1:2:1:%'").get(`id-${x.by.handle}`, i === r.winner ? 'win' : 'loss').n, 1);
});
test('nobody learns a new champion before the show is posted', async () => { await season(2, 0); const s = await make(2, FRI); assert.equal(await champ('hardcore'), undefined); assert.equal((await titles()).matches.filter((m) => m.title === 'hardcore').length, 0); await post(s); const t = await titles(); assert.ok(t.champs.some((c) => c.title === 'hardcore')); assert.equal(t.matches.filter((m) => m.title === 'hardcore').length, 1); assert.doesNotMatch(JSON.stringify(t), /chance/); });
test('the AI hears what’s on the line, and the battle royal has a plain write-up too', async () => {
  const asked = []; ai.say = (t) => { asked.push(t); return 'No.'; }; await season(2, 0); asked.length = 0; const b = of([await make(2, FRI)], 'Hardcore')[0]; assert.ok(asked.some((t) => /Battle Royal/.test(t) && /Hardcore Champion/.test(t))); assert.ok(b.story.includes(b.sides[0].name)); assert.match(b.story, /Hardcore Champion/); assert.ok(b.story.includes(b.sides[1].name));
});
test('the battle royal is fair: anybody can win, and being good helps', async () => {
  const { build } = await import('esbuild'), out = await build({ entryPoints: ['functions/_lib/match.ts'], bundle: true, format: 'esm', write: false }), M = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
  const sk = (power, speed, tech, tough, talk) => ({ power, speed, tech, tough, talk }), field = [sk(9, 2, 3, 8, 3), sk(3, 9, 5, 4, 4), sk(4, 5, 9, 4, 3), sk(6, 4, 3, 8, 4), sk(4, 5, 4, 3, 9), sk(5, 6, 3, 7, 4), sk(5, 5, 5, 5, 5), sk(5, 6, 5, 4, 5)], wins = Array(8).fill(0);
  for (let i = 0; i < 8000; i++) { const r = M.royal(field); assert.equal(new Set(r.order).size, 8); assert.ok(r.chance >= 1 && r.chance < 100); wins[r.order[0]]++; } assert.ok(wins.every((n) => n > 80), wins.join()); assert.ok(wins[0] > wins[1] && wins[0] < 4000, wins.join());
});
test('the pages say who holds each title and how to win one, and nothing at the bank is “soon” any more', () => {
  const page = (p) => readFileSync(`dist/outlaw/${p}index.html`, 'utf8'); for (const p of ['', 'womens/', 'hardcore/', 'shows/']) assert.match(page(p), /data-champ-of="(womens|hardcore)"/, p); assert.match(page('shows/'), /Battle Royal/); assert.match(page('shows/'), /front of the line/); assert.match(page('bank/'), /Defend a title/); assert.doesNotMatch(page('bank/'), /Pays once the season starts/); assert.match(page('texas/'), /Vacant/);
});
