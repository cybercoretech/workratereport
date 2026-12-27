// The pick'em: picks before the bell, a lock worth double, the tiebreaker, results, the season board and the wall of champions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { call, cards, db, join as joined, lock, now } from './helpers/forum-api.mjs';

const get = (who = null, show = '') => call(who, 'pickem', 'GET', { query: show && `?show=${show}` });
const send = (who, body) => call(who, 'pickem', 'POST', { body });
const save = (who, picks, extra = {}) => send(who, { action: 'save', show: 'one', picks, lock: '', minutes: 20, ...extra });
const result = (winners, extra = {}, who = 'boss') => send(who, { action: 'result', show: 'one', winners, minutes: 20, done: true, ...extra });
const bell = (n = 0) => { cards[n].closes = new Date((now() - 60) * 1000).toISOString(); };
const ALL = { world: 'ann', tag: 'ed', opener: 'flo' };
const board = (r) => r.show.board.map((x) => [x.who.handle, x.place, x.points]);

test('members save picks, a lock and a tiebreaker, and can change them until the bell', async () => {
  assert.equal((await save(null, ALL)).status, 401);
  assert.equal((await save('ann', ALL, { lock: 'world' })).status, 200);
  assert.equal((await save('ann', { ...ALL, world: 'bo' }, { lock: 'tag', minutes: 31 })).status, 200);
  const r = await get('ann');
  assert.deepEqual([r.show.id, r.show.state, r.canPlay], ['one', 'open', true]);
  assert.deepEqual(r.show.mine, { picks: { ...ALL, world: 'bo' }, lock: 'tag', minutes: 31, got: null, points: null, place: null });
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM pickem_entries').get().n, 1);
});
test('after the bell nobody can save, not even with an old page open', async () => {
  await save('ann', ALL); bell();
  assert.equal((await save('ann', { world: 'bo' })).status, 422);
  assert.equal((await save('bob', ALL)).status, 422);
  assert.equal((await get('ann')).show.mine.picks.world, 'ann');
});
test('picks that aren’t on the card are refused', async () => {
  for (const [picks, extra] of [[{}], [{ world: 'cy' }], [{ nope: 'ann' }], [{ __proto__x: 'ann' }], ['ann'], [null], [{ world: 'ann' }, { lock: 'tag' }], [ALL, { minutes: 0 }], [ALL, { minutes: 500 }], [ALL, { minutes: 'x' }], [ALL, { show: 'zzz' }]])
    assert.equal((await save('ann', picks, extra)).status, 422, JSON.stringify([picks, extra]));
  assert.equal((await save('ann', { world: 'ann' })).status, 200, 'part of a card is fine');
});
test('nobody sees anyone else’s picks, and there’s no board until a result is in', async () => {
  await save('ann', ALL); 
  assert.doesNotMatch(JSON.stringify(await get('bob')), /"ann","tag"|"picks"/);
  assert.deepEqual([(await get('bob')).show.mine, (await get('bob')).show.board], [null, []]);
  bell(); assert.deepEqual([(await get('bob')).show.state, (await get('bob')).show.board], ['live', []]);
  await result(ALL); assert.doesNotMatch(JSON.stringify(await get('bob')), /"picks"/);
});
test('a right pick is one point, and a right lock is two', async () => {
  await save('ann', ALL, { lock: 'world' }); await save('bob', { ...ALL, world: 'bo' }, { lock: 'world' }); await save('mod', ALL);
  bell(); assert.equal((await result(ALL)).status, 200);
  const r = await get('ann', 'one');
  assert.deepEqual(board(r), [['ann', 1, 4], ['mod', 2, 3], ['bob', 3, 2]]);
  assert.deepEqual([r.show.mine.got, r.show.mine.points, r.show.mine.place, r.show.state], [3, 4, 1, 'done']);
});
test('the closest tiebreaker wins a tie, and an equal guess shares the place', async () => {
  await save('ann', ALL, { minutes: 30 }); await save('bob', ALL, { minutes: 18 }); await save('mod', ALL, { minutes: 22 }); await save('deputy', ALL, { minutes: null });
  bell(); await result(ALL, { minutes: 20 });
  assert.deepEqual(board(await get(null, 'one')), [['bob', 1, 3], ['mod', 1, 3], ['ann', 3, 3], ['deputy', 4, 3]]);
});
test('results can go in match by match, and a match with no winner counts for nobody', async () => {
  await save('ann', ALL, { lock: 'tag' }); bell();
  assert.equal((await result({ opener: 'flo' }, { done: false, minutes: null })).status, 200);
  let r = await get('ann', 'one');
  assert.deepEqual([r.show.state, r.show.mine.points, r.season.board.length], ['live', 1, 0]);
  assert.equal((await result({ opener: 'flo', world: 'ann' })).status, 422, 'a final result needs every match');
  assert.equal((await result(ALL, { minutes: null })).status, 422, 'and the main event’s time');
  assert.equal((await result({ opener: 'flo', world: 'ann', tag: 'none' })).status, 200);
  r = await get('ann', 'one');
  assert.deepEqual([r.show.mine.points, r.season.board[0].perfect], [2, 1]);
  assert.equal((await result({ opener: 'gus', world: 'ann', tag: 'ed' })).status, 200, 'a mistake can be fixed');
  r = await get('ann', 'one');
  assert.deepEqual([r.show.mine.points, r.season.board[0].perfect], [3, 0]);
});
test('only the owner enters results, with the tools unlocked, and only after the bell', async () => {
  assert.equal((await result(ALL)).status, 422);
  bell();
  for (const who of ['ann', 'mod', 'deputy']) assert.equal((await result(ALL, {}, who)).status, 403, who);
  assert.equal((await result({ ...ALL, world: 'cy' })).status, 422);
  assert.equal((await result(ALL)).status, 200);
  assert.match(db.prepare("SELECT detail FROM staff_log WHERE action = 'pickem'").get().detail, /Show One/);
  lock('boss'); assert.equal((await result(ALL)).status, 403);
  assert.deepEqual([(await get('boss')).owner, (await get('boss')).locked, (await get('mod')).owner], [false, true, false]);
});
test('the season board adds up the shows, and last season’s winner goes on the wall', async () => {
  await save('ann', ALL); await save('bob', { ...ALL, tag: 'cy' }); await save('ann', { world: 'bo' }, { show: 'two' }); await save('bob', ALL, { show: 'two', lock: 'world' });
  bell(0); await result(ALL); bell(1); await result(ALL, { show: 'two' });
  let r = await get('ann', 'one');
  assert.equal(r.season.name, 'January to March 2027');
  assert.deepEqual(r.season.board.map((x) => [x.who.handle, x.place, x.points, x.shows, x.perfect]), [['bob', 1, 6, 2, 1], ['ann', 2, 3, 2, 1]]);
  db.exec("UPDATE pickem_results SET season = '2999-1'");
  assert.deepEqual((await get('ann', 'one')).champions, [], 'the season isn’t over');
  db.exec("UPDATE pickem_results SET season = '2026-3'");
  r = await get('ann', 'one');
  assert.deepEqual(r.champions.map((c) => [c.season, c.who.handle, c.points]), [['July to September 2026', 'bob', 6]]);
});
test('suspended members and WRW characters stay off the boards', async () => {
  await save('ann', ALL); await save('bob', ALL);
  db.exec("UPDATE members SET banned = 1 WHERE id = 'id-bob'"); bell(); await result(ALL);
  assert.deepEqual(board(await get(null, 'one')), [['ann', 1, 3]]);
  db.exec("UPDATE members SET played_by = 'id-boss' WHERE id = 'id-ann'"); cards[1].closes = new Date((now() + 900) * 1000).toISOString();
  assert.equal((await get('ann')).canPlay, false);
  assert.equal((await save('ann', ALL, { show: 'two' })).status, 403);
});
test('the page opens on the show that’s on now, then the next one, then the last one', async () => {
  assert.equal((await get()).show.id, 'one');
  bell(0); assert.equal((await get()).show.id, 'one');
  await result(ALL); assert.equal((await get()).show.id, 'two');
  assert.equal((await get(null, 'one')).show.id, 'one'); assert.equal((await get(null, 'nope')).show.id, 'two');
  assert.deepEqual((await get()).shows.map((x) => [x.id, x.state]), [['one', 'done'], ['two', 'open'], ['spring', 'open']]);
  cards.splice(0, 9); assert.equal((await get()).show, null);
});
test('deleting an account takes its picks with it', async () => {
  await save('ann', ALL); db.exec("DELETE FROM members WHERE id = 'id-ann'");
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM pickem_entries').get().n, 0);
});

