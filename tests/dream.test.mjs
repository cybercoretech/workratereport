// The dream match bracket: votes, the Sunday draw, ties and the owner's say over each new 16.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { DAY, call, db, lock, now, pool } from './helpers/forum-api.mjs';

const FIRST = { modern: ['kyle-fletcher', 'kenny-omega', 'bryan-danielson', 'konosuke-takeshita', 'mjf', 'penta', 'ricochet', 'kazuchika-okada'], classic: ['ric-flair', 'dusty-rhodes', 'steve-austin', 'the-rock', 'shawn-michaels', 'triple-h', 'undertaker', 'mick-foley'] };
const get = (who = null) => call(who, 'dream', 'GET');
const send = (who, body, extra = {}) => call(who, 'dream', 'POST', { body, ...extra });
const open = () => send('boss', { action: 'open' });
const vote = (who, match, pick) => send(who, { action: 'vote', match, pick });
const sunday = () => db.prepare("UPDATE dream_brackets SET closes = ? WHERE state = 'open'").run(now() - 5);
const last = (r) => r.bracket.rounds.at(-1);
/** Votes for the first name in every match, then the round closes. */
async function play(who = 'ann') { for (const m of last(await get(who))) assert.equal((await vote(who, m.id, m.a)).status, 200); sunday(); return get(who); }

