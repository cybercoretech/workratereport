// The contact form and the staff's mail: what it takes, who can read it, and how it gets answered.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { DAY, call, db, lock, now } from './helpers/forum-api.mjs';

const GOOD = { topic: 'contact', name: 'Sam', email: 'sam@fan.test', text: 'The date on Flair and Steamboat looks off.' };
const send = (extra = {}, who = null, opt = {}) => call(who, 'contact', 'POST', { body: { ...GOOD, ...extra }, headers: { 'cf-connecting-ip': '203.0.113.9' }, ...opt });
const rows = () => db.prepare('SELECT * FROM site_mail ORDER BY id').all();
const read = async (who, query = '') => call(who, 'mail', 'GET', { query });
const act = (who, body) => call(who, 'mail', 'POST', { body });
const topics = JSON.parse(readFileSync('functions/_lib/topics.json', 'utf8'));

test('a visitor can write in without an account, and it is saved', async () => {
  assert.equal((await send()).status, 201);
  const [m] = rows();
  assert.deepEqual([m.topic, m.name, m.email, m.text, m.member, m.state], ['contact', 'Sam', 'sam@fan.test', GOOD.text, null, 'new']);
  assert.ok(!JSON.stringify(m).includes('203.0.113.9'), 'no network address is kept');
});
test('a signed-in member is remembered, so the staff can answer on the site', async () => {
  await send({ topic: 'mods' }, 'ann'); assert.equal(rows()[0].member, 'id-ann');
});
test('half-filled or odd messages are turned down with a reason', async () => {
  for (const bad of [{ topic: 'nope' }, { topic: 'toString' }, { name: '' }, { email: 'not-an-email' }, { email: 'a@b.test\nBcc: x@y.test' }, { text: 'hi' }, { text: 'x'.repeat(5001) }]) {
    const r = await send(bad); assert.equal(r.status, 422, JSON.stringify(bad).slice(0, 60)); assert.ok(r.error);
  }
  assert.equal((await send({}, null, { origin: 'https://evil.test' })).status, 403);
  assert.equal(rows().length, 0);
});
test('robots that fill in the hidden box are told yes, and nothing is saved', async () => {
  assert.equal((await send({ website: 'https://spam.test' })).status, 201); assert.equal(rows().length, 0);
});
test('one person can send five an hour', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await send()).status, 201);
  assert.equal((await send()).status, 429); assert.equal(rows().length, 5);
});
test('the staff read forum mail, only the owner reads the rest, and members read none', async () => {
  for (const t of Object.keys(topics)) db.prepare('INSERT INTO site_mail (topic, name, email, text, created) VALUES (?, ?, ?, ?, ?)').run(t, 'Sam', 'sam@fan.test', 'Hello there', now());
  assert.deepEqual((await read('mod')).mail.map((m) => m.topic), ['mods']);
  assert.deepEqual((await read('deputy')).mail.map((m) => m.topic), ['mods']);
  assert.equal((await read('boss')).mail.length, Object.keys(topics).length);
  assert.equal((await read('ann')).status, 403); assert.equal((await read(null)).status, 403);
  lock('mod'); assert.equal((await read('mod')).locked, true);
});
test('moderators never get an email address, the owner does', async () => {
  await send({ topic: 'mods' });
  assert.ok(!JSON.stringify(await read('mod')).includes('sam@fan.test'));
  assert.equal((await read('boss')).mail[0].email, 'sam@fan.test');
});
test('an answer to a member lands on their page, without saying which moderator wrote it', async () => {
  await send({ topic: 'mods' }, 'ann'); const { id } = rows()[0];
  assert.equal((await act('mod', { action: 'reply', id, text: 'Good point. We put it back.' })).status, 200);
  const [n] = (await call('ann', 'me', 'GET')).member.notices;
  assert.equal(n.kind, 'mail'); assert.match(n.text, /We put it back/); assert.doesNotMatch(JSON.stringify(n), /"mod"|id-mod/);
  assert.equal(rows()[0].state, 'done'); assert.equal((await read('mod')).mail.length, 0);
  assert.equal((await read('mod', '?done=1')).mail[0].reply, 'Good point. We put it back.');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM staff_log WHERE action = 'mail-reply'").get().n, 1);
});
test('a visitor without an account can’t be answered on the site, so a moderator passes it to the owner', async () => {
  await send({ topic: 'mods' }); const { id } = rows()[0];
  assert.equal((await act('mod', { action: 'reply', id, text: 'Hello' })).status, 422);
  assert.equal((await act('mod', { action: 'pass', id })).status, 200);
  assert.equal((await read('mod')).mail.length, 0); assert.equal((await read('boss')).mail.length, 1);
});
test('moderators can’t touch the owner’s mail, even by its number', async () => {
  await send({ topic: 'security' }); const { id } = rows()[0];
  for (const action of ['done', 'reply', 'pass', 'delete']) assert.equal((await act('mod', { action, id, text: 'Hello' })).status, 404, action);
  assert.equal((await act('boss', { action: 'done', id })).status, 200); assert.equal((await act('boss', { action: 'open', id })).status, 200);
  assert.equal((await act('boss', { action: 'delete', id })).status, 200); assert.equal(rows().length, 0);
});
test('finished mail is cleared after 180 days, and leaving the site takes yours with you', async () => {
  await send({}, 'ann'); await send({ topic: 'mods' }, 'bob');
  db.prepare("UPDATE site_mail SET state = 'done', closed = ? WHERE member = 'id-bob'").run(now() - 181 * DAY);
  await send(); assert.deepEqual(rows().map((m) => m.member), ['id-ann', null]);
  db.exec("PRAGMA foreign_keys = ON; DELETE FROM members WHERE id = 'id-ann'"); assert.equal(rows().length, 1);
});

/* the page */
const page = () => readFileSync('dist/contact/index.html', 'utf8').split('<main')[1].split('</main>')[0];
test('the page has a card for every topic, with its picture and its address', () => {
  const h = page();
  for (const [id, t] of Object.entries(topics)) {
    assert.match(h, new RegExp(`<input[^>]*name="topic"[^>]*value="${id}"`), id); assert.ok(h.includes(t.label), id);
    assert.ok(existsSync(`dist/avatars/${t.icon}.webp`), t.icon); assert.ok(h.includes(`mailto:${t.mail}@workratereport.com`), t.mail);
  }
});
test('every box has a label, and the page still helps without scripts', () => {
  const h = page();
  for (const [, id] of h.matchAll(/<(?:input|textarea)[^>]*\bid="(c-[a-z]+)"/g)) assert.match(h, new RegExp(`<label[^>]*for="${id}"`), id);
  assert.match(h, /<noscript>[\s\S]*email/i); assert.match(h, /role="status"/);
});
test('the privacy page covers it', () => assert.match(readFileSync('dist/privacy/index.html', 'utf8'), /Contact form\.[\s\S]*180 days/));
