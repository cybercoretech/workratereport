// Forum rooms: who can add, suggest, change and close them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { ai, call, db, join, lock, now, start } from './helpers/forum-api.mjs';

const get = (who = null, query = '') => call(who, 'rooms', 'GET', { query });
const send = (who, body) => call(who, 'rooms', 'POST', { body });
const NEW = { action: 'add', name: 'Women’s Wrestling', note: 'Every era, every company', group: 'The eras', icon: 'queen', min: 0 };
const add = (who, extra = {}) => send(who, { ...NEW, ...extra });
const ids = async (who = null) => (await get(who)).rooms.map((r) => r.id);
/** Gives a member this many posts. */
const posts = (who, n) => { const t = db.prepare("INSERT INTO forum_threads (room, title, created, last_post) VALUES ('vault', 'Filler', 1, 1) RETURNING id").get().id; for (let i = 0; i < n; i++) db.prepare("INSERT INTO forum_posts (thread, author, body, created) VALUES (?, ?, 'Hi', 1)").run(t, `id-${who}`); };
const state = (id) => db.prepare('SELECT state FROM forum_rooms WHERE id = ?').get(id)?.state;

test('the table starts with the rooms the site was built with, in the same order', async () => {
  const built = JSON.parse(readFileSync('functions/_lib/rooms.json', 'utf8')), { rooms } = await get();
  assert.deepEqual(rooms.map(({ id, name, note, group, icon }) => ({ id, name, note, group, icon })), built);
});
test('each level gets what it’s allowed: add, suggest or nothing', async () => {
  posts('bob', 400); posts('newbie', 399);
  const may = {}; for (const w of ['boss', 'deputy', 'mod', 'bob', 'newbie', 'ann']) may[w] = (await get(w)).may;
  assert.deepEqual(may, { boss: 'add', deputy: 'add', mod: 'ask', bob: 'ask', newbie: null, ann: null });
  assert.equal((await get()).may, null);
  lock('deputy'); assert.equal((await get('deputy')).may, 'locked');
  assert.equal((await add('deputy')).status, 403);
  assert.equal((await add(null)).status, 401); assert.equal((await add('ann')).status, 403);
  db.exec("UPDATE members SET played_by = 'id-boss' WHERE id = 'id-bob'"); assert.equal((await add('bob')).status, 403, 'characters don’t open rooms');
});
test('the owner and the SuperMod open a room right away, and it works like any other', async () => {
  const r = await add('deputy');
  assert.deepEqual([r.status, r.room.id, r.room.state], [201, 'womens-wrestling', 'open']);
  const { rooms } = await get();
  assert.equal(rooms[rooms.findIndex((x) => x.id === 'womens-wrestling') - 1].id, 'world', 'last in its section');
  const id = await start('ann', { room: 'womens-wrestling', title: 'Bull Nakano appreciation' });
  assert.ok(id);
  assert.equal((await call(null, 'thread', 'GET', { id })).thread.room_name, 'Women’s Wrestling');
  assert.equal((await call(null, 'front', 'GET')).rooms.find((x) => x.id === 'womens-wrestling').threads, 1);
  assert.equal((await call('mod', 'thread', 'PATCH', { id, body: { room: 'vault' } })).status, 200);
  assert.equal((await call('mod', 'thread', 'PATCH', { id, body: { room: 'womens-wrestling' } })).status, 200);
  assert.match(db.prepare("SELECT detail FROM staff_log WHERE action = 'room'").get().detail, /Women’s Wrestling/);
});
test('a suggestion waits, stays off the lists, and opens when the owner or SuperMod says yes', async () => {
  const r = await add('mod', { min: 400 });
  assert.deepEqual([r.status, r.room.state], [202, 'asked']);
  assert.ok(!(await ids()).includes('womens-wrestling')); assert.ok(!(await ids('mod')).includes('womens-wrestling'));
  assert.equal(await start('ann', { room: 'womens-wrestling' }), undefined);
  assert.equal((await call(null, 'threads', 'GET', { query: '?room=womens-wrestling' })).status, 404);
  assert.equal((await add('mod', { name: 'Another one' })).status, 409, 'one at a time');
  const { asked } = await get('deputy', '?manage=1');
  assert.deepEqual([asked.length, asked[0].by.handle, asked[0].min], [1, 'mod', 0]);
  assert.equal((await send('mod', { action: 'yes', id: 'womens-wrestling' })).status, 403);
  assert.equal((await send('deputy', { action: 'yes', id: 'womens-wrestling' })).status, 200);
  assert.ok((await ids()).includes('womens-wrestling'));
  assert.match(db.prepare("SELECT text FROM member_notices WHERE member = 'id-mod' AND kind = 'room'").get().text, /open/);
  assert.equal((await send('deputy', { action: 'yes', id: 'womens-wrestling' })).status, 409);
});
test('a no tells the member, and they can suggest something else', async () => {
  await add('mod'); assert.equal((await send('boss', { action: 'no', id: 'womens-wrestling' })).status, 200);
  assert.equal(state('womens-wrestling'), 'no');
  assert.match(db.prepare("SELECT text FROM member_notices WHERE member = 'id-mod'").get().text, /Women’s Wrestling/);
  assert.equal((await add('mod', { name: 'Tag Teams' })).status, 202);
  assert.equal((await add('boss')).status, 201, 'a name that was turned down can still be used');
});
test('names, descriptions, sections and icons are checked', async () => {
  for (const bad of [{ name: 'ab' }, { name: 'x'.repeat(41) }, { name: '???' }, { note: 'no' }, { note: 'x'.repeat(91) }, { group: 'Nope' }, { icon: '../secret' }, { icon: 'darkstar' }, { min: 7 }, { min: '10' }]) assert.equal((await add('boss', bad)).status, 422, JSON.stringify(bad));
  assert.equal((await add('boss', { name: 'the vault' })).status, 409, 'two rooms can’t share a name');
  assert.equal((await add('boss', { name: 'Matches' })).room.id, 'matches-2', 'an address is never reused');
});
test('The Ref reads a suggestion before the staff see it', async () => {
  ai.say = 'unsafe\nS10';
  assert.equal((await add('mod')).status, 202, 'unlocked staff are trusted');
  posts('bob', 400);
  assert.equal((await add('bob', { name: 'Awful room' })).status, 422);
  assert.equal(state('awful-room'), undefined);
});
test('a room can need a rank before you start topics, and anyone can still reply', async () => {
  await add('boss', { min: 10 });
  const no = await call('ann', 'threads', 'POST', { body: { room: 'womens-wrestling', title: 'Hello there', body: 'Hi all' } });
  assert.equal(no.status, 403); assert.match(no.error, /10 posts/);
  const id = await start('mod', { room: 'womens-wrestling' }); assert.ok(id);
  assert.equal((await call('ann', 'thread', 'POST', { id, body: { body: 'Count me in' } })).status, 201);
  posts('ann', 10); assert.ok(await start('ann', { room: 'womens-wrestling' }));
});
test('only the owner changes, moves, closes and reopens rooms', async () => {
  for (const action of ['edit', 'up', 'close', 'open']) assert.equal((await send('deputy', { ...NEW, action, id: 'vault' })).status, 403, action);
  assert.equal((await send('boss', { ...NEW, action: 'edit', id: 'vault', name: 'The Old Days' })).status, 200);
  assert.equal((await get()).rooms.find((r) => r.id === 'vault').name, 'The Old Days');
  await send('boss', { action: 'up', id: 'world' });
  assert.deepEqual((await ids()).slice(3, 5), ['modern', 'world']);
  await send('boss', { action: 'up', id: 'modern' }); assert.equal((await ids())[3], 'modern', 'already first');
  await send('boss', { action: 'down', id: 'modern' }); assert.deepEqual((await ids()).slice(3, 5), ['world', 'modern']);
});
test('closing a room hides it and keeps every post', async () => {
  const id = await start('ann', { room: 'world', title: 'Misawa forever' });
  assert.equal((await send('boss', { action: 'close', id: 'world' })).status, 200);
  assert.ok(!(await ids()).includes('world'));
  assert.equal(await start('ann', { room: 'world' }), undefined);
  assert.equal((await call('mod', 'thread', 'PATCH', { id: await start(), body: { room: 'world' } })).status, 422);
  const r = await call(null, 'threads', 'GET', { query: '?room=world' });
  assert.deepEqual([r.status, r.room.closed, r.threads[0].id], [200, true, id]);
  assert.equal((await call(null, 'thread', 'GET', { id })).posts.length, 1);
  assert.equal((await get('boss', '?manage=1')).closed[0].id, 'world');
  assert.equal((await send('boss', { action: 'open', id: 'world' })).status, 200); assert.ok((await ids()).includes('world'));
  for (const k of ['main-event', 'matches']) assert.equal((await send('boss', { action: 'close', id: k })).status, 422, 'the site itself posts there');
});
test('the list of suggestions and closed rooms is for the owner and SuperMod', async () => {
  for (const w of [null, 'ann', 'mod']) assert.equal((await get(w, '?manage=1')).asked, undefined, String(w));
  lock('boss'); assert.equal((await get('boss', '?manage=1')).asked, undefined);
});
test('deleting an account keeps the room it opened', async () => {
  join('gone', 'supermod'); await add('gone'); db.exec("DELETE FROM members WHERE id = 'id-gone'");
  assert.equal(state('womens-wrestling'), 'open');
});
test('new rooms are on the map for search engines', async () => {
  await add('boss');
  const xml = new TextDecoder().decode((await call(null, 'forumMap', 'GET')).bytes);
  assert.match(xml, /\/forum\/r\/womens-wrestling\//); assert.doesNotMatch(xml, /\/forum\/r\/vault\//, 'those are in the main one');
});
test('every icon you can pick is a real picture', async () => {
  const { icons } = await get('boss'); assert.ok(icons.length > 10);
  for (const i of icons) assert.ok(existsSync(`public/avatars/${i}.webp`), i);
});