test('the first 16 are the owner’s, and nothing opens until the owner says so', async () => {
  let r = await get();
  assert.deepEqual([r.status, r.bracket, r.draft], [200, null, undefined]);
  assert.equal((await get('ann')).draft, undefined);
  r = await get('boss');
  assert.deepEqual([r.owner, r.draft.modern, r.draft.classic], [true, FIRST.modern, FIRST.classic]);
  for (const who of ['ann', 'mod', 'deputy']) assert.equal((await send(who, { action: 'open' })).status, 403, who);
  assert.equal((await send(null, { action: 'open' })).status, 401);
  lock('boss');
  assert.deepEqual([(await get('boss')).owner, (await get('boss')).locked, (await open()).status], [false, true, 403]);
});
const crossed = (m) => FIRST.modern.includes(m.a) && FIRST.classic.includes(m.b);
test('opening draws eight matches, each one modern against classic', async () => {
  assert.equal((await open()).status, 200);
  const r = await get(), m = last(r);
  assert.equal(m.length, 8);
  assert.deepEqual(m.map((x) => x.a).sort(), [...FIRST.modern].sort());
  assert.deepEqual(m.map((x) => x.b).sort(), [...FIRST.classic].sort());
  assert.equal((await open()).status, 409);
});
test('a round closes on a Sunday night in the Pacific time zone, three to ten days away', async () => {
  await open();
  const { closes } = (await get()).bracket, days = (closes - now()) / DAY;
  assert.ok(days >= 3 && days <= 10.1, String(days));
  assert.match(new Date(closes * 1000).toLocaleString('en-US', { timeZone: 'Etc/GMT+8', weekday: 'long', hour: 'numeric' }), /^Sunday.* 11 PM$|^Sunday 11 PM$/);
});
test('one vote a member, which can change until the round closes', async () => {
  await open();
  const [m] = last(await get());
  assert.equal((await vote(null, m.id, m.a)).status, 401);
  assert.equal((await vote('ann', m.id, m.a)).status, 200);
  assert.equal((await vote('ann', m.id, m.b)).status, 200);
  const mine = last(await get('ann'))[0];
  assert.deepEqual([mine.mine, mine.votes_a, mine.votes_b], [m.b, 0, 1]);
  for (const [id, pick] of [[m.id, 'hulk-hogan'], [m.id, null], [9999, m.a], ['x', m.a]]) assert.equal((await vote('ann', id, pick)).status, 422, `${id} ${pick}`);
  assert.equal((await send('ann', { action: 'vote', match: m.id, pick: m.a }, { origin: 'https://evil.test' })).status, 403);
  sunday();
  assert.equal((await vote('bob', m.id, m.a)).status, 422);
});
test('nobody sees a score before they vote', async () => {
  await open();
  const [m, other] = last(await get());
  await vote('ann', m.id, m.a);
  for (const who of [null, 'bob', 'boss']) { const x = last(await get(who))[0]; assert.deepEqual([x.votes_a, x.votes_b], [undefined, undefined], String(who)); }
  const seen = last(await get('ann'));
  assert.equal(seen[0].votes_a, 1);
  assert.equal(seen.find((x) => x.id === other.id).votes_a, undefined);
});
test('a character can’t vote, and neither can the owner while only looking', async () => {
  await open();
  const [m] = last(await get());
  db.prepare("INSERT INTO members (id, google_sub, email, handle, display_name, role, played_by, created, updated) VALUES ('char', 'character:x', '', 'tlk', 'TLK', 'member', 'id-boss', 0, 0)").run();
  await call('boss', 'switch', 'POST', { body: { as: 'tlk' } });
  assert.equal((await vote('boss', m.id, m.a)).status, 403);
  await call('boss', 'switch', 'POST', { body: { as: 'member' } });
  assert.equal((await vote('boss', m.id, m.a)).status, 409);
});
/** Votes so that `n` modern wrestlers go through and the classics take the rest, then the round closes. */
async function split(n) { for (const [i, m] of last(await get('ann')).entries()) await vote('ann', m.id, i < n ? m.a : m.b); sunday(); return get('ann'); }
test('on Sunday the winners go into a new draw, modern against classic again', async () => {
  await open();
  const before = last(await get()), r = await split(4), won = before.map((m, i) => (i < 4 ? m.a : m.b));
  assert.deepEqual([r.bracket.round, last(r).length], [1, 4]);
  assert.ok(last(r).every(crossed));
  assert.deepEqual(last(r).flatMap((m) => [m.a, m.b]).sort(), [...won].sort());
  assert.deepEqual(r.bracket.rounds[0].map((m) => m.winner), won);
  // Everybody sees a finished round's score, and the draw stays put.
  const again = await get();
  assert.equal(again.bracket.rounds[0][0].votes_a, 1);
  assert.deepEqual(last(again).map((m) => [m.a, m.b]), last(r).map((m) => [m.a, m.b]));
});
test('when one side has more left, only the extras face their own side', async () => {
  await open();
  const r = await split(5), m = last(r);
  assert.equal(m.filter(crossed).length, 3);
  assert.ok(FIRST.modern.includes(m[3].a) && FIRST.modern.includes(m[3].b));
  assert.equal(new Set(m.flatMap((x) => [x.a, x.b])).size, 8);
});
test('a side that wins every match plays on among itself', async () => {
  await open();
  const m = last(await split(0));
  assert.deepEqual(m.flatMap((x) => [x.a, x.b]).sort(), [...FIRST.classic].sort());
});
test('the draw really is random', async () => {
  const seen = new Set();
  for (let i = 0; i < 12; i++) { await open(); seen.add(last(await get()).map((m) => m.a + m.b).join()); db.exec("DELETE FROM dream_matches; UPDATE dream_brackets SET state = 'draft', round = 0"); }
  assert.ok(seen.size > 6, `${seen.size} different draws`);
});
test('two visitors on Sunday night get one draw', async () => {
  await open();
  for (const m of last(await get('ann'))) await vote('ann', m.id, m.b);
  sunday();
  const [x, y, z] = await Promise.all([get(), get('ann'), get('bob')]);
  assert.deepEqual([x.status, y.status, z.status], [200, 200, 200]);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM dream_matches WHERE round = 1').get().n, 4);
});
test('a tie waits for the owner, who makes the call once and can say why', async () => {
  await open();
  const all = last(await get());
  for (const m of all.slice(1)) await vote('ann', m.id, m.a);
  await vote('ann', all[0].id, all[0].a); await vote('bob', all[0].id, all[0].b);
  assert.equal((await send('boss', { action: 'call', match: all[0].id, pick: all[0].b })).status, 422, 'not before the round closes');
  sunday();
  let r = await get();
  assert.deepEqual([r.bracket.round, r.bracket.waiting, last(r)[0].votes_a, last(r)[0].votes_b, last(r)[0].winner], [0, true, 1, 1, null]);
  await get();
  const told = db.prepare("SELECT text FROM member_notices WHERE member = 'id-boss' AND kind = 'dream'").all();
  assert.equal(told.length, 1); assert.match(told[0].text, /tie/);
  assert.equal((await send('mod', { action: 'call', match: all[0].id, pick: all[0].b })).status, 403);
  assert.equal((await send('boss', { action: 'call', match: all[1].id, pick: all[1].b })).status, 422, 'the fans already decided that one');
  assert.equal((await send('boss', { action: 'call', match: all[0].id, pick: 'nobody' })).status, 422);
  assert.equal((await send('boss', { action: 'call', match: all[0].id, pick: all[0].b, why: 'Better in the clutch.' })).status, 200);
  r = await get();
  assert.equal(r.bracket.round, 1);
  assert.deepEqual([r.bracket.rounds[0][0].winner, r.bracket.rounds[0][0].called, r.bracket.rounds[0][0].why], [all[0].b, true, 'Better in the clutch.']);
});
test('votes from suspended members don’t count', async () => {
  await open();
  const all = last(await get());
  for (const m of all) await vote('ann', m.id, m.a);
  await vote('bob', all[0].id, all[0].b); await vote('newbie', all[0].id, all[0].b);
  db.prepare("UPDATE members SET banned = 1 WHERE handle IN ('bob', 'newbie')").run();
  sunday();
  assert.equal((await get()).bracket.rounds[0][0].winner, all[0].a);
});
test('the final crowns a winner, and then a new 16 waits for the owner', async () => {
  await open(); await play(); await play();
  let r = await play();
  assert.equal(r.bracket.round, 3);
  const [f] = last(r);
  assert.ok(f.a !== f.b);
  r = await play();
  assert.deepEqual([r.bracket.state, r.bracket.rounds[3][0].winner, r.draft], ['done', f.a, undefined]);
  const { draft } = await get('boss');
  assert.deepEqual([draft.modern.length, draft.classic.length, new Set([...draft.modern, ...draft.classic]).size], [8, 8, 16]);
  for (const side of ['modern', 'classic']) for (const id of draft[side]) { const w = pool.find((x) => x.id === id); assert.ok(w.sides.includes(side) && w.draw, id); }
  assert.match(db.prepare("SELECT text FROM member_notices WHERE member = 'id-boss' ORDER BY rowid DESC LIMIT 1").get().text, /new 16/);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM dream_brackets').get().n, 2);
  // Last month's winner stays up until the next one opens.
  await open();
  assert.deepEqual([(await get()).bracket.state, (await get()).past[0].winner], ['open', f.a]);
});
test('the owner can swap a name or draw a new 16 before it opens, never after', async () => {
  const swap = (out, name) => send('boss', { action: 'swap', out, in: name });
  assert.equal((await swap('mjf', 'new-3')).status, 200);
  assert.ok((await get('boss')).draft.modern.includes('new-3'));
  for (const [o, i] of [['mjf', 'new-4'], ['penta', 'old-3'], ['penta', 'new-3'], ['penta', 'nobody'], ['penta', null]]) assert.equal((await swap(o, i)).status, 422, `${o} ${i}`);
  assert.equal((await send('ann', { action: 'swap', out: 'penta', in: 'new-5' })).status, 403);
  assert.equal((await send('boss', { action: 'shuffle' })).status, 200);
  assert.ok((await get('boss')).draft.modern.every((id) => /^new|both/.test(id)));
  await open();
  assert.equal((await swap('new-1', 'new-2')).status, 409);
  assert.equal((await send('boss', { action: 'shuffle' })).status, 409);
  assert.equal((await send('boss', { action: 'nonsense' })).status, 422);
});
test('each match has a forum topic, which starts with the first post', async () => {
  await open();
  const [m] = last(await get()), id = `dream-${m.id}`;
  assert.equal(m.thread, null);
  assert.equal((await call('ann', 'match', 'POST', { id: 'dream-999', body: { body: 'Hello there' } })).status, 404);
  const r = await call('ann', 'match', 'POST', { id, body: { body: 'This one is easy.' } });
  assert.equal(r.status, 201);
  assert.equal(last(await get())[0].thread, r.thread);
  assert.match((await call('ann', 'thread', 'GET', { id: r.thread })).thread.title, /^Dream match: .+ vs\. .+/);
});

