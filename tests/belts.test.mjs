// Post ratings, and the forum belts that change hands on the 1st of the month.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAY, call, db, join, now, start } from './helpers/forum-api.mjs';

const { titles, contest } = JSON.parse(readFileSync('functions/_lib/board.json', 'utf8'));
const FANS = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'];
const d = new Date(), month = (n, day = 1) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, day) / 1000;
const crowd = () => FANS.forEach((f) => join(f));
const rate = (who, id, stars) => call(who, 'post', 'PUT', { id, body: { stars } });
/** A post from the middle of last month, already rated: old('ann', 'live', [5, 5, 4]). */
function old(who, room, stars, { created = month(-1, 15), raters = FANS, state = 'ok', at = created + 60 } = {}) {
  const t = db.prepare('INSERT INTO forum_threads (room, title, created, last_post) VALUES (?, ?, 1, 1) RETURNING id').get(room, 'Old').id;
  const p = db.prepare("INSERT INTO forum_posts (thread, author, body, state, created) VALUES (?, ?, 'x', ?, ?) RETURNING id").get(t, `id-${who}`, state, created).id;
  stars.forEach((s, i) => db.prepare('INSERT INTO forum_ratings (post, member, stars, at) VALUES (?, ?, ?, ?)').run(p, `id-${raters[i % raters.length]}`, s, at));
  return p;
}
const belts = async () => (await call(null, 'titles', 'GET')).belts;
const champ = async (slug) => { const last = (await belts())[slug]?.at(-1); return last && !last.lost ? last.who.handle : null; };
/** Opens the month again, without The Ref's report on it. */
const reopen = () => { db.exec('DELETE FROM belt_months'); db.exec("DELETE FROM forum_threads WHERE match_id LIKE 'belts-%'"); };
/** Pretends the calendar moved on: the month counts as open again, and reigns began a month earlier. */
const nextMonth = () => { reopen(); db.exec(`UPDATE belt_reigns SET won = ${month(-1)} WHERE won = ${month(0)}`); };

test('members rate posts 1 to 5, once each, and can change or remove it', async () => {
  const id = await start(), post = (await call(null, 'thread', 'GET', { id })).posts[0].id;
  assert.deepEqual([(await rate('bob', post, 4)).rating, (await rate('mod', post, 5)).ratings], [4, 2]);
  assert.equal((await rate('bob', post, 2)).rating, 3.5);
  const seen = (await call('bob', 'thread', 'GET', { id })).posts[0];
  assert.deepEqual([seen.rating, seen.ratings, seen.my_stars], [3.5, 2, 2]);
  assert.equal((await call(null, 'thread', 'GET', { id })).posts[0].my_stars, 0);
  const r = await rate('bob', post, 0);
  assert.deepEqual([r.rating, r.ratings, r.my_stars], [5, 1, 0]);
});

test('no rating yourself, no odd numbers, no signed-out or day-old accounts', async () => {
  const id = await start(), post = (await call(null, 'thread', 'GET', { id })).posts[0].id;
  assert.equal((await rate('ann', post, 5)).status, 422);
  for (const bad of [6, -1, 2.5, '5', null, true]) assert.equal((await rate('bob', post, bad)).status, 422, String(bad));
  assert.equal((await rate(null, post, 5)).status, 401);
  assert.equal((await rate('newbie', post, 5)).status, 403);
  assert.equal((await rate('bob', 999, 5)).status, 404);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM forum_ratings').get().n, 0);
});

test('thanks and ratings don’t touch each other', async () => {
  const id = await start(), post = (await call(null, 'thread', 'GET', { id })).posts[0].id;
  await call('bob', 'post', 'PUT', { id: post, body: { thanks: true } });
  await rate('bob', post, 3);
  const p = (await call('bob', 'thread', 'GET', { id })).posts[0];
  assert.deepEqual([p.thanks, p.thanked, p.my_stars], [1, true, 3]);
});

