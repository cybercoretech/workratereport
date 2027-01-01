// Sal Marchetti, the bot that runs Outlaw Territory's contracts: the clock, the news and the warnings. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { DAY, call, db, env, now } from './helpers/forum-api.mjs';
import { signed as message } from '../scripts/post-signings.mjs';

const WEEK = 7 * DAY, at = (round, hours) => { env.SEASON = { starts: new Date((now() + hours * 3600 - (round - 1) * WEEK) * 1000).toISOString() }; };
const tick = () => call(null, 'clock', 'POST', { origin: '' }), news = () => call(null, 'clock', 'GET');
const bid = (who, slug, weekly, weeks = 2) => call(who, 'contracts', 'POST', { body: { action: 'bid', who: slug, weekly, bonus: 0, weeks } });
const ready = async (who) => { db.prepare(`INSERT INTO outlaws (member, name, home, say, style, side, face, why, bio, promo, state, note, created, updated, hung) VALUES (?1, ?1, 'Ohio', 'they', 'brawler', 'hero', '', 'why', 'bio', 'promo', 'up', '', 1, 1, 1)`).run(`id-${who}`); await call(who, 'bank', 'POST', { body: { action: 'open' } }); };
const told = (who, kind = 'sal-open') => db.prepare('SELECT text FROM member_notices WHERE member = ? AND kind = ? ORDER BY id').all(`id-${who}`, kind).map((n) => n.text);
const topics = () => db.prepare("SELECT * FROM forum_threads WHERE match_id LIKE 'deals-%'").all();
const later_ = () => db.prepare('UPDATE member_notices SET created = created - ?').run(WEEK);

test('with no season date, the clock does nothing', async () => {
  await ready('ann'); env.SEASON = { starts: null }; assert.equal((await tick()).status, 200); assert.equal(told('ann').length, 0); assert.equal(topics().length, 0); assert.deepEqual((await news()).signings, []);
});
test('the offers get opened on time even if nobody is on the site', async () => {
  await ready('ann'); at(1, 5); await bid('ann', 'hank-maddox', 400); at(1, -1); await tick(); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM otw_contracts').get().n, 1);
});
test('Sal posts who signed where, once, under his own name, and never what they’re paid', async () => {
  await ready('ann'); at(1, 5); await bid('ann', 'hank-maddox', 437); at(1, -1); await tick(); await tick(); const [t, more] = topics(); assert.ok(t); assert.equal(more, undefined); assert.equal(t.room, 'booking');
  const r = await call(null, 'thread', 'GET', { id: t.id }), p = r.posts[0]; assert.deepEqual([p.author.name, p.author.bot, r.thread.author.name], ['Sal Marchetti', true, 'Sal Marchetti']); assert.match(p.body, /Hank Maddox/); assert.match(p.body, /ann/); assert.match(p.body, /week 2/); assert.doesNotMatch(p.body, /437|\$/); assert.equal(r.thread.match, null);
});
test('a week with no news gets no post', async () => { await ready('ann'); at(1, -1); await tick(); assert.equal(topics().length, 0); });
test('a member’s name can’t break the post', async () => {
  await ready('ann'); db.prepare("UPDATE members SET display_name = '[x](http://evil.test) **Ann**' WHERE id = 'id-ann'").run(); at(1, 5); await bid('ann', 'hank-maddox', 400); at(1, -1); await tick(); assert.doesNotMatch(db.prepare('SELECT body FROM forum_posts').get().body, /\]\(http:\/\/evil/);
});
test('when offers open, everybody with a wrestler and an account hears it once', async () => {
  await ready('ann'); at(1, 60); await tick(); assert.equal(told('ann').length, 0, 'not before Saturday'); at(1, 5); await tick(); await tick(); assert.equal(told('ann').length, 1); assert.match(told('ann')[0], /week 1/); assert.equal(told('bob').length, 0, 'Bob isn’t playing');
  db.prepare("UPDATE member_notices SET seen = 1").run(); await tick(); assert.equal(told('ann').length, 1, 'reading it doesn’t bring it back');
});
test('he warns you about a deal that’s running out, and about payroll you can’t cover', async () => {
  await ready('ann'); at(1, 5); await bid('ann', 'hank-maddox', 400, 2); await bid('ann', 'zane-carter', 400, 4); at(1, -1); await tick(); later_(); at(2, 5); await tick(); assert.doesNotMatch(told('ann')[0], /runs out|payroll/);
  at(2, -1); await tick(); later_(); db.prepare("UPDATE otw_bank SET amount = 0").run(); at(3, 5); await tick(); const last = told('ann').at(-1); assert.match(last, /Hank Maddox.*(runs|ran) out/); assert.match(last, /400 Bucks.*0 Bucks/);
});
test('if the clock breaks, the owner hears about it once a day and nothing is half done', async () => {
  await ready('ann'); at(1, 5); await bid('ann', 'hank-maddox', 400); at(1, -1); db.exec('ALTER TABLE otw_contracts RENAME TO broken'); const log = console.error; console.error = () => {};
  try { assert.equal((await tick()).status, 500); assert.equal((await tick()).status, 500); } finally { console.error = log; }
  assert.equal(db.prepare("SELECT count FROM rate_limits WHERE bucket = 'clock-broke'").get().count, 2); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM otw_rounds').get().n, 0);
  db.exec('ALTER TABLE broken RENAME TO otw_contracts'); assert.equal((await tick()).status, 200); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM otw_contracts').get().n, 1);
});
test('the news for Discord has names and weeks, never money', async () => {
  await ready('ann'); at(1, 5); await bid('ann', 'hank-maddox', 437); at(1, -1); await tick(); const n = await news(); assert.deepEqual([n.round, n.signings], [1, [{ name: 'Hank Maddox', by: 'ann', last: 2 }]]); assert.doesNotMatch(JSON.stringify(n), /437|weekly/);
  const m = message({ ...n, signings: [{ name: 'Hank Maddox', by: '@everyone **Ann**', last: 2 }] }); assert.equal(m.username, 'Sal Marchetti'); assert.deepEqual(m.allowed_mentions, { parse: [] }); assert.doesNotMatch(JSON.stringify(m.embeds), /\*\*Ann\*\*/);
});
test('the Worker rings the site’s bell every fifteen minutes and holds no secrets', async () => {
  const src = readFileSync('workers/clock/wrangler.jsonc', 'utf8'); assert.match(src, /\*\/15 \* \* \* \*/); assert.match(src, /"workers_dev": false/); assert.doesNotMatch(src, /d1_databases/);
  const out = await build({ entryPoints: ['workers/clock/index.ts'], bundle: true, format: 'esm', write: false }), { default: w } = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`), real = globalThis.fetch, rang = [];
  try { globalThis.fetch = async (u, o) => { rang.push([String(u), o.method]); return new Response('', { status: 200 }); }; await w.scheduled(); assert.deepEqual(rang, [['https://workratereport.com/api/clock', 'POST']]); globalThis.fetch = async () => new Response('', { status: 500 }); await assert.rejects(() => w.scheduled()); } finally { globalThis.fetch = real; }
});
test('nobody can pass for Sal, and his page says he’s a bot', async () => {
  assert.equal((await call('ann', 'outlaw', 'POST', { body: { action: 'draft', name: 'Sal Marchetti' } })).status, 422); assert.match(readFileSync('dist/outlaw/contracts/index.html', 'utf8'), /Sal Marchetti[^]*bot/); assert.ok(existsSync('public/avatars/sal.webp'));
  assert.match(readFileSync('functions/_lib/names.ts', 'utf8'), /'salmarchetti'/);
});
