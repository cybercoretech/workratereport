// The control page: first posts wait for the staff, the site's switches,
// finding topics and members, strikes, undo, and who may see what.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAY, ai, call, db, env, hold, join, lock, now, start } from './helpers/forum-api.mjs';

const one = (sql, ...a) => db.prepare(sql).get(...a);
const flip = (who, name, on) => call(who, 'control', 'POST', { body: { action: 'switch', name, on } });
const mod = (who, action, handle, body = {}) => call(who, 'mod', 'POST', { body: { action, handle, reason: 'House rules', ...body } });
const topic = (who, body = {}) => call(who, 'threads', 'POST', { body: { room: 'main-event', title: 'Hi from Ohio', body: 'Fan since 1984.', ...body } });
const reply = (who, id, body = 'A reply') => call(who, 'thread', 'POST', { id, body: { body } });
const put = (who, id, state) => call(who, 'post', 'PATCH', { id, body: { state } });

/* ---------- first posts ---------- */
test('a new member’s first topic waits, and approving it opens the door', async () => {
  hold(true);
  const r = await topic('ann');
  assert.equal(r.status, 202); assert.match(r.held, /first post/i);
  assert.equal((await call('bob', 'thread', 'GET', { id: r.id })).status, 404);
  const [card] = (await call('mod', 'mod', 'GET')).reports;
  assert.deepEqual([card.first, card.handle, card.state, card.title], [true, 'ann', 'hidden', 'Hi from Ohio']);
  assert.equal((await put('mod', card.post, 'ok')).status, 200);
  assert.equal((await call('bob', 'thread', 'GET', { id: r.id })).posts[0].body, 'Fan since 1984.');
  assert.equal((await call('mod', 'mod', 'GET')).reports.length, 0);
  const [n] = (await call('ann', 'me', 'GET')).member.notices;
  assert.equal(n.kind, 'first'); assert.doesNotMatch(n.text, /sorry/i);
  assert.equal((await topic('ann', { title: 'Second topic' })).status, 201);
});
test('a first reply waits too, and only one can wait at a time', async () => {
  const id = await start('bob'); hold(true);
  assert.equal((await reply('ann', id)).status, 202);
  const again = await reply('ann', id, 'Hello? Anyone?');
  assert.equal(again.status, 409); assert.match(again.error, /waiting/);
  assert.equal((await topic('ann')).status, 409);
});
test('saying no tells the writer, and their next try waits again', async () => {
  const id = await start('bob'); hold(true);
  const { post } = await reply('ann', id), [card] = (await call('mod', 'mod', 'GET')).reports;
  assert.equal((await call('mod', 'mod', 'POST', { body: { action: 'resolve', report: card.id } })).status, 200);
  assert.equal(one('SELECT state FROM forum_posts WHERE id = ?', post).state, 'hidden');
  assert.equal(one("SELECT kind FROM member_notices WHERE member = 'id-ann'").kind, 'first-no');
  assert.equal((await reply('ann', id, 'Trying again')).status, 202);
});
test('deleting a waiting post takes it off the list', async () => {
  const id = await start('bob'); hold(true);
  const { post } = await reply('ann', id);
  assert.equal((await call('ann', 'post', 'DELETE', { id: post })).status, 200);
  assert.equal((await call('mod', 'mod', 'GET')).reports.length, 0);
  assert.equal((await reply('ann', id)).status, 202);
});
test('people who already posted, the staff and characters don’t wait', async () => {
  const id = await start('bob'); hold(true);
  assert.equal((await reply('bob', id)).status, 201);
  for (const who of ['mod', 'boss']) { lock(who); assert.equal((await reply(who, id)).status, 201, who); }
});
test('The Ref still hides bad first posts, and says what worried it about the others', async () => {
  const id = await start('bob'); hold(true);
  ai.say = 'unsafe\nS10';
  await reply('ann', id);
  assert.equal(one('SELECT reason FROM forum_reports').reason, '[ref] Hidden for hate speech');
  ai.say = 'unsafe\nS7';
  await reply('newbie', id);
  assert.match(one('SELECT reason FROM forum_reports ORDER BY id DESC').reason, /First post: Possible private details/);
});
test('approving a first post approves its pictures', async () => {
  const id = await start('bob'); hold(true);
  const { post } = await reply('ann', id);
  db.prepare("INSERT INTO forum_pictures (id, member, post, state, created) VALUES ('tok', 'id-ann', ?, 'held', ?)").run(post, now());
  await put('mod', post, 'ok');
  assert.equal(one('SELECT state FROM forum_pictures').state, 'ok');
});