test('the best rated member of last month wins, and it shows under their name', async () => {
  crowd();
  old('ann', 'main-event', [5, 5, 4, 5, 5]); old('bob', 'main-event', [4, 4, 4, 4, 4]);
  assert.equal(await champ('united-states'), 'ann');
  const [r] = (await belts())['united-states'];
  assert.deepEqual([r.won, r.score, r.votes, r.no, r.defenses], [month(0), 4.8, 5, 1, 0]);
  const rank = (await call(null, 'thread', 'GET', { id: await start() })).posts[0].rank;
  assert.deepEqual([rank.belt, rank.name], ['united-states', 'WRW United States Champion']);
  assert.match(db.prepare("SELECT text FROM member_notices WHERE member = 'id-ann' AND kind = 'belt'").get().text, /WRW United States Champion/);
});

test('it takes enough ratings, from enough people', async () => {
  crowd();
  old('ann', 'main-event', Array(contest.ratings - 1).fill(5));
  old('bob', 'main-event', [5, 5]); old('bob', 'main-event', [5, 5]); old('bob', 'main-event', [5, 5]); // only two people
  assert.equal(await champ('united-states'), null);
});

test('removed posts, other months, suspended raters and staff don’t count', async () => {
  crowd();
  old('ann', 'main-event', [5, 5, 5, 5, 5], { state: 'hidden' });
  old('ann', 'main-event', [5, 5, 5, 5, 5], { created: month(-2, 15) });
  old('ann', 'main-event', [5, 5, 5, 5, 5], { at: month(0) + 60 });
  old('mod', 'main-event', [5, 5, 5, 5, 5]);
  old('bob', 'main-event', [5, 5, 5, 5, 5]);
  db.exec("UPDATE members SET banned = 1 WHERE handle IN ('r1', 'r2')");
  assert.equal(await champ('united-states'), null);
});

test('each belt looks at its own rooms', async () => {
  crowd();
  old('ann', 'live', [5, 5, 5, 5, 5]); old('bob', 'matches', [4, 4, 4, 4, 4]); old('newbie', 'vault', [3, 3, 3, 3, 3]);
  assert.deepEqual([await champ('television'), await champ('streaming'), await champ('extreme-fiber'), await champ('united-states')], ['ann', 'bob', 'newbie', 'ann']);
  const rooms = JSON.parse(readFileSync('functions/_lib/rooms.json', 'utf8')).map((r) => r.id);
  for (const t of titles) for (const r of t.rooms ?? []) assert.ok(rooms.includes(r), `${t.slug}: ${r}`);
});

test('a belt changes hands, is defended, and comes back as a second reign', async () => {
  crowd();
  const old2 = { created: month(-1, 10) };
  old('ann', 'live', [5, 5, 5, 5, 5]);
  assert.equal(await champ('television'), 'ann');
  nextMonth();
  assert.equal(await champ('television'), 'ann');
  assert.equal((await belts()).television.at(-1).defenses, 1);
  nextMonth(); db.exec(`UPDATE belt_reigns SET won = ${month(-3)}`); db.exec('DELETE FROM forum_ratings');
  old('bob', 'live', [4, 4, 4, 4, 4], old2);
  assert.equal(await champ('television'), 'bob');
  db.exec(`UPDATE belt_reigns SET won = ${month(-2)} WHERE lost IS NULL`); db.exec(`UPDATE belt_reigns SET lost = ${month(-2)} WHERE lost IS NOT NULL`);
  reopen(); db.exec('DELETE FROM forum_ratings');
  old('ann', 'live', [5, 5, 5, 5, 5], old2);
  const h = (await belts()).television;
  assert.deepEqual(h.map((r) => [r.who.handle, r.no, Boolean(r.lost)]), [['ann', 1, true], ['bob', 1, true], ['ann', 2, false]]);
  assert.equal(h[1].days, Math.round((month(0) - month(-2)) / DAY));
});

test('when nobody qualifies the champion keeps the belt, and a tie favors the champion', async () => {
  crowd();
  old('bob', 'live', [4, 4, 4, 4, 4]);
  assert.equal(await champ('television'), 'bob');
  nextMonth(); old('ann', 'live', [4, 4, 4, 4, 4]);
  assert.equal(await champ('television'), 'bob');
  nextMonth(); db.exec('DELETE FROM forum_ratings');
  assert.equal(await champ('television'), 'bob');
});

test('the month is settled once, even when many people arrive together', async () => {
  crowd();
  old('ann', 'live', [5, 5, 5, 5, 5]);
  await Promise.all(Array.from({ length: 6 }, () => call(null, 'titles', 'GET')));
  old('bob', 'live', [5, 5, 5, 5, 5, 5]);
  assert.equal(await champ('television'), 'ann');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM belt_reigns WHERE belt = 'television'").get().n, 1);
});

