// Live forum watch: the staff's running view, and its warnings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ai, call, db, join, lock, now, start } from './helpers/forum-api.mjs';

const watch = (who) => call(who, 'watch', 'GET');
const reply = (who, id, body) => call(who, 'thread', 'POST', { id, body: { body } });
const flood = (id, who, n, ago = 0) => { for (let i = 0; i < n; i++) db.prepare("INSERT INTO forum_posts (thread, author, body, created, state) VALUES (?, ?, ?, ?, 'ok')").run(id, `id-${who}`, `Post ${i}`, now() - ago); };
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