/* ---------- switches ---------- */
test('only the owner, unlocked, can see the numbers or flip a switch', async () => {
  for (const who of [null, 'ann', 'mod', 'deputy']) {
    assert.equal((await call(who, 'control', 'GET')).status, 403, String(who));
    assert.ok([401, 403].includes((await flip(who, 'posting', false)).status), String(who));
  }
  lock('boss');
  assert.deepEqual([(await call('boss', 'control', 'GET')).locked, (await flip('boss', 'posting', false)).locked], [true, true]);
  assert.equal(one("SELECT COUNT(*) AS n FROM site_switches WHERE name = 'posting'").n, 0);
});
test('switches start where they should, and each flip is logged', async () => {
  db.exec('DELETE FROM site_switches');
  assert.deepEqual((await call('boss', 'control', 'GET')).switches, { hold_first: true, posting: true, signups: true });
  assert.equal((await flip('boss', 'hold_first', false)).status, 200);
  assert.equal((await call('boss', 'control', 'GET')).switches.hold_first, false);
  assert.equal((await flip('boss', 'nonsense', true)).status, 422);
  assert.equal((await flip('boss', 'posting', 'yes')).status, 422);
  assert.deepEqual({ ...one('SELECT action, detail FROM staff_log ORDER BY id DESC') }, { action: 'setting', detail: 'hold_first off' });
});
test('pausing stops new posts and edits, but not the staff or reading', async () => {
  const id = await start(), post = one('SELECT id FROM forum_posts').id;
  await flip('boss', 'posting', false);
  assert.equal((await reply('bob', id)).status, 503);
  assert.equal((await topic('bob')).status, 503);
  assert.equal((await call('ann', 'post', 'PATCH', { id: post, body: { body: 'Changed my mind' } })).status, 503);
  assert.equal((await reply('mod', id)).status, 201);
  assert.equal((await call('bob', 'thread', 'GET', { id })).status, 200);
});
test('with sign-ups off nobody new gets in, but members and the owner do', async (t) => {
  await flip('boss', 'signups', false);
  Object.assign(env, { GOOGLE_CLIENT_ID: 'x', GOOGLE_CLIENT_SECRET: 'y', ADMIN_GOOGLE_SUB: 'sub-new-owner' });
  let sub = 'sub-stranger';
  t.mock.method(globalThis, 'fetch', async (u) => Response.json(String(u).includes('userinfo') ? { sub, email: 'x@private.test', email_verified: true } : { access_token: 'a' }));
  const { createHash } = await import('node:crypto');
  const signIn = async () => {
    db.prepare("INSERT INTO oauth_states (state, browser_hash, verifier, return_to, expires) VALUES ('s', ?, 'v', '/', ?)").run(createHash('sha256').update('b').digest('base64url'), now() + 60);
    return (await call(null, 'callback', 'GET', { query: '?state=s&code=c', cookie: 'wr_oauth=b' })).status;
  };
  assert.equal(await signIn(), 503);
  assert.equal(one("SELECT COUNT(*) AS n FROM members WHERE google_sub = 'sub-stranger'").n, 0);
  sub = 'sub-ann'; assert.equal(await signIn(), 302);
  sub = 'sub-new-owner'; assert.equal(await signIn(), 302);
});

/* ---------- numbers ---------- */
test('the numbers count people and visible posts, not characters', async () => {
  const before = (await call('boss', 'control', 'GET')).numbers;
  join('fresh', 'member', 60); await start('ann');
  db.prepare("INSERT INTO members (id, google_sub, email, handle, played_by, created, updated) VALUES ('c', 'character:c', '', 'heel', 'id-boss', ?, ?)").run(now(), now());
  const n = (await call('boss', 'control', 'GET')).numbers;
  assert.deepEqual([n.members - before.members, n.members_day - before.members_day, n.topics, n.posts, n.posts_day], [1, 1, 1, 1, 1]);
  assert.deepEqual([n.tryouts, n.seats, n.votes], [0, 0, 0]);
});

