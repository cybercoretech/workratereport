// The owner's switch: posting as a WRW character, and seeing the site as somebody else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { call, db, join, lock, now, start } from './helpers/forum-api.mjs';

/** A character: a member nobody can sign in as, played by the owner. */
function character(handle = 'tlk', by = 'id-boss') {
  db.prepare("INSERT INTO members (id, google_sub, email, handle, display_name, role, title, played_by, created, updated) VALUES (?, ?, ?, ?, 'TheLegendKiller', 'supermod', 'global', ?, ?, ?)").run(`char-${handle}`, `character:${handle}`, `${handle}@characters.invalid`, handle, by, now() - 9e6, now());
}
const as = (who, to, extra = {}) => call(who, 'switch', 'POST', { body: { as: to }, ...extra });
const me = (who) => call(who, 'me', 'GET');
const reply = (who, id, body = 'A reply') => call(who, 'thread', 'POST', { id, body: { body } });
const posts = async (who, id) => (await call(who, 'thread', 'GET', { id })).posts;

test('only the owner can switch, and only with the staff tools unlocked', async () => {
  character();
  for (const who of ['ann', 'mod', 'deputy']) for (const to of ['tlk', 'member', 'self']) assert.equal((await as(who, to)).status, 403, `${who} ${to}`);
  assert.equal((await as(null, 'tlk')).status, 403);
  assert.equal((await as('boss', 'tlk', { origin: 'https://evil.test' })).status, 403);
  lock('boss');
  const r = await as('boss', 'tlk');
  assert.deepEqual([r.status, r.locked], [403, true]);
  assert.equal((await me('boss')).member.handle, 'boss');
});

test('the owner can only become a character they play', async () => {
  character('tlk'); character('other', 'id-ann'); join('zed', 'admin');
  for (const to of ['ann', 'mod', 'deputy', 'zed', 'other', 'nobody', '', 'admin', null]) assert.equal((await as('boss', to)).status, 422, String(to));
  // Even a session row pointing somewhere it shouldn't changes nothing.
  for (const to of ['id-ann', 'char-other', 'id-zed']) { db.prepare("UPDATE member_sessions SET acting = ? WHERE member = 'id-boss'").run(to); assert.equal((await me('boss')).member.handle, 'boss', to); }
  db.prepare("UPDATE member_sessions SET acting = 'char-tlk' WHERE member = 'id-mod'").run();
  assert.equal((await me('mod')).member.handle, 'mod');
});

test('posts go out under the character’s name, and say who plays it', async () => {
  character();
  const id = await start();
  assert.equal((await as('boss', 'tlk')).status, 200);
  const m = await me('boss');
  assert.equal(m.member.handle, 'tlk'); assert.equal(m.switch.now, 'tlk');
  assert.equal((await reply('boss', id, 'Fear me.')).status, 201);
  const p = (await posts('ann', id)).find((x) => x.body === 'Fear me.');
  assert.equal(p.author.handle, 'tlk'); assert.equal(p.author.player, 'boss');
  assert.equal(p.rank.belt, 'global');
  assert.equal((await call('ann', 'member', 'GET', { id: 'tlk' })).member.player, 'boss');
  assert.equal((await as('boss', 'self')).status, 200);
  assert.equal((await me('boss')).member.handle, 'boss');
});

test('a character has no staff powers and can’t vote', async () => {
  character();
  const id = await start(), post = (await reply('bob', id)).post;
  await as('boss', 'tlk');
  assert.equal((await call('boss', 'thread', 'GET', { id })).mod, false);
  const tries = { mod: await call('boss', 'mod', 'POST', { body: { action: 'ban', handle: 'bob', reason: 'x', days: 1 } }), team: await call('boss', 'team', 'GET'), log: await call('boss', 'log', 'GET'), staff: await call('boss', 'staff', 'GET'),
    app: await call('boss', 'staff', 'POST', { body: { action: 'app-start' } }), hide: await call('boss', 'post', 'PATCH', { id: post, body: { state: 'hidden' } }), thanks: await call('boss', 'post', 'PUT', { id: post, body: { thanks: true } }), stars: await call('boss', 'post', 'PUT', { id: post, body: { stars: 5 } }),
    fans: await call('boss', 'ratings', 'PUT', { body: { rating: 5 } }) };
  for (const [k, r] of Object.entries(tries)) assert.equal(r.status, 403, k);
  assert.equal(db.prepare('SELECT (SELECT COUNT(*) FROM forum_thanks) + (SELECT COUNT(*) FROM forum_ratings) + (SELECT COUNT(*) FROM fan_ratings) AS n').get().n, 0);
});

