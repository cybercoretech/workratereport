// The Tryout: a quiz, a short application, the owner's decision and a contract.
// The questions here are made up. The real ones live only in the live database,
// because this project is public. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAY, call, db, join, lock, now, start } from './helpers/forum-api.mjs';

const one = (sql, ...a) => db.prepare(sql).get(...a), row = (who) => one('SELECT * FROM tryouts WHERE member = ?', `id-${who}`);
const get = (who) => call(who, 'tryout', 'GET');
const act = (who, action, body = {}, extra = {}) => call(who, 'tryout', 'POST', { body: { action, ...body }, ...extra });
const boss = (action, handle, who = 'boss') => call(who, 'tryouts', 'POST', { body: { action, handle } });
const seed = (n = 10) => { for (let i = 1; i <= n; i++) db.prepare('INSERT INTO tryout_questions (question, answer, wrong) VALUES (?, ?, ?)').run(`Question ${i}?`, `Right ${i}`, JSON.stringify([`Wrong ${i}a`, `Wrong ${i}b`, `Wrong ${i}c`])); };
/** Takes the whole quiz and gets `right` answers right. */
async function quiz(who, right = 10) {
  let r = await act(who, 'start', { adult: true });
  assert.equal(r.status, 200);
  for (let i = 0; i < 10; i++) {
    const good = r.question.replace('Question', 'Right').replace('?', '');
    r = await act(who, 'answer', { n: r.n, pick: r.choices.findIndex((c) => (c === good) === (i < right)) });
    assert.equal(r.status, 200);
  }
  return r;
}
const FORM = { roles: ['fact-checker', 'historian'], about: 'I keep notebooks of old results.', link: 'https://example.com/notes', hours: 'few' };
const apply = async (who, form = {}) => { await quiz(who, 8); return act(who, 'apply', { ...FORM, ...form }); };
const signed = async (who) => { await apply(who); await boss('offer', who); return act(who, 'sign'); };

/* ---------- the quiz ---------- */
test('the tryout is closed until there are ten questions', async () => {
  seed(9);
  assert.equal((await get('ann')).state, 'closed');
  assert.equal((await act('ann', 'start', { adult: true })).status, 503);
});

test('you have to be signed in, on our site, and 18 or older', async () => {
  seed();
  assert.deepEqual([(await get(null)).state, (await get(null)).signedIn], ['new', false]);
  assert.equal((await act(null, 'start', { adult: true })).status, 401);
  assert.equal((await act('ann', 'start', { adult: true }, { origin: 'https://evil.test' })).status, 403);
  for (const adult of [undefined, false, 'yes']) assert.equal((await act('ann', 'start', { adult })).status, 422);
  assert.equal(row('ann'), undefined);
});

test('the quiz asks ten different questions, one at a time, and never gives an answer away', async () => {
  seed(14);
  let r = await act('ann', 'start', { adult: true });
  const seen = new Set(), places = new Set();
  for (let i = 1; i <= 10; i++) {
    assert.deepEqual([r.state, r.n, r.of, r.choices.length], ['quiz', i, 10, 4]);
    assert.deepEqual(Object.keys(r).sort(), ['choices', 'n', 'of', 'ok', 'pass', 'question', 'signedIn', 'state', 'status']);
    seen.add(r.question); places.add(r.choices.findIndex((c) => c.startsWith('Right')));
    r = await act('ann', 'answer', { n: i, pick: 0 });
  }
  assert.equal(seen.size, 10);
  for (let i = 0; i < 6 && places.size < 2; i++) { join(`x${i}`); places.add((await act(`x${i}`, 'start', { adult: true })).choices.findIndex((c) => c.startsWith('Right'))); }
  assert.ok(places.size > 1, 'the right answer moves around');
});

