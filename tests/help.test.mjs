// The help page and The Manager, who picks from written answers. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { ai, call, db } from './helpers/forum-api.mjs';

const GROUPS = JSON.parse(readFileSync('functions/_lib/help.json', 'utf8'));
const ITEMS = GROUPS.flatMap((g) => g.items);
const BOARD = JSON.parse(readFileSync('functions/_lib/board.json', 'utf8'));
const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const main = (p) => page(p).split('<main')[1].split('</main>')[0];
const answer = (id) => ITEMS.find((x) => x.id === id).a;
const VEC = JSON.parse(readFileSync('functions/_lib/help-vectors.json', 'utf8'));
/** The saved numbers for one wording, as the model would send them. */
const vector = (id, n = 0) => {
  const at = ITEMS.slice(0, ITEMS.findIndex((x) => x.id === id)).reduce((s, x) => s + 1 + x.ask.length, 0) + n;
  const all = new Int8Array(new Uint8Array(Buffer.from(VEC.data, 'base64')).buffer);
  return [...all.slice(at * VEC.size, (at + 1) * VEC.size)].map((v) => v / 127);
};
const ask = (q, extra = {}) => call(null, 'help', 'POST', { body: { q }, ...extra });

test('every answer is on the page, so it works without the bot', () => {
  const html = main('/help/');
  for (const x of ITEMS) assert.match(html, new RegExp(`<details[^>]* id="${x.id}"`), x.id);
  assert.equal(new Set(ITEMS.map((x) => x.id)).size, ITEMS.length);
  assert.match(html, /mailto:support@workratereport\.com/);
});
test('every button in an answer leads to a real page', () => {
  for (const x of ITEMS) if (x.go) assert.ok(existsSync(`dist${x.go[1]}index.html`), x.go[1]);
});
test('the numbers in the answers match the forum’s own rules', () => {
  const rank = (n) => BOARD.ranks.find((r) => r.name === n);
  assert.match(answer('ranks'), new RegExp(`Curtain Jerker at ${rank('Curtain Jerker').posts} posts and a Mid-Carder at ${rank('Mid-Carder').posts}`));
  assert.match(answer('ranks'), new RegExp(`Hall of Famer at ${rank('Hall of Famer').posts.toLocaleString('en-US')}`));
  assert.match(answer('links-pictures'), new RegExp(`Pictures open up at ${BOARD.ranks.find((r) => r.pictures).posts} posts`));
  assert.equal(BOARD.ranks[0].links, 1);
  assert.match(answer('win-belt'), new RegExp(`${BOARD.contest.ratings} ratings from ${BOARD.contest.raters} different people`));
});
test('visitors can find it, it says it is a bot, and privacy covers it', () => {
  for (const p of ['/', '/forum/', '/contact/']) assert.match(page(p), /href="\/help\/"/, p);
  assert.match(main('/help/'), /is a bot/);
  assert.match(main('/privacy/'), /The Manager/);
});
test('nobody can wear The Manager’s face', async () => {
  assert.ok(existsSync('dist/avatars/the-manager.webp'));
  assert.doesNotMatch(main('/account/'), /the-manager/);
  assert.notEqual((await call('ann', 'me', 'PATCH', { body: { avatar: 'preset:the-manager' } })).status, 200);
});
test('the saved numbers belong to the current questions', () => {
  const words = ITEMS.flatMap((x) => [x.q, ...x.ask]);
  assert.equal(VEC.of, createHash('sha256').update(JSON.stringify(words)).digest('hex'), 'run node scripts/help-vectors.mjs');
  assert.equal(Buffer.from(VEC.data, 'base64').length, words.length * VEC.size);
});

test('a clear question gets its answer, and only the words go to the model', async () => {
  ai.vector = vector('win-belt', 2);
  const r = await ask('  how do i win a championship  ');
  assert.deepEqual([r.status, r.answer], [200, 'win-belt']);
  assert.ok(r.near.length && !r.near.includes('win-belt'));
  assert.deepEqual(ai.matched[0].words, ['how do i win a championship']);
});
test('an unrelated question gets no made-up answer', async () => {
  ai.vector = vector('win-belt').map((v, i) => (i % 2 ? v : -v));
  const r = await ask('who won the royal rumble in 1992');
  assert.deepEqual([r.status, r.answer, r.near], [200, null, []]);
});
test('empty, long and cross-site questions never reach the model', async () => {
  assert.equal((await ask('')).status, 422);
  assert.equal((await ask('x'.repeat(201))).status, 422);
  assert.equal((await ask(['a'])).status, 422);
  assert.equal((await ask('hello there', { origin: 'https://evil.test' })).status, 403);
  assert.equal(ai.matched.length, 0);
});
test('when the model is down it says so, and the page takes over', async () => {
  ai.vector = new Error('out of free use');
  assert.equal((await ask('how do i sign in')).status, 503);
  ai.vector = [1, 2, 3];
  assert.equal((await ask('how do i sign in')).status, 503);
});
test('one visitor cannot use up the day', async () => {
  ai.vector = vector('sign-in');
  for (let i = 0; i < 30; i++) assert.equal((await ask('how do i sign in')).status, 200);
  assert.equal((await ask('how do i sign in')).status, 429);
  assert.equal(ai.matched.length, 30);
});
test('questions are not stored, and old counters are cleared', async () => {
  ai.vector = vector('sign-in');
  db.prepare("INSERT INTO rate_limits (bucket, window, count) VALUES ('help:old', 5, 1), ('auth:old', 5, 1)").run();
  await ask('zanzibar sign in');
  const rows = db.prepare('SELECT * FROM rate_limits').all();
  assert.ok(!JSON.stringify(rows).includes('zanzibar') && !JSON.stringify(rows).includes('unknown'));
  assert.deepEqual(rows.filter((r) => r.bucket.endsWith(':old')).map((r) => r.bucket), ['auth:old']);
});

test('the page’s own word match finds the everyday questions', () => {
  const box = { window: {}, document: { getElementById: () => null } };
  vm.runInNewContext(readFileSync('public/js/help.js', 'utf8'), box);
  const find = (q) => box.window.WRHelp.match(q, ITEMS).answer;
  for (const [q, id] of [['how do i delete my account', 'delete-account'], ['can’t post a picture', 'links-pictures'], ['win a belt', 'win-belt'], ['spoiler', 'spoilers'], ['buy you a coffee', 'donate'], ['weather in ohio', null], ['how do i', null]]) assert.equal(find(q), id, q);
});