/* ---------- the built page ---------- */
test('everybody who can be drawn has a page and a picture we may use', () => {
  const all = JSON.parse(readFileSync('dist/data/dream.json', 'utf8')), ids = all.map((w) => w.id);
  for (const side of ['modern', 'classic']) { assert.ok(all.filter((w) => w.draw && w.sides.includes(side)).length > 40, side); for (const id of FIRST[side]) assert.ok(all.find((w) => w.id === id)?.sides.includes(side), id); }
  for (const w of all) { assert.ok(existsSync(`dist/wrestlers/${w.id}/index.html`), w.id); assert.ok(existsSync(`dist${w.src}`), w.src); assert.ok(w.credit && w.license && w.source, w.id); }
  // Memorial pages stay quiet: nobody on them is put in a vote by chance.
  const gone = JSON.stringify(JSON.parse(readFileSync('src/data/tributes.json', 'utf8')));
  assert.deepEqual(all.filter((w) => w.draw && gone.includes(`"${w.id}"`)).map((w) => w.id), []);
  assert.equal(new Set(ids).size, ids.length);
});
test('the page is in the menu and on the main page, and the older photos are credited', () => {
  const page = readFileSync('dist/dream/index.html', 'utf8');
  assert.match(page, /<h1[^>]*>Modern vs\. Classic/); assert.match(page, /dream\.js/);
  assert.match(readFileSync('dist/index.html', 'utf8').split('<main')[1], /href="\/dream\/"/);
  assert.match(page.split('<main')[0], /href="\/dream\/"/);
  const credits = readFileSync('dist/credits/index.html', 'utf8');
  for (const p of Object.values(JSON.parse(readFileSync('src/data/dream-photos.json', 'utf8')))) assert.ok(credits.includes(p.src), p.src);
});