test('reloading picks up where you were, and an answer counts once', async () => {
  seed();
  const first = await act('ann', 'start', { adult: true }), again = await get('ann');
  assert.deepEqual([again.question, again.choices], [first.question, first.choices]);
  assert.equal((await act('ann', 'start', { adult: true })).status, 409, 'no new questions by starting over');
  assert.equal((await act('ann', 'answer', { n: 1, pick: 2 })).n, 2);
  assert.equal((await act('ann', 'answer', { n: 1, pick: 3 })).status, 409);
  for (const pick of [-1, 4, '1', null]) assert.equal((await act('ann', 'answer', { n: 2, pick })).status, 422);
  assert.equal((await get('ann')).n, 2);
});

test('seven out of ten passes, six does not, and you can try again after a week', async () => {
  seed(); join('cat');
  const good = await quiz('ann', 7), bad = await quiz('bob', 6);
  assert.deepEqual([good.state, good.score, bad.state, bad.score], ['passed', 7, 'failed', 6]);
  assert.ok(Math.abs(bad.again - now() - 7 * DAY) < 5);
  assert.equal(row('bob').quiz, '', 'the questions asked aren’t kept');
  assert.equal((await act('bob', 'start', { adult: true })).status, 409);
  assert.equal((await act('bob', 'apply', FORM)).status, 409);
  db.prepare('UPDATE tryouts SET again = ?').run(now() - 1);
  assert.equal((await quiz('bob', 10)).state, 'passed');
  assert.equal(row('bob').tries, 2);
});

/* ---------- the application ---------- */
test('an application needs a role, some words and a real time, and the link is optional', async () => {
  seed(); await quiz('ann');
  for (const bad of [{ roles: [] }, { roles: ['owner'] }, { roles: 'writer' }, { about: 'Hi' }, { about: 'x'.repeat(1001) }, { link: 'javascript:alert(1)' }, { link: 'http://' }, { hours: 'all' }]) assert.equal((await act('ann', 'apply', { ...FORM, ...bad })).status, 422, JSON.stringify(bad));
  const r = await act('ann', 'apply', { ...FORM, link: '' });
  assert.deepEqual([r.status, r.state, r.score], [200, 'applied', 10]);
  assert.equal((await act('ann', 'apply', FORM)).status, 409);
  assert.match(one("SELECT text FROM member_notices WHERE member = 'id-boss'").text, /ann.*10\/10/);
});

test('only the owner sees applications, and only with the staff tools unlocked', async () => {
  seed(); await apply('ann');
  for (const who of [null, 'bob', 'mod', 'deputy']) { assert.equal((await call(who, 'tryouts', 'GET')).status, 403, String(who)); assert.ok([401, 403].includes((await boss('offer', 'ann', who)).status)); }
  const { waiting: [a] } = await call('boss', 'tryouts', 'GET');
  assert.deepEqual([a.handle, a.score, a.tries, a.roles, a.about, a.link, a.hours], ['ann', 8, 1, ['Fact checker', 'Historian'], FORM.about, FORM.link, 'An hour or two']);
  assert.ok(!JSON.stringify(a).includes('private.test'), 'no email address');
  lock('boss');
  assert.deepEqual([(await call('boss', 'tryouts', 'GET')).locked, (await boss('offer', 'ann')).locked], [true, true]);
  assert.equal(row('ann').state, 'applied');
});

/* ---------- the decision ---------- */
test('an offer makes a contract to sign, and signing puts you on the team', async () => {
  seed(); await apply('ann');
  assert.equal((await act('ann', 'sign')).status, 409, 'nothing to sign yet');
  assert.deepEqual((await call(null, 'crew', 'GET')).team.map((m) => m.handle), ['boss']);
  assert.equal((await boss('offer', 'ann')).status, 200);
  assert.equal((await boss('offer', 'ann')).status, 409);
  assert.match(one("SELECT text FROM member_notices WHERE member = 'id-ann'").text, /contract/);
  const r = await act('ann', 'sign');
  assert.deepEqual([r.state, r.roles], ['signed', ['Fact checker', 'Historian']]);
  assert.equal(one("SELECT COUNT(*) AS n FROM member_notices WHERE member = 'id-ann' AND seen IS NULL").n, 0, 'the offer message is done with');
  const { team } = await call(null, 'crew', 'GET');
  assert.deepEqual(team.map((m) => [m.handle, m.roles]), [['boss', ['Founder']], ['ann', ['Fact checker', 'Historian']]]);
  assert.ok(!JSON.stringify(team).match(/notebooks|example\.com|private\.test/), 'the application stays private');
  assert.equal(one("SELECT role FROM members WHERE handle = 'ann'").role, 'member', 'no staff powers');
  assert.equal((await call('ann', 'mod', 'GET')).status, 403);
  assert.deepEqual(db.prepare("SELECT action FROM staff_log ORDER BY id").all().map((x) => x.action), ['tryout-offer', 'tryout-sign']);
});