test('a suspended champion, or one who joins the staff, gives the belt up', async () => {
  crowd();
  old('ann', 'live', [5, 5, 5, 5, 5]); old('bob', 'vault', [5, 5, 5, 5, 5]);
  await belts();
  await call('boss', 'mod', 'POST', { body: { action: 'ban', handle: 'ann', days: 3, reason: 'House rules' } });
  await call('boss', 'team', 'POST', { body: { action: 'set', handle: 'bob', role: 'moderator', title: 'video' } });
  assert.deepEqual([await champ('television'), await champ('extreme-fiber'), await champ('video')], [null, null, 'bob']);
  assert.ok((await belts()).television[0].lost);
});

test('staff belts keep a history too, and the WRW title is the owner’s', async () => {
  await call('boss', 'team', 'POST', { body: { action: 'set', handle: 'ann', role: 'moderator', title: 'internet' } });
  await call('boss', 'team', 'POST', { body: { action: 'set', handle: 'ann', role: 'member' } });
  await call('boss', 'team', 'POST', { body: { action: 'set', handle: 'bob', role: 'moderator', title: 'internet' } });
  const b = await belts();
  assert.deepEqual(b.internet.map((r) => [r.who.handle, Boolean(r.lost)]), [['ann', true], ['bob', false]]);
  assert.deepEqual(b.wrw.map((r) => [r.who.handle, r.lost]), [['boss', null]]);
  assert.equal(b.global.at(-1).who.handle, 'deputy');
});

test('belts members can win can’t be handed out', async () => {
  for (const t of titles.filter((x) => x.kind === 'fan')) assert.equal((await call('boss', 'team', 'POST', { body: { action: 'set', handle: 'ann', role: 'moderator', title: t.slug } })).status, 422, t.slug);
  const { belts: free } = await call('boss', 'team', 'GET');
  assert.deepEqual(free.map((b) => b.slug), ['internet', 'online', 'forum', 'video']);
});

test('a profile lists its reigns, and nothing private goes out', async () => {
  crowd();
  old('ann', 'live', [5, 5, 5, 5, 5]);
  const all = await call(null, 'titles', 'GET'), p = await call(null, 'member', 'GET', { id: 'ann' });
  assert.deepEqual(p.reigns.map((r) => r.belt).sort(), ['television', 'united-states']);
  assert.doesNotMatch(JSON.stringify([all, p]), /private\.test|sub-|id-ann/);
  db.exec("UPDATE members SET visibility = 'private' WHERE handle = 'ann'");
  assert.equal((await call(null, 'member', 'GET', { id: 'ann' })).reigns, undefined);
});

test('the titles page has a champion and a history for every belt, and the rules', () => {
  const page = readFileSync('dist/forum/titles/index.html', 'utf8');
  assert.match(page, /data-forum="titles"/);
  for (const t of titles) assert.ok(page.includes(`data-belt="${t.slug}"`), t.slug);
  assert.match(page, /id="how"/);
  assert.ok(page.includes(`${contest.ratings} ratings`) && page.includes(`${contest.raters} different`));
});
test('only the owner can wear the WRW title belt as an avatar', async () => {
  const wear = (who) => call(who, 'me', 'PATCH', { body: { avatar: 'belt' } });
  for (const who of ['ann', 'mod', 'deputy']) assert.equal((await wear(who)).status, 422, who);
  assert.equal((await wear('boss')).member.avatar, 'preset:belt');
  const page = readFileSync('dist/account/index.html', 'utf8');
  assert.match(page, /<label id="beltAvatar" hidden/);
});
test('the update takes the belt off everyone but the owner', () => {
  db.exec("UPDATE members SET avatar = 'preset:belt'"); db.exec("UPDATE members SET avatar = 'preset:mask' WHERE handle = 'bob'");
  db.exec(readFileSync('migrations/0020_belt_avatar.sql', 'utf8'));
  const face = (h) => db.prepare('SELECT avatar FROM members WHERE handle = ?').get(h).avatar;
  assert.deepEqual(['ann', 'mod', 'bob', 'boss'].map(face), ['preset:emblem', 'preset:emblem', 'preset:mask', 'preset:belt']);
});