/* ---------- The Ref's announcements ---------- */
const topic = async (who = 'ann') => { const id = db.prepare("SELECT id FROM forum_threads WHERE match_id = 'draw-1'").get()?.id; return id ? call(who, 'thread', 'GET', { id }) : null; };
test('The Ref announces the first draw in the Main Event room, once', async () => {
  assert.equal(await topic(), null);
  await open();
  const all = last(await get()); await get('ann');
  const t = await topic();
  assert.deepEqual([t.thread.room, t.thread.match, t.thread.posts, t.posts.length], ['main-event', null, 1, 1]);
  assert.match(t.thread.title, /^Dream matches: Modern vs\. Classic, \w+ \d{4}$/);
  assert.deepEqual([t.thread.author.name, t.posts[0].author.name, t.posts[0].author.avatar, t.posts[0].author.bot, t.posts[0].author.handle], ['The Ref', 'The Ref', 'preset:the-ref', true, undefined]);
  assert.equal(t.posts[0].body.match(/ vs\. /g).length, all.length); assert.doesNotMatch(t.posts[0].body, /### /);
  assert.match(t.posts[0].body, /Sunday, \w+ \d+/); assert.match(t.posts[0].body, /\/dream\//);
  assert.equal((await call('ann', 'threads', 'GET', { query: '?view=latest' })).threads[0].last_by, 'The Ref');
});
test('a bracket that opened before The Ref was watching still gets its topic', async () => {
  await open(); db.exec("DELETE FROM forum_threads; DELETE FROM staff_log WHERE action = 'ref-draw'");
  await Promise.all([get(), get('ann'), get('bob')]);
  assert.equal((await topic()).posts.length, 1);
});
test('each Sunday The Ref posts the results and the new draw in the same topic, then the winner', async () => {
  await open(); await play();
  let t = await topic();
  assert.equal(t.posts.length, 2); assert.match(t.posts[1].body, /100%/); assert.match(t.posts[1].body, /quarterfinals/i);
  assert.equal(t.posts[1].body.match(/ beat /g).length, 8); assert.equal(t.posts[1].body.match(/ vs\. /g).length, 4);
  await play(); await play(); await play();
  t = await topic();
  assert.equal(t.posts.length, 5); assert.equal(t.thread.posts, 5);
  assert.match(t.posts[4].body, /wins the bracket/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM forum_threads WHERE match_id LIKE 'draw-%'").get().n, 1);
});
test('a tie holds the announcement until the owner calls it, and says who called it', async () => {
  await open();
  const all = last(await get());
  for (const m of all.slice(1)) await vote('ann', m.id, m.a);
  sunday(); await get();
  assert.equal((await topic()).posts.length, 1);
  await send('boss', { action: 'call', match: all[0].id, pick: all[0].b, why: 'Heart.' });
  const t = await topic();
  assert.equal(t.posts.length, 2); assert.match(t.posts[1].body, /Darkstar’s call/);
});
test('nobody else’s post is ever shown as The Ref’s, and the staff can still take one of his down', async () => {
  await open();
  const { thread, posts } = await topic();
  const r = await call('bob', 'thread', 'POST', { id: thread.id, body: { body: 'My pick is easy.' } });
  db.prepare("DELETE FROM member_sessions WHERE member = 'id-bob'").run(); db.prepare("UPDATE forum_posts SET author = NULL WHERE id = ?").run(r.post);
  assert.equal((await topic()).posts.find((p) => p.id === r.post).author, null);
  assert.equal((await call('mod', 'post', 'PATCH', { id: posts[0].id, body: { state: 'hidden' } })).status, 200);
  assert.equal((await topic()).posts[0].body, '');
});
