// The Tag Team Titles and the finalists' face-off on the weekly shows. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAY, ai, call, db, env, join, now } from './helpers/forum-api.mjs';

const S = JSON.parse(readFileSync('src/data/otw-shows.json', 'utf8')), ROSTER = JSON.parse(readFileSync('src/data/otw-roster.json', 'utf8')), SAT = 2;
const poster = (who, say = 'he') => db.prepare(`INSERT INTO outlaws (member, name, home, say, style, side, face, why, bio, promo, state, note, created, updated, hung, look, skills, finisher) VALUES (?1, ?2, 'Ohio', ?3, 'brawler', 'hero', '', 'why', 'bio', 'promo', 'up', '', 1, 1, 1, '{"head":"broad"}', '{"power":6,"speed":4,"tech":3,"tough":8,"talk":4}', 'The Last Call')`).run(`id-${who}`, `Wrestler ${who}`, say);
const many = (n, say) => { for (let i = 0; i < n; i++) { join(`m${i}`); poster(`m${i}`, say); } };
const clock = (week, show, hours = 1) => { env.SEASON = { starts: new Date((now() - (S.airs[show] + hours) * 3600 - (week - 1) * 7 * DAY) * 1000).toISOString() }; };
const shows = (who = null, query = '') => call(who, 'shows', 'GET', { query });
const plan = (who, partner, more = {}) => call(who, 'shows', 'POST', { body: { action: 'plan', approach: 'brawl', attitude: 'book', rival: '', partner, ...more } });
const make = async (week, show) => { clock(week, show); for (let i = 0; i < 4; i++) assert.equal((await call(null, 'clock', 'POST', { origin: '' })).status, 200); const s = (await shows('boss', '?desk=1')).show; assert.deepEqual([s?.week, s?.show, s?.ready], [week, show, true]); return s; };
const post = async (s) => { const r = await call('boss', 'shows', 'POST', { body: { action: 'post', week: s.week, show: s.show, stories: s.bouts.map((b) => b.story) } }); assert.equal(r.status, 200, r.error); return s; };
const season = async (week, show, from = [1, 0]) => { const all = []; for (let w = from[0]; w <= week; w++) for (let d = w === from[0] ? from[1] : 0; d < 3 && (w < week || d <= show); d++) all.push(await post(await make(w, d))); return all; };
const tags = (all) => all.flatMap((s) => s.bouts.filter((b) => b.kind === 'tag').map((b) => ({ ...b, week: s.week, show: s.show }))), id = (x) => x.slug ?? `@${x.by?.handle}`, teams = (b) => [b.sides.slice(0, 2).map(id).sort(), b.sides.slice(2).map(id).sort()], won = (b) => teams(b)[b.winner >> 1];
const group = (slug) => ROSTER.find((g) => g.stable && g.people.some((p) => p.slug === slug))?.id;

