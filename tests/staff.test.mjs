// Staff: the second sign-in step, who may do what, warnings, mutes, bans,
// belts, protected names and the action log.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAY, call, db, env, join, lock, now, start } from './helpers/forum-api.mjs';
import { digits, passkey } from './helpers/authenticator.mjs';

const staff = (who, action, body = {}) => call(who, 'staff', 'POST', { body: { action, ...body } });
const mod = (who, action, handle, body = {}) => call(who, 'mod', 'POST', { body: { action, handle, reason: 'House rules', ...body } });
const team = (who, action, handle, body = {}) => call(who, 'team', 'POST', { body: { action, handle, ...body } });
const one = (sql, ...a) => db.prepare(sql).get(...a);
const reply = async (who, id, body = 'A reply') => (await call(who, 'thread', 'POST', { id, body: { body } })).post;
/** Sets up an authenticator app and returns its secret and the backup codes. */
async function app(who) {
  const { secret } = await staff(who, 'app-start');
  const r = await staff(who, 'app-add', { code: digits(secret) });
  return { secret, ...r };
}

/* ---------- the second step ---------- */
test('staff who only signed in with Google have no staff powers', async () => {
  const id = await start(), post = await reply('bob', id);
  for (const who of ['mod', 'deputy', 'boss']) {
    lock(who);
    assert.equal((await call(who, 'thread', 'GET', { id })).mod, false);
    const open = [call(who, 'mod', 'GET'), mod(who, 'ban', 'bob', { days: 1 }), call(who, 'thread', 'PATCH', { id, body: { locked: true } }), call(who, 'post', 'PATCH', { id: post, body: { state: 'hidden' } }),
      call(who, 'post', 'PATCH', { id: post, body: { body: 'Changed' } })];
    for (const r of await Promise.all(open)) assert.deepEqual([r.status, r.locked], [403, true], who);
    for (const r of await Promise.all([call(who, 'team', 'GET'), team(who, 'set', 'ann', { role: 'moderator' }), call(who, 'log', 'GET')])) assert.equal(r.status, 403, who);
  }
});

test('fans can’t reach any part of the staff area', async () => {
  for (const a of ['app-start', 'app-add', 'passkey-new', 'passkey-add', 'passkey-ask', 'passkey-check', 'code', 'codes', 'remove', 'lock']) assert.equal((await staff('ann', a)).status, 403, a);
  assert.equal((await call('ann', 'staff', 'GET')).status, 403);
  assert.equal((await call(null, 'staff', 'GET')).status, 403);
  assert.equal((await call('boss', 'staff', 'POST', { origin: 'https://evil.test', body: { action: 'lock' } })).status, 403);
});

test('an authenticator app unlocks the tools, once per code', async () => {
  lock('mod');
  const { secret, codes, status } = await app('mod');
  assert.equal(status, 200);
  assert.equal(codes.length, 8);
  assert.equal((await call('mod', 'mod', 'GET')).status, 200, 'setting it up unlocks this session');
  await staff('mod', 'lock');
  assert.equal((await call('mod', 'mod', 'GET')).status, 403);
  assert.equal((await staff('mod', 'code', { code: digits(secret) })).status, 422, 'the code used for setup is spent');
  assert.equal((await staff('mod', 'code', { code: '000000' })).status, 422);
  const next = digits(secret, 1);
  assert.equal((await staff('mod', 'code', { code: next })).status, 200);
  assert.equal((await call('mod', 'mod', 'GET')).status, 200);
  assert.equal((await staff('mod', 'code', { code: next })).status, 422, 'no replays');
});

test('the authenticator secret and backup codes are never stored in the clear', async () => {
  lock('mod');
  const { secret, codes } = await app('mod'), all = JSON.stringify(['staff_factors', 'staff_codes', 'staff_challenges', 'staff_log'].map((t) => db.prepare(`SELECT * FROM ${t}`).all()));
  for (const s of [secret, ...codes, ...codes.map((c) => c.replaceAll('-', ''))]) assert.ok(!all.includes(s));
  delete env.SESSION_SECRET;
  assert.equal((await staff('mod', 'app-start')).status, 503);
});

test('a backup code works once, and new codes replace the old ones', async () => {
  lock('mod');
  const { codes } = await app('mod');
  lock('mod');
  assert.equal((await staff('mod', 'code', { code: codes[0].toUpperCase().replaceAll('-', ' ') })).status, 200);
  assert.equal((await call('mod', 'staff', 'GET')).codes, 7);
  assert.equal((await staff('mod', 'code', { code: codes[0] })).status, 422);
  const fresh = (await staff('mod', 'codes')).codes;
  assert.equal((await staff('mod', 'code', { code: codes[1] })).status, 422);
  assert.equal((await staff('mod', 'code', { code: fresh[0] })).status, 200);
});