test('turning someone down deletes what they wrote, and they can come back in 30 days', async () => {
  seed(); await apply('ann');
  assert.equal((await boss('decline', 'ann')).status, 200);
  const r = row('ann');
  assert.deepEqual([r.state, r.roles, r.about, r.link, r.hours], ['declined', '[]', '', '', '']);
  assert.ok(Math.abs(r.again - now() - 30 * DAY) < 5);
  assert.equal((await act('ann', 'start', { adult: true })).status, 409);
  assert.equal((await boss('offer', 'ann')).status, 409);
});

test('anyone can withdraw or leave, and then nothing is kept', async () => {
  seed(); await apply('ann'); await signed('bob');
  for (const who of ['ann', 'bob']) { assert.equal((await act(who, 'leave')).state, 'new'); assert.equal(row(who), undefined); }
  join('dan'); await quiz('dan', 9);
  assert.equal((await act('dan', 'leave')).state, 'new', 'also after the quiz, before applying');
  assert.equal(row('dan'), undefined);
  join('cat'); await quiz('cat', 2);
  assert.equal((await act('cat', 'leave')).status, 409, 'leaving isn’t a way around the wait');
});

test('the owner can take someone off the team', async () => {
  seed(); await signed('ann');
  assert.deepEqual((await call('boss', 'tryouts', 'GET')).team.map((m) => m.handle), ['ann']);
  assert.equal((await boss('drop', 'ann')).status, 200);
  assert.equal(row('ann'), undefined);
  assert.equal((await boss('drop', 'nobody')).status, 404);
});

test('team members get a badge on their posts, and suspended ones leave the team page', async () => {
  seed(); const id = await start('ann');
  const badge = async () => (await call(null, 'thread', 'GET', { id })).posts[0].rank.team ?? false;
  assert.equal(await badge(), false);
  await apply('ann'); assert.equal(await badge(), false);
  await boss('offer', 'ann'); assert.equal(await badge(), false);
  await act('ann', 'sign'); assert.equal(await badge(), true);
  db.prepare("UPDATE members SET banned = 1 WHERE handle = 'ann'").run();
  assert.deepEqual((await call(null, 'crew', 'GET')).team.map((m) => m.handle), ['boss']);
});

/* ---------- pages ---------- */
test('the join and team pages are built, linked and honest', () => {
  const page = (p) => readFileSync(`dist${p}index.html`, 'utf8'), join = page('/join/');
  for (const w of ['The Tryout', '18 or older', 'volunteer', 'Fact checker', 'Video scout', '/js/tryout.js', '/avatars/the-ref.webp']) assert.ok(join.includes(w), w);
  assert.match(page('/team/'), /data-crew/);
  for (const p of ['/', '/help/', '/about/']) assert.match(page(p), /href="\/join\/"/, p);
  assert.match(page('/privacy/'), /Tryouts<[\s\S]*Only Darkstar can read it/);
  assert.match(page('/forum/mod/'), /\/js\/staff\.js/);
});
test('no quiz question is written in this public project', () => {
  for (const f of ['migrations/0008_tryouts.sql', 'functions/api/tryout.ts', 'public/js/tryout.js', 'src/pages/join.astro']) assert.doesNotMatch(readFileSync(f, 'utf8'), /INSERT INTO tryout_questions/, f);
});
