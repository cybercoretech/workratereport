// Live forum watch: the staff's running view, its warnings, and phone alerts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ai, call, db, env, hold, join, lock, now, start } from './helpers/forum-api.mjs';

const watch = (who) => call(who, 'watch', 'GET');
const reply = (who, id, body) => call(who, 'thread', 'POST', { id, body: { body } });
const flood = (id, who, n, ago = 0) => { for (let i = 0; i < n; i++) db.prepare("INSERT INTO forum_posts (thread, author, body, created, state) VALUES (?, ?, ?, ?, 'ok')").run(id, `id-${who}`, `Post ${i}`, now() - ago); };
/** Catches what would go to the owner's phone. */
function phone(t, fails = false) {
  const sent = []; env.OWNER_PUSH_URL = 'https://push.test/secret-channel';
  t.mock.method(globalThis, 'fetch', async (u, o) => { sent.push({ u: String(u), body: String(o.body), headers: o.headers }); if (fails) throw new Error('down'); return new Response(); });
  return sent;
}

test('only staff with their tools unlocked can watch', async () => {
  assert.equal((await watch(null)).status, 403); assert.equal((await watch('ann')).status, 403);
  lock('mod'); assert.equal((await watch('mod')).locked, true);
  assert.equal((await watch('deputy')).status, 200);
});
test('it shows the newest posts first, hidden ones too, but not deleted ones', async () => {
  const id = await start(); const a = await reply('bob', id, 'Owen was better.');
  ai.say = 'unsafe\nS10'; await reply('newbie', id, 'Something awful'); ai.say = 'safe';
  const { post } = await reply('bob', id, 'Never mind'); await call('bob', 'post', 'DELETE', { id: post });
  const r = await watch('mod');
  assert.deepEqual(r.posts.map((p) => [p.handle, p.state, p.text]), [['newbie', 'hidden', 'Something awful'], ['bob', 'ok', 'Owen was better.'], ['ann', 'ok', 'Mine is Bret and Owen.']]);
  assert.equal(r.posts[1].id, a.post); assert.equal(r.waiting, 1);
  assert.doesNotMatch(JSON.stringify(r), /private\.test|sub-/);
});
test('long posts are cut short', async () => {
  const id = await start(); await reply('bob', id, 'word '.repeat(300));
  assert.ok((await watch('mod')).posts[0].text.length <= 241);
});
test('it says who is here, and only counts people with private profiles', async () => {
  db.prepare("UPDATE members SET last_seen = ? WHERE handle IN ('ann', 'bob')").run(now() - 60);
  db.prepare("UPDATE members SET visibility = 'private' WHERE handle = 'bob'").run();
  const r = await watch('mod');
  assert.equal(r.online, 2); assert.deepEqual(r.here.map((m) => m.handle), ['ann']);
});
test('a quiet forum has no warnings', async () => { await start(); assert.deepEqual((await watch('mod')).warnings, []); });
test('it warns about one member flooding, a rush of posts, sign-ups and hidden posts', async () => {
  const id = await start(); flood(id, 'bob', 12);
  assert.deepEqual((await watch('mod')).warnings.map((w) => [w.kind, w.handle]), [['flood', 'bob']]);
  for (const who of ['ann', 'newbie', 'mod', 'deputy']) flood(id, who, 8);
  for (let i = 0; i < 10; i++) join(`new-${i}`, 'member', 60);
  for (let i = 0; i < 5; i++) db.prepare("INSERT INTO staff_log (action, created) VALUES ('ref-hide', ?)").run(now());
  assert.deepEqual((await watch('mod')).warnings.map((w) => w.kind).sort(), ['flood', 'hidden', 'rush', 'signups']);
});
test('old floods don’t warn', async () => { flood(await start(), 'bob', 40, 3600 * 2); assert.deepEqual((await watch('mod')).warnings, []); });

test('the phone hears about held posts and reports, without names or words', async (t) => {
  const id = await start(), sent = phone(t); hold(true);
  assert.equal((await reply('bob', id, 'My very first secret words')).status, 202);
  db.exec("DELETE FROM rate_limits WHERE bucket = 'phone'");
  await call('newbie', 'report', 'POST', { body: { post: 1, reason: 'He insulted my mother' } });
  assert.equal(sent.length, 2);
  assert.doesNotMatch(JSON.stringify(sent.map((x) => [x.body, x.headers])), /\bann\b|bob|newbie|secret words|insulted/);
  for (const x of sent) assert.equal(x.headers.Click, 'https://workratereport.com/forum/mod/');
});
test('it buzzes at most once in ten minutes, and never without an address', async (t) => {
  const id = await start(), sent = phone(t); ai.say = 'unsafe\nS10';
  await reply('ann', id, 'Bad one'); await reply('bob', id, 'Bad two');
  assert.equal(sent.length, 1);
  delete env.OWNER_PUSH_URL; db.exec("DELETE FROM rate_limits WHERE bucket = 'phone'");
  await reply('ann', id, 'Bad three'); assert.equal(sent.length, 1);
});
test('a broken phone service never breaks a post', async (t) => {
  const id = await start(); phone(t, true); hold(true);
  assert.equal((await reply('bob', id, 'Hello')).status, 202);
});

/* ---------- the owner's test button ---------- */
const testAlert = (who = 'boss') => call(who, 'control', 'POST', { body: { action: 'phone' } });
/** ntfy answering in a certain way. */
const ntfy = (t, status, body = {}) => { const to = []; t.mock.method(globalThis, 'fetch', async (u) => { to.push(String(u)); return new Response(JSON.stringify(body), { status }); }); return to; };
test('the test button says when the alert went through, and only the owner has it', async (t) => {
  env.OWNER_PUSH_URL = 'https://push.test/secret-channel'; const to = ntfy(t, 200);
  assert.equal((await testAlert('deputy')).status, 403); assert.equal(to.length, 0);
  const r = await testAlert(); assert.equal(r.sent, true); assert.equal(to.length, 1);
});
test('it says why an alert failed, without the address', async (t) => {
  env.OWNER_PUSH_URL = 'https://push.test/secret-channel'; ntfy(t, 429, { error: 'limit reached: secret-channel' });
  const r = await testAlert(); assert.equal(r.sent, false); assert.match(r.why, /429/); assert.doesNotMatch(JSON.stringify(r), /secret-channel/);
});
test('it says when no address is set', async () => {
  delete env.OWNER_PUSH_URL; const r = await testAlert(); assert.equal(r.sent, false); assert.match(r.why, /address/i);
});
test('a pasted address with spaces, quotes or only the channel name still works', async (t) => {
  const to = ntfy(t, 200);
  for (const v of [' https://ntfy.sh/abc-123\n', '"https://ntfy.sh/abc-123"', 'abc-123', 'ntfy.sh/abc-123']) { env.OWNER_PUSH_URL = v; assert.equal((await testAlert()).sent, true, v); }
  assert.deepEqual([...new Set(to)], ['https://ntfy.sh/abc-123']);
});
test('testing doesn’t use up the real alert', async (t) => {
  const id = await start(); env.OWNER_PUSH_URL = 'https://push.test/c'; const to = ntfy(t, 200);
  await testAlert(); ai.say = 'unsafe\nS10'; await reply('ann', id, 'Bad one'); assert.equal(to.length, 2);
});