test('a passkey unlocks the tools', async () => {
  lock('boss');
  const key = passkey(), made = await staff('boss', 'passkey-new');
  assert.equal(made.options.authenticatorSelection.userVerification, 'required');
  const added = await staff('boss', 'passkey-add', { name: 'My phone', response: key.create(made.options) });
  assert.deepEqual([added.status, added.codes.length], [200, 8]);
  lock('boss');
  const { options } = await staff('boss', 'passkey-ask'), response = key.get(options);
  assert.deepEqual(options.allowCredentials.map((c) => c.id), [key.id]);
  assert.equal((await staff('boss', 'passkey-check', { response })).status, 200);
  assert.equal((await call('boss', 'team', 'GET')).status, 200);
  lock('boss');
  assert.equal((await staff('boss', 'passkey-check', { response })).status, 422, 'a challenge works once');
});

test('a passkey from another site, another person or without a fingerprint or PIN is refused', async () => {
  lock('boss'); lock('mod');
  const add = async (who, key) => (await staff(who, 'passkey-add', { name: 'Key', response: key.create((await staff(who, 'passkey-new')).options) })).status;
  assert.equal(await add('boss', passkey({ origin: 'https://evil.test' })), 422);
  assert.equal(await add('boss', passkey({ rp: 'evil.test' })), 422);
  assert.equal(await add('boss', passkey({ verified: false })), 422);
  assert.equal(one('SELECT COUNT(*) AS n FROM staff_factors').n, 0);
  const mine = passkey(), theirs = passkey();
  assert.deepEqual([await add('boss', mine), await add('mod', theirs)], [200, 200]);
  lock('boss');
  const { options } = await staff('boss', 'passkey-ask');
  assert.equal((await staff('boss', 'passkey-check', { response: theirs.get(options) })).status, 422);
  assert.equal((await call('boss', 'team', 'GET')).status, 403);
});

test('the first method needs a recent Google sign-in, and later ones need the tools unlocked', async () => {
  lock('mod');
  db.exec("UPDATE member_sessions SET created = created - 3600 WHERE member = 'id-mod'");
  const old = await staff('mod', 'app-start');
  assert.deepEqual([old.status, old.fresh], [403, false]);
  db.exec("UPDATE member_sessions SET created = created + 3600 WHERE member = 'id-mod'");
  await app('mod');
  lock('mod');
  for (const a of ['app-start', 'passkey-new', 'codes']) assert.deepEqual([(await staff('mod', a)).status, (await staff('mod', a)).locked], [403, true], a);
});

test('guessing codes is stopped', async () => {
  lock('mod');
  const { secret } = await app('mod');
  lock('mod');
  const seen = [];
  for (let i = 0; i < 12; i++) seen.push((await staff('mod', 'code', { code: '000001' })).status);
  assert.ok(seen.includes(429));
  assert.equal((await staff('mod', 'code', { code: digits(secret, 1) })).status, 429);
});

test('methods can be removed, but never the last one', async () => {
  lock('mod');
  await app('mod');
  const key = passkey();
  await staff('mod', 'passkey-add', { name: 'Laptop', response: key.create((await staff('mod', 'passkey-new')).options) });
  const { methods } = await call('mod', 'staff', 'GET');
  assert.deepEqual(methods.map((m) => m.kind), ['app', 'passkey']);
  assert.doesNotMatch(JSON.stringify(methods), /secret/);
  assert.equal((await staff('deputy', 'remove', { id: key.id })).status, 404, 'not somebody else’s');
  assert.equal((await staff('mod', 'remove', { id: methods[0].id })).status, 200);
  assert.equal((await staff('mod', 'remove', { id: key.id })).status, 422);
});

test('staff tools lock themselves after twelve hours', async () => {
  lock('mod');
  await app('mod');
  const { staff_until } = one("SELECT staff_until FROM member_sessions WHERE member = 'id-mod'");
  assert.ok(Math.abs(staff_until - now() - 12 * 3600) < 5);
});

