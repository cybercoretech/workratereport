// [Admin], [SuperMod] and [Mod] come from the member's role, never from a typed name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { call, db, start } from './helpers/forum-api.mjs';

const rename = (who, display_name) => call(who, 'me', 'PATCH', { body: { display_name } });
const saved = (who) => db.prepare('SELECT display_name AS n FROM members WHERE handle = ?').get(who).n;

test('members can’t type a staff label into their name', async () => {
  for (const n of ['Bob [Admin]', 'Bob (Admin)', 'Admin Bob', 'BobAdmin', 'Bob [Adm1n]', 'Bob [Аdmin]', 'Bob - Mod', '[Mod] Bob', 'Bob [Owner]', 'Bob {Founder}', 'Bob [S t a f f]', 'Bob 【Admin】', 'Bob <Official>', 'Super Mod Bob'])
    assert.equal((await rename('bob', n)).status, 422, n);
  assert.equal(saved('bob'), '');
});
test('ordinary names still work', async () => {
  for (const n of ['Bob', 'Badminton Bob', 'Modern Bob', 'Modesto Mike', 'Bob [Tampa]', 'Bob (WCW fan)', 'Owner of a Lonely Heart', 'The Nomad'])
    assert.equal((await rename('bob', n)).status, 200, n);
});
test('a handle can’t carry a label either', async () => {
  for (const handle of ['bob-admin', 'bob_mod', 'admin-bob', 'staff_bob']) assert.equal((await call('bob', 'me', 'PATCH', { body: { handle } })).status, 422, handle);
});
test('moderators can’t promote themselves by name', async () => {
  assert.equal((await rename('mod', 'Mod [Admin]')).status, 422);
});
test('the owner’s typed label is dropped, so it never shows twice', async () => {
  assert.equal((await rename('boss', 'Darkstar [Admin]')).status, 200); assert.equal(saved('boss'), 'Darkstar');
});
test('posts and topics carry the label for the member’s role', async () => {
  const id = await start('boss');
  for (const who of ['deputy', 'mod', 'bob']) await call(who, 'thread', 'POST', { id, body: { body: `Hello from ${who}` } });
  const r = await call(null, 'thread', 'GET', { id });
  assert.deepEqual(r.posts.map((p) => p.author.staff), ['Admin', 'SuperMod', 'Mod', undefined]);
  assert.equal(r.thread.author.staff, 'Admin');
});
test('losing the role loses the label at once', async () => {
  const id = await start('mod'); db.exec("UPDATE members SET role = 'member' WHERE handle = 'mod'");
  assert.equal((await call(null, 'thread', 'GET', { id })).posts[0].author.staff, undefined);
});
test('a character never gets a staff label', async () => {
  const id = await start('deputy'); db.exec("UPDATE members SET played_by = 'id-boss' WHERE handle = 'deputy'");
  const r = await call(null, 'thread', 'GET', { id });
  assert.equal(r.posts[0].author.staff, undefined); assert.equal(r.thread.author.staff, undefined);
});

/* ---------- online now ---------- */
const seen = (who, ago) => db.prepare('UPDATE members SET last_seen = ? WHERE handle = ?').run(Math.floor(Date.now() / 1000) - ago, who);
const author = async (id) => (await call(null, 'thread', 'GET', { id })).posts[0].author;
test('a member seen in the last 15 minutes shows as online', async () => {
  const id = await start(); seen('ann', 60); assert.equal((await author(id)).online, true);
  seen('ann', 16 * 60); assert.equal((await author(id)).online, undefined);
});
test('only public profiles show as online', async () => {
  const id = await start(); seen('ann', 60);
  for (const v of ['members', 'private']) { db.prepare("UPDATE members SET visibility = ? WHERE handle = 'ann'").run(v); assert.equal((await author(id)).online, undefined, v); }
});
test('reading a topic counts as being online', async () => {
  const id = await start(); seen('ann', 3600); await call('ann', 'thread', 'GET', { id });
  assert.equal((await author(id)).online, true);
});