test('pick each other and you’re a team, in the Tag Team Titles', async () => {
  many(5); clock(1, 0, -5); await plan('m0', '@m1'); await plan('m1', '@m0'); await plan('m2', '@m3'); await plan('m3', '@m4'); const all = tags(await season(5, SAT)); assert.deepEqual(all.map((b) => [b.week, b.show]), [[3, SAT], [4, SAT], [5, SAT]]);
  const first = all.slice(0, 2).flatMap(teams); assert.equal(first.filter((t) => t.join() === '@m0,@m1').length, 1); assert.ok(!first.flat().some((x) => ['@m2', '@m3', '@m4'].includes(x)), 'one-sided picks aren’t teams'); assert.equal(new Set(first.flat()).size, 8);
  for (const t of first.filter((x) => !x[0].startsWith('@'))) { assert.ok(group(t[0])); assert.equal(group(t[0]), group(t[1]), t.join()); } assert.deepEqual(teams(all[2]).map(String).sort(), all.slice(0, 2).map((b) => String(won(b))).sort()); assert.equal(all[2].prize, 'title'); assert.match(all[0].title, /Tag Team Titles, semifinal/);
});
test('two member teams at most, each against a team of ours', async () => {
  many(8); clock(1, 0, -5); for (let i = 0; i < 8; i += 2) { await plan(`m${i}`, `@m${i + 1}`); await plan(`m${i + 1}`, `@m${i}`); } const semis = tags(await season(4, SAT)); for (const b of semis) assert.deepEqual(teams(b).map((t) => t[0].startsWith('@')).sort(), [false, true]);
});
test('a newer plan changes your partner, and your partner sees that you picked them', async () => {
  many(3); clock(1, 0, -5); await plan('m0', '@m1'); assert.deepEqual((await shows('m1')).mine.pickedBy, [{ handle: 'm0', name: 'Wrestler m0' }]); assert.deepEqual((await shows('m2')).mine.pickedBy, []); clock(1, 0, 1); assert.equal((await shows('m0')).mine.partner, '@m1', 'carried into the next week’s form'); await plan('m0', '@m2'); assert.deepEqual((await shows('m1')).mine.pickedBy, []); assert.equal((await shows('m2')).mine.pickedBy.length, 1);
  assert.deepEqual((await shows('bob')).mine.pickedBy, [], 'nobody else sees it');
});
test('a partner has to be somebody else with a poster up', async () => { many(2); clock(1, 0, -5); for (const bad of ['@m0', '@ann', '@nobody', 'stone-hayes', 7]) assert.equal((await plan('m0', bad)).status, 422, String(bad)); assert.equal((await plan('m0', '')).status, 200); assert.equal((await plan('m0', undefined)).status, 200, 'an older copy of the page still works'); });
test('if half a winning team leaves, the team they beat goes to the final', async () => {
  const all = tags(await season(3, SAT)), b = all[0]; db.prepare("UPDATE otw_sides SET who = '', member = NULL WHERE (week, show, spot, side) IN (SELECT week, show, spot, winner FROM otw_bouts WHERE title = 'tag-team')").run(); const rest = tags(await season(5, SAT, [4, 0])); assert.ok(teams(rest[1]).map(String).includes(String(teams(b)[1 - (b.winner >> 1)])));
});
test('both partners get paid, and both champions get the title money', async () => {
  many(2); for (const w of ['m0', 'm1', 'bob']) await call(w, 'bank', 'POST', { body: { action: 'open' } }); clock(1, 0, -5); await plan('m0', '@m1'); await plan('m1', '@m0'); await season(3, 1); const s = await make(3, SAT), b = tags([s])[0]; const sum = (w, kind) => db.prepare("SELECT COUNT(*) AS n FROM otw_bank WHERE member = ? AND kind = ? AND ref LIKE 's1:3:2:%'").get(`id-${w}`, kind).n;
  for (const x of b.sides) if (x.slug) db.prepare("INSERT INTO otw_contracts (season, member, who, weekly, first, last, at) VALUES (1, 'id-bob', ?, 0, 1, 6, 1)").run(x.slug); await post(s);
  b.sides.forEach((x, i) => { const w = x.slug ? 'bob' : x.by.handle, n = b.sides.filter((y, j) => (y.slug ? 'bob' : y.by.handle) === w && (j >> 1) === (i >> 1)).length; assert.ok(sum(w, (i >> 1) === (b.winner >> 1) ? 'win' : 'loss') >= n, w); });
  await season(5, SAT, [4, 0]); const c = (await shows(null, '?titles=1')).champs.find((x) => x.title === 'tag-team'); assert.ok(c.partner); for (const x of [c, c.partner]) if (x.by) assert.ok(db.prepare("SELECT COUNT(*) AS n FROM otw_bank WHERE member = ? AND kind = 'title' AND ref LIKE 's1:5:2:%'").get(`id-${x.by.handle}`).n === 1);
});
test('the two finalists go face to face in week 5: no winner, no pay, and they still get a match that week', async () => {
  many(8); for (let i = 0; i < 8; i++) await call(`m${i}`, 'bank', 'POST', { body: { action: 'open' } }); await season(4, SAT); const mon = await post(await make(5, 0)), f = mon.bouts.filter((b) => b.kind === 'faceoff'); assert.equal(f.length, 1); assert.equal(mon.bouts.length, S.size[0] + 1); assert.equal(mon.bouts.at(-1).kind, 'faceoff');
  const cup = await call(null, 'tournament', 'GET'), fin = cup.rounds[3].matches[0], names = [fin.a, fin.b].map((s) => cup.entrants.find((e) => e.seed === s).name); assert.deepEqual(f[0].sides.map((x) => x.name), names); assert.equal(f[0].winner, null); assert.equal(f[0].chance, undefined); assert.equal(db.prepare("SELECT COUNT(*) AS n FROM otw_bank WHERE ref LIKE ?").get(`s1:5:0:${S.size[0]}%`).n, 0);
  for (const n of names) assert.ok(f[0].story.includes(n)); const week = [mon, ...(await season(5, SAT, [5, 1]))].flatMap((s) => s.bouts.filter((b) => b.kind !== 'faceoff').flatMap((b) => b.sides.map(id))); for (const x of f[0].sides) if (x.by) assert.ok(week.includes(`@${x.by.handle}`));
});
test('the AI writes up a team match with all four names, and a face-off without a fight', async () => {
  const asked = []; ai.say = (t) => { asked.push(t); return 'No.'; }; await season(3, 1); asked.length = 0; const b = tags([await post(await make(3, SAT))])[0]; const t = asked.find((x) => /Tag Team/.test(x)); for (const x of b.sides) { assert.ok(t.includes(x.name)); assert.ok(b.story.includes(x.name)); }
  ai.say = (x) => { const n = x.match(/^Winner: (.+)$/m)?.[1], l = x.match(/^Loser: (.+)$/m)?.[1]; return `${n} beat ${l} while the popcorn man counted along, got it wrong, and had to start over from the beginning.`; }; await post(await make(4, 0)); await post(await make(4, 1)); assert.doesNotMatch(tags([await make(4, SAT)])[0].story, /popcorn/, 'a story that leaves partners out isn’t used');
});
test('a dozen members in any mix still work every week, with the tag matches on the card', async () => {
  const say = ['he', 'she', 'they'], pick = () => say[crypto.getRandomValues(new Uint8Array(1))[0] % 3]; for (let i = 0; i < 12; i++) { join(`m${i}`); poster(`m${i}`, pick()); } clock(1, 0, -5); for (let i = 0; i < 6; i += 2) { await plan(`m${i}`, `@m${i + 1}`); await plan(`m${i + 1}`, `@m${i}`); }
  const all = await season(6, SAT); for (const s of all) { const who = s.bouts.flatMap((b) => b.sides.map(id)); assert.equal(new Set(who).size, who.length, 'once a night'); } for (let w = 1; w <= 6; w++) { const on = new Set(all.filter((s) => s.week === w).flatMap((s) => s.bouts.filter((b) => b.kind !== 'faceoff').flatMap((b) => b.sides.map(id)))); for (let i = 0; i < 12; i++) assert.ok(on.has(`@m${i}`), `m${i} in week ${w}`); }
});
test('the pages explain teams, and the privacy page says a partner can see the pick', () => {
  const page = (p) => readFileSync(`dist/${p}/index.html`, 'utf8'); assert.match(page('outlaw/shows'), /name="partner"/); assert.match(page('outlaw/shows'), /data-champ-of="tag-team"/); assert.match(page('outlaw/shows'), /Tag Team/); assert.match(page('outlaw/tag-team'), /data-champ-of="tag-team"/); assert.match(page('privacy'), /partner can see/);
});
test('no night has two matches that somebody could have earned a place in both of', () => {
  const nights = {}, add = (w, d, what) => { (nights[`${w}-${d}`] ??= []).push(what); }, W = S.titles.womens.card, TAG = S.titles['tag-team'].card;
  S.cups.forEach((c, i) => c.forEach((n, d) => n && add(i + 1, d, 'crown'))); add(...S.faceoff, 'crown'); for (const [w, d, r] of W) if (r > 1) add(w, d, 'womens'); for (const [w, d, r] of TAG) if (r > 1) add(w, d, 'tag'); for (const [k, list] of Object.entries(nights)) assert.equal(new Set(list).size, 1, `${k}: ${list}`);
});
test('a story that types a name with plain quote marks is still used, and tidied up', async () => {
  const straight = (t) => t.replace(/[’‘]/g, "'").replace(/[“”]/g, '"'); ai.say = (t) => { const last = (re) => [...t.matchAll(re)].at(-1)?.[1]; return straight(`${last(/^Winner: (.+)$/gm)} beat ${last(/^Loser: (.+)$/gm)}, and the man at the snack bar said "I'd have paid double" to nobody in particular, twice, before closing up.`); };
  db.exec('DELETE FROM otw_shows'); const all = []; for (let d = 0; d < 3; d++) all.push(...(await post(await make(1, d))).bouts); const named = all.filter((b) => b.sides.some((x) => /[’“]/.test(x.name))); assert.ok(named.length, 'somebody with a mark in their name worked'); for (const b of all) { assert.match(b.story, /snack bar said “I’d have paid double”/); assert.doesNotMatch(b.story, /["']/); }
});
test('every story gets its own odd detail, and none comes back for ten shows', async () => {
  const asked = []; ai.say = (t) => { asked.push(t); return 'No.'; }; const nights = []; for (let w = 1; w <= 6; w++) for (let d = 0; d < 3; d++) { asked.length = 0; await post(await make(w, d)); nights.push(asked.flatMap((t) => t.match(/^Around the ring: (.+)$/m)?.[1] ?? [])); if (nights.length === 1) assert.equal(nights[0].length, S.size[0]); }
  nights.forEach((n, i) => { const near = nights.slice(Math.max(0, i - 10), i + 1).flat(); assert.equal(new Set(near).size, near.length, `show ${i}`); }); assert.ok(nights[12].length === S.size[0] + 1, 'the face-off has one too');
});
test('a battle royal ends over the top rope, not with a finisher', async () => { const asked = []; ai.say = (t) => { asked.push(t); return 'No.'; }; await season(2, 1); const t = asked.find((x) => /Kind of match: Battle Royal/.test(x)); assert.ok(t); assert.doesNotMatch(t, /^The winner's finisher/m); assert.match(t, /no finisher in this one/); });