/* ---------- the team ---------- */
test('only the owner adds and removes staff, and each belt has one holder', async () => {
  assert.equal((await team('mod', 'set', 'ann', { role: 'moderator' })).status, 403);
  assert.equal((await team('deputy', 'set', 'ann', { role: 'moderator' })).status, 403);
  assert.equal((await team('boss', 'set', 'ann', { role: 'moderator', title: 'internet' })).status, 200);
  assert.equal((await team('boss', 'set', 'bob', { role: 'moderator', title: 'internet' })).status, 409);
  for (const title of ['wrw', 'global', 'fan-favorite', 'made-up']) assert.equal((await team('boss', 'set', 'bob', { role: 'moderator', title })).status, 422, title);
  assert.equal((await team('boss', 'set', 'bob', { role: 'admin' })).status, 422);
  assert.equal((await team('boss', 'set', 'boss', { role: 'member' })).status, 403);
  assert.equal((await team('boss', 'set', 'nobody', { role: 'moderator' })).status, 404);
  assert.deepEqual((await call('ann', 'me', 'GET')).member.notices.map((n) => n.kind), ['role']);
  lock('ann');
  await app('ann');
  await team('boss', 'set', 'ann', { role: 'member' });
  assert.equal((await call('ann', 'mod', 'GET')).status, 403);
  assert.deepEqual({ ...one("SELECT role, title, (SELECT COUNT(*) FROM staff_factors WHERE member = 'id-ann') AS f FROM members WHERE handle = 'ann'") }, { role: 'member', title: '', f: 0 });
});

test('the SuperMod wears the Global belt, and there is one at a time', async () => {
  db.exec("UPDATE members SET role = 'member' WHERE handle = 'deputy'");
  assert.equal((await team('boss', 'set', 'ann', { role: 'supermod' })).status, 200);
  assert.equal((await team('boss', 'set', 'bob', { role: 'supermod' })).status, 409);
  const id = await start(), { rank } = (await call(null, 'thread', 'GET', { id })).posts[0];
  assert.deepEqual([rank.belt, rank.role], ['global', 'SuperMod']);
});

test('the owner can reset a lost second step, which signs that person out', async () => {
  lock('mod');
  await app('mod');
  assert.equal((await team('deputy', 'reset', 'mod')).status, 403);
  assert.equal((await team('boss', 'reset', 'mod')).status, 200);
  assert.equal(one("SELECT COUNT(*) AS n FROM staff_factors WHERE member = 'id-mod'").n, 0);
  assert.equal((await call('mod', 'me', 'GET')).member, null);
});

/* ---------- rank and file ---------- */
test('staff can only act on people below them', async () => {
  join('mod2', 'moderator');
  const no = [['mod', 'mod2'], ['mod', 'deputy'], ['mod', 'boss'], ['deputy', 'boss'], ['mod', 'mod'], ['boss', 'boss']], yes = [['mod', 'ann'], ['deputy', 'mod2'], ['boss', 'deputy']];
  for (const [a, b] of no) for (const act of ['warn', 'mute', 'ban', 'avatar', 'signature']) assert.equal((await mod(a, act, b, { days: 1 })).status, 403, `${a} ${act} ${b}`);
  for (const [a, b] of yes) assert.equal((await mod(a, 'warn', b)).status, 200, `${a} ${b}`);
  const id = await start('boss'), post = (await call(null, 'thread', 'GET', { id })).posts[0].id;
  for (const who of ['mod', 'deputy']) {
    assert.equal((await call(who, 'post', 'PATCH', { id: post, body: { state: 'hidden' } })).status, 403);
    assert.equal((await call(who, 'post', 'PATCH', { id: post, body: { body: 'Hijacked' } })).status, 403);
    assert.equal((await call(who, 'thread', 'PATCH', { id, body: { hidden: true } })).status, 403);
    assert.equal((await call(who, 'thread', 'GET', { id })).posts[0].manage, false);
  }
});

test('moderators can edit a fan’s post; it says so, and the fan can’t change it back', async () => {
  const id = await start(), post = await reply('bob', id, 'Rude words here');
  assert.equal((await call('mod', 'post', 'PATCH', { id: post, body: { body: 'Tidy words' } })).status, 200);
  const seen = (await call(null, 'thread', 'GET', { id })).posts[1];
  assert.deepEqual([seen.body, seen.moderated], ['Tidy words', true]);
  assert.equal((await call('bob', 'post', 'PATCH', { id: post, body: { body: 'Rude again' } })).status, 403);
  const entry = (await call('boss', 'log', 'GET')).entries[0];
  assert.deepEqual([entry.action, entry.actor, entry.about, entry.detail], ['edit', 'mod', 'bob', 'Rude words here']);
  assert.equal((await call('bob', 'post', 'DELETE', { id: post })).status, 200);
  assert.doesNotMatch(JSON.stringify(db.prepare('SELECT * FROM staff_log').all()), /Rude words/, 'deleting your post erases the old words too');
});