/* ---------- finding things ---------- */
test('the staff can find any topic, removed ones too; members can’t', async () => {
  const id = await start(); await call('mod', 'thread', 'PATCH', { id, body: { hidden: true } });
  assert.equal((await call('ann', 'find', 'GET', { query: '?topics=opener' })).status, 403);
  for (const q of ['opener', String(id), `https://workratereport.com/forum/t/${id}/`]) {
    const { topics } = await call('mod', 'find', 'GET', { query: `?topics=${encodeURIComponent(q)}` });
    assert.deepEqual(topics.map((t) => [t.id, t.hidden]), [[id, true]], q);
  }
  assert.equal((await call('mod', 'find', 'GET', { query: '?topics=%25' })).topics.length, 0);
});
test('the staff can find members by name, and never see an email', async () => {
  db.prepare("UPDATE members SET display_name = 'Annie Oakley' WHERE handle = 'ann'").run();
  assert.equal((await call('ann', 'find', 'GET', { query: '?members=ann' })).status, 403);
  const r = await call('mod', 'find', 'GET', { query: '?members=oakley' });
  assert.deepEqual(r.members.map((m) => m.handle), ['ann']);
  assert.doesNotMatch(JSON.stringify(r), /private\.test|sub-ann/);
  assert.equal((await call('mod', 'find', 'GET', { query: '?members=' })).members[0].handle, 'newbie');
});

/* ---------- strikes and undo ---------- */
test('three strikes: warning, a week out, then gone', async () => {
  const next = async (who = 'boss') => (await call(who, 'mod', 'GET', { query: '?member=ann' })).next;
  assert.deepEqual(await next(), { strikes: 0, action: 'warn', days: 0 });
  await mod('mod', 'warn', 'ann');
  assert.deepEqual(await next(), { strikes: 1, action: 'ban', days: 7 });
  await mod('mod', 'ban', 'ann', { days: 7 });
  assert.deepEqual(await next(), { strikes: 2, action: 'ban', days: 0 });
  assert.deepEqual(await next('mod'), { strikes: 2, action: 'ban', days: 30 });
  db.prepare('UPDATE staff_log SET created = ?').run(now() - 366 * DAY);
  assert.equal((await next()).strikes, 0);
});
test('a strike that was lifted by the staff doesn’t count', async () => {
  await mod('mod', 'ban', 'ann', { days: 7 }); await mod('mod', 'unban', 'ann');
  assert.equal((await call('boss', 'mod', 'GET', { query: '?member=ann' })).next.strikes, 0);
});
test('undoing a warning takes the strike and its message away', async () => {
  await mod('mod', 'warn', 'ann'); assert.equal((await call('mod', 'mod', 'GET', { query: '?member=ann' })).next.strikes, 1);
  await call('mod', 'mod', 'POST', { body: { action: 'unwarn', handle: 'ann' } });
  assert.equal((await call('mod', 'mod', 'GET', { query: '?member=ann' })).next.strikes, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM member_notices WHERE member = 'id-ann' AND kind = 'warn'").get().n, 0);
});
test('history offers Undo only for the latest move, and only when it can be undone', async () => {
  const id = await start(), post = one('SELECT id FROM forum_posts').id;
  await put('mod', post, 'hidden'); await put('mod', post, 'ok'); await put('mod', post, 'hidden');
  await mod('mod', 'mute', 'bob', { days: 1 }); await mod('mod', 'warn', 'bob');
  await call('mod', 'thread', 'PATCH', { id, body: { locked: true } });
  const { entries } = await call('boss', 'log', 'GET');
  assert.deepEqual(entries.map((e) => [e.action, e.undo ?? null]), [['topic', null], ['warn', 'unwarn'], ['mute', 'unmute'], ['hide', 'restore'], ['restore', null], ['hide', null]]);
});

/* ---------- the page ---------- */
test('the page itself holds nothing private, and stays out of search engines', () => {
  const html = readFileSync('dist/forum/mod/index.html', 'utf8');
  assert.match(html, /noindex/);
  assert.doesNotMatch(html.split('<main')[1].split('</main>')[0], /Pause posting|Hold first posts/);
  assert.match(readFileSync('dist/forum/rules/index.html', 'utf8'), /first post/i);
});