/* ---------- how the fans picked ---------- */
const FIVE = ['ann', 'bob', 'mod', 'deputy', 'boss'];
test('once you save, you see how many played and how the fans split', async () => {
  for (const w of FIVE) await save(w, { ...ALL, world: w === 'ann' || w === 'bob' ? 'bo' : 'ann' });
  const { crowd } = (await get('ann')).show;
  assert.equal(crowd.players, 5);
  assert.equal(crowd.split.world.ann, 60); assert.equal(crowd.split.world.bo, 40);
  assert.equal(crowd.split.tag.ed, 100); assert.equal(crowd.split.tag.cy, 0, 'a side nobody took is still there');
});
test('the split waits for five people, so nobody can work out who picked whom', async () => {
  for (const w of FIVE.slice(0, 4)) await save(w, ALL);
  assert.deepEqual((await get('ann')).show.crowd, { players: 4, need: 5, split: {} });
  await save('boss', { world: 'ann' });
  assert.deepEqual(Object.keys((await get('ann')).show.crowd.split), ['world'], 'each match needs its own five');
});
test('before the bell the split is only for people who played, on the matches they picked', async () => {
  for (const w of FIVE) await save(w, ALL);
  assert.equal((await get()).show.crowd, null);
  await save('ann', { tag: 'ed' });
  await save('bob', ALL); await joined('zed'); await save('zed', ALL);
  assert.deepEqual(Object.keys((await get('ann')).show.crowd.split), ['tag'], 'saving one pick is no way to peek at the rest');
  bell();
  assert.deepEqual(Object.keys((await get()).show.crowd.split).sort(), ['opener', 'tag', 'world'], 'after the bell it’s for everyone');
});
test('suspended members and characters don’t count in the split', async () => {
  for (const w of FIVE) await save(w, ALL);
  db.exec("UPDATE members SET banned = 1 WHERE id = 'id-bob'"); db.exec("UPDATE members SET played_by = 'id-boss' WHERE id = 'id-mod'");
  assert.deepEqual((await get('ann')).show.crowd, { players: 3, need: 5, split: {} });
});
test('no show yet, no crowd', async () => { await save('ann', ALL); assert.equal((await get('bob')).show.crowd, null); });