test('a warned member sees the warning until they confirm it', async () => {
  assert.equal((await mod('mod', 'warn', 'ann', { reason: 'x' })).status, 422);
  await mod('mod', 'warn', 'ann', { reason: 'Easy on the insults' });
  const [n] = (await call('ann', 'me', 'GET')).member.notices;
  assert.deepEqual([n.kind, n.text], ['warn', 'Easy on the insults']);
  assert.doesNotMatch(JSON.stringify(n), /mod/);
  await call('bob', 'notices', 'POST', { body: { id: n.id } });
  assert.equal((await call('ann', 'me', 'GET')).member.notices.length, 1, 'only they can confirm it');
  await call('ann', 'notices', 'POST', { body: { id: n.id } });
  assert.equal((await call('ann', 'me', 'GET')).member.notices.length, 0);
});

test('a muted member can read but not post or edit until it ends', async () => {
  const id = await start(), post = await reply('bob', id);
  for (const days of [0, 31, 1.5, 'x']) assert.equal((await mod('mod', 'mute', 'bob', { days })).status, 422, String(days));
  await mod('mod', 'mute', 'bob', { days: 3 });
  assert.equal((await call('bob', 'thread', 'GET', { id })).status, 200);
  for (const r of [call('bob', 'thread', 'POST', { id, body: { body: 'Hello' } }), call('bob', 'threads', 'POST', { body: { room: 'live', title: 'A topic', body: 'Hello' } }), call('bob', 'match', 'POST', { id: 'flair-steamboat', body: { body: 'Hello' } }), call('bob', 'post', 'PATCH', { id: post, body: { body: 'Hello' } })]) assert.equal((await r).status, 403);
  db.exec(`UPDATE members SET muted_until = ${now() - 1} WHERE handle = 'bob'`);
  assert.ok(await reply('bob', id));
  await mod('mod', 'mute', 'bob', { days: 3 });
  await mod('mod', 'unmute', 'bob');
  assert.ok(await reply('bob', id));
});

test('moderators suspend for up to 30 days, the SuperMod for a year, and only the owner for good', async () => {
  assert.equal((await mod('mod', 'ban', 'bob', { days: 31 })).status, 422);
  assert.equal((await mod('mod', 'ban', 'bob', { days: 0 })).status, 403);
  assert.equal((await mod('deputy', 'ban', 'bob', { days: 366 })).status, 422);
  assert.equal((await mod('deputy', 'ban', 'bob', { days: 0 })).status, 403);
  assert.equal((await mod('mod', 'ban', 'bob', { days: 30 })).status, 200);
  assert.equal((await call('bob', 'me', 'GET')).member, null);
  assert.equal((await mod('boss', 'ban', 'bob', { days: 0 })).status, 200);
  for (const who of ['mod', 'deputy']) assert.equal((await mod(who, 'ban', 'bob', { days: 1 })).status, 403, 'can’t shorten the owner’s ban');
  for (const who of ['mod', 'deputy']) assert.equal((await mod(who, 'unban', 'bob')).status, 403);
  assert.equal((await mod('boss', 'unban', 'bob')).status, 200);
});