test('viewing as somebody else shows what they see, and nothing can be changed', async () => {
  const id = await start(), post = (await reply('bob', id)).post;
  await call('boss', 'post', 'PATCH', { id: post, body: { state: 'hidden' } });
  const sees = async () => { const r = await call('boss', 'thread', 'GET', { id }); return [r.mod, (await posts('boss', id)).find((p) => p.id === post)?.body]; };
  assert.deepEqual(await sees(), [true, 'A reply']);
  for (const [to, mod, body] of [['visitor', false, ''], ['member', false, ''], ['moderator', true, 'A reply']]) {
    assert.equal((await as('boss', to)).status, 200);
    assert.deepEqual(await sees(), [mod, body], to);
    const m = await me('boss');
    assert.equal(m.switch.now, to);
    assert.equal(m.member?.role ?? null, { visitor: null, member: 'member', moderator: 'moderator' }[to]);
    const r = await reply('boss', id);
    assert.equal(r.status, 409); assert.match(r.error, /switch back/i);
    assert.equal((await call('boss', 'me', 'PATCH', { body: { bio: 'x' } })).status, 401);
    assert.equal((await call('boss', 'team', 'GET')).status, 403);
  }
  assert.equal((await as('boss', 'self')).status, 200, 'the way back always works');
  assert.equal((await reply('boss', id)).status, 201);
});

test('the way back works even after the staff tools lock', async () => {
  character();
  await as('boss', 'tlk'); lock('boss');
  assert.equal((await as('boss', 'member')).status, 403);
  assert.equal((await as('boss', 'self')).status, 200);
});

test('every switch is in the log, and only the owner sees it', async () => {
  character();
  await as('boss', 'tlk'); await as('boss', 'self');
  const log = (await call('boss', 'log', 'GET')).entries.filter((e) => e.action === 'switch');
  assert.deepEqual(log.map((e) => [e.actor, e.detail]), [['boss', 'boss'], ['boss', 'TheLegendKiller']]);
  assert.equal((await call('deputy', 'log', 'GET')).entries.filter((e) => e.action === 'switch').length, 0);
});

test('a character isn’t counted as a member or as somebody online', async () => {
  const before = (await call('ann', 'front', 'GET')).stats;
  character(); db.prepare("UPDATE members SET last_seen = ?, created = ? WHERE id = 'char-tlk'").run(now(), now());
  const s = (await call('ann', 'front', 'GET')).stats;
  assert.equal(s.members, before.members); assert.notEqual(s.newest?.handle, 'tlk'); assert.ok(!s.names.some((n) => n.handle === 'tlk'));
});

test('nobody else can take the character’s name', async () => {
  character();
  const r = await call('ann', 'me', 'PATCH', { body: { display_name: 'The Legend Killer' } });
  assert.equal(r.status, 422);
});

test('members don’t get any sign of the switch', async () => {
  for (const who of ['ann', 'mod', 'deputy', null]) assert.equal('switch' in (await me(who)), false, String(who));
});

test('the update adds TheLegendKiller, played by the owner, and never twice', async () => {
  const sql = readFileSync('migrations/0009_characters.sql', 'utf8').split('\n\n').at(-1);
  db.exec(sql); db.exec(sql);
  const all = db.prepare('SELECT handle, role, title, played_by FROM members WHERE played_by IS NOT NULL').all().map((m) => ({ ...m }));
  assert.deepEqual(all, [{ handle: 'thelegendkiller', role: 'supermod', title: 'global', played_by: 'id-boss' }]);
  assert.equal((await as('boss', 'thelegendkiller')).status, 200);
  assert.equal((await me('boss')).member.avatar, 'preset:the-legend-killer');
});