/* ---------- the real cards and the page ---------- */
const real = JSON.parse(existsSync('dist/data/pickem.json') ? readFileSync('dist/data/pickem.json', 'utf8') : '[]');
test('every card is complete: a source, a bell, and sides nobody can mix up', () => {
  assert.ok(real.length);
  assert.equal(new Set(real.map((s) => s.id)).size, real.length);
  for (const s of real) {
    assert.match(s.source, /^https:\/\//); assert.match(s.closes, /T.*(Z|[+-]\d\d:\d\d)$/, 'the bell needs a time zone'); assert.ok(!Number.isNaN(Date.parse(s.closes))); assert.match(s.date, /^\d{4}-\d\d-\d\d$/);
    assert.equal(new Set(s.matches.map((m) => m.id)).size, s.matches.length);
    for (const m of s.matches) {
      assert.match(m.id, /^[a-z0-9-]+$/); assert.ok(m.sides.length > 1); assert.equal(new Set(m.sides.map((x) => x.id)).size, m.sides.length);
      for (const x of m.sides) { assert.match(x.id, /^[a-z0-9-]+$/); assert.notEqual(x.id, 'none'); for (const p of x.pics) assert.ok(existsSync(`dist${p}`), p); }
    }
  }
});
test('the pick’em has its own page, a way in, and a line in the privacy page', () => {
  const html = readFileSync('dist/pickem/index.html', 'utf8');
  assert.match(html, /<h1>Pick’em<\/h1>/); assert.match(html, /data-pickem/); assert.match(html, /No money and no prizes/);
  assert.match(readFileSync('dist/index.html', 'utf8'), /id="pickem"/); assert.match(html, /<a[^>]*href="\/pickem\/"/);
  assert.match(readFileSync('dist/privacy/index.html', 'utf8'), /Pick’em picks.*once at least five people/s);
});