test('a suspension ends by itself, and says why until then', async (t) => {
  await mod('mod', 'ban', 'bob', { days: 2, reason: 'Spam <b>links</b>' });
  Object.assign(env, { GOOGLE_CLIENT_ID: 'c', GOOGLE_CLIENT_SECRET: 's' });
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (url) => Response.json(String(url).includes('token') ? { access_token: 'a' } : { sub: 'sub-bob', email: 'bob@private.test', email_verified: true });
  const { createHash } = await import('node:crypto');
  const signIn = () => {
    db.prepare('INSERT INTO oauth_states VALUES (?, ?, ?, ?, ?)').run('st', createHash('sha256').update('br').digest('base64url'), 'v', '/forum/', now() + 60);
    return call(null, 'callback', 'GET', { query: '?state=st&code=c', cookie: 'wr_oauth=br' });
  };
  const no = await signIn(), html = new TextDecoder().decode(no.bytes);
  assert.equal(no.status, 403);
  assert.match(html, /Spam &#60;b&#62;links&#60;\/b&#62;/);
  assert.equal((await call(null, 'member', 'GET', { id: 'bob' })).status, 404);
  db.exec(`UPDATE members SET banned_until = ${now() - 1} WHERE handle = 'bob'`);
  assert.equal((await call(null, 'member', 'GET', { id: 'bob' })).status, 200);
  assert.equal((await signIn()).status, 302);
  assert.equal(one("SELECT banned FROM members WHERE handle = 'bob'").banned, 0);
});

test('a member’s record shows their warnings, mute and suspension', async () => {
  await mod('mod', 'warn', 'ann', { reason: 'First warning' });
  await mod('deputy', 'mute', 'ann', { days: 1 });
  const r = await call('mod', 'mod', 'GET', { query: '?member=ann' });
  assert.deepEqual([r.member.handle, r.member.role, r.member.muted_until > now(), r.member.banned], ['ann', 'member', true, false]);
  assert.deepEqual(r.history.map((h) => [h.action, h.actor]), [['mute', 'deputy'], ['warn', 'mod']]);
  assert.equal(r.manage, true);
  assert.equal(r.longest, 30);
  assert.doesNotMatch(JSON.stringify(r), /private\.test|sub-ann|id-ann/);
});

/* ---------- the log ---------- */
test('every staff action is logged; the SuperMod sees all but the owner’s, moderators see none', async () => {
  const id = await start(), post = await reply('bob', id);
  await call('mod', 'thread', 'PATCH', { id, body: { locked: true, pinned: true } });
  await call('mod', 'post', 'PATCH', { id: post, body: { state: 'hidden' } });
  await call('mod', 'post', 'PATCH', { id: post, body: { state: 'ok' } });
  await mod('mod', 'avatar', 'bob'); await mod('mod', 'signature', 'bob');
  await mod('mod', 'ban', 'bob', { days: 1, posts: true }); await mod('mod', 'unban', 'bob');
  await team('boss', 'set', 'ann', { role: 'moderator', title: 'video' });
  const all = (await call('boss', 'log', 'GET')).entries;
  assert.deepEqual(all.map((e) => e.action), ['role', 'unban', 'ban', 'signature', 'avatar', 'restore', 'hide', 'topic']);
  assert.match(all.at(-1).detail, /pinned.*locked/);
  assert.equal((await call('deputy', 'log', 'GET')).entries.length, 7);
  assert.equal((await call('mod', 'log', 'GET')).status, 403);
  assert.doesNotMatch(JSON.stringify(all), /private\.test|sub-|id-ann/);
});

/* ---------- names ---------- */
test('nobody can pass themselves off as Darkstar, The Ref or the staff', async () => {
  db.exec("UPDATE members SET display_name = 'Ringside Rick' WHERE handle = 'mod'");
  const names = ['Darkstar', 'DARK STAR', 'D4rkst4r', 'xXDarkstarXx', 'Dаrkstаr' /* Cyrillic a */, 'Ｄａｒｋｓｔａｒ', 'Dárkstar', 'The Ref', 'TheRef', 'Th3 R3f', 'Admin', 'M0derator', 'SuperMod', 'WRW Champion', 'Ringside Rick', 'R1ngside.Rick'];
  for (const display_name of names) assert.equal((await call('ann', 'me', 'PATCH', { body: { display_name } })).status, 422, display_name);
  for (const handle of ['darkstar', 'dark-star', 'd4rkstar1', 'theref', 'the_ref', 'ref', 'supermod']) assert.equal((await call('ann', 'me', 'PATCH', { body: { handle } })).status, 422, handle);
  for (const display_name of ['Ann', 'Stardust', 'Thereford', 'Referee Fan', 'Modern Era Mike', '棚橋', '']) assert.equal((await call('ann', 'me', 'PATCH', { body: { display_name } })).status, 200, display_name);
  assert.equal((await call('boss', 'me', 'PATCH', { body: { display_name: 'Darkstar', handle: 'darkstar' } })).status, 200);
  assert.equal((await call('mod', 'me', 'PATCH', { body: { display_name: 'Ringside Rick' } })).status, 200, 'your own name is fine');
});

/* ---------- pages ---------- */
test('the forum pages carry the staff login and the rules explain what staff can do', () => {
  for (const p of ['', 't/', 'mod/', 'titles/']) assert.match(readFileSync(`dist/forum/${p}index.html`, 'utf8'), /\/js\/staff\.js/, p);
  assert.match(readFileSync('dist/forum/index.html', 'utf8'), /data-staff-link/);
  const rules = readFileSync('dist/forum/rules/index.html', 'utf8');
  for (const w of ['warn', 'mute', 'suspen']) assert.match(rules, new RegExp(w, 'i'));
  assert.match(readFileSync('dist/privacy/index.html', 'utf8'), /passkey/i);
});
