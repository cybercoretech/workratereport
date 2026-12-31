// Outlaw Territory contracts: sealed bids, stables and payroll. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAY, call, db, env, join, now } from './helpers/forum-api.mjs';

const WEEK = 7 * DAY, C = JSON.parse(readFileSync('src/data/otw-contracts.json', 'utf8')), ROSTER = JSON.parse(readFileSync('src/data/otw-roster.json', 'utf8'));
/** Puts the clock `hours` before the bell that closes a round (or after it, when negative). */
const at = (round, hours) => { env.SEASON = { starts: new Date((now() + hours * 3600 - (round - 1) * WEEK) * 1000).toISOString() }; };
const look = (who) => call(who, 'contracts', 'GET'), act = (who, body, extra) => call(who, 'contracts', 'POST', { body, ...extra });
const bid = (who, slug, weekly, bonus = 0, weeks = 2) => act(who, { action: 'bid', who: slug, weekly, bonus, weeks });
/** A member with a poster up and money in the bank. */
const ready = async (who, { side = 'hero', extra = 0 } = {}) => {
  db.prepare(`INSERT INTO outlaws (member, name, home, say, style, side, face, why, bio, promo, state, note, created, updated, hung) VALUES (?1, ?1, 'Ohio', 'they', 'brawler', ?2, '', 'why', 'bio', 'promo', 'up', '', 1, 1, 1)`).run(`id-${who}`, side);
  await call(who, 'bank', 'POST', { body: { action: 'open' } }); if (extra) db.prepare("INSERT INTO otw_bank (member, kind, ref, amount, week, at) VALUES (?, 'win', 'test', ?, 0, 1)").run(`id-${who}`, extra);
};
const signed = (r, slug) => r.talent.find((t) => t.slug === slug).signed, money = async (who) => (await call(who, 'bank', 'GET')).balance, last = async (who) => (await look(who)).mine.results;

test('nobody can bid until the season has a date, and then only from Saturday to Monday’s bell', async () => {
  await ready('ann'); env.SEASON = { starts: null }; assert.equal((await look(null)).round, null); assert.equal((await bid('ann', 'hank-maddox', 400)).status, 409);
  at(1, 60); assert.equal((await look('ann')).state, 'waiting'); assert.equal((await bid('ann', 'hank-maddox', 400)).status, 409);
  at(1, 5); assert.equal((await look('ann')).state, 'open'); assert.equal((await bid('ann', 'hank-maddox', 400)).status, 200);
});
test('you need to sign in, hang a poster and open an account first', async () => {
  at(1, 5); assert.equal((await bid(null, 'hank-maddox', 400)).status, 401); assert.equal((await act('ann', {}, { origin: 'https://evil.test' })).status, 403);
  assert.match((await bid('ann', 'hank-maddox', 400)).error, /poster/); await ready('bob'); db.prepare("DELETE FROM otw_bank WHERE member = 'id-bob'").run(); assert.match((await bid('bob', 'hank-maddox', 400)).error, /account/);
  assert.equal((await bid('boss', 'hank-maddox', 400)).status, 403, 'the owner runs the league');
});
test('an offer has to make sense, and has to fit your bank and your salary cap', async () => {
  await ready('ann'); at(1, 5);
  for (const a of [['nobody', 400], ['constructor', 400], ['the-conductor', 400], ['mortimer-pike', 400], ['hank-maddox', 0], ['hank-maddox', 99.5], ['hank-maddox', '400'], ['hank-maddox', -5], ['hank-maddox', 400, -1], ['hank-maddox', 400, 0, 3], ['hank-maddox', C.cap + 1], ['hank-maddox', 400, 9000]]) assert.equal((await bid('ann', ...a)).status, 422, JSON.stringify(a));
});
test('bids are sealed: nobody else is told about them, not even how many there are', async () => {
  await ready('ann'); await ready('bob'); at(1, 5); await bid('ann', 'hank-maddox', 777); assert.equal((await look('ann')).mine.bids[0].weekly, 777);
  for (const who of ['bob', null, 'boss']) assert.doesNotMatch(JSON.stringify(await look(who)), /777/, String(who)); assert.equal((await look('bob')).mine.bids.length, 0);
});
test('you can change an offer or take it back before the bell', async () => {
  await ready('ann'); at(1, 5); await bid('ann', 'hank-maddox', 400); assert.equal((await bid('ann', 'hank-maddox', 450)).mine.bids.length, 1); assert.equal((await act('ann', { action: 'withdraw', who: 'hank-maddox' })).mine.bids.length, 0); at(1, -1); assert.equal(signed(await look(null), 'hank-maddox'), null);
});
test('the best offer wins, pays the bonus and the first week, and everybody hears why', async () => {
  await ready('ann'); await ready('bob'); at(1, 5); await bid('ann', 'hank-maddox', 400, 100); await bid('bob', 'hank-maddox', 380); at(1, -1);
  const r = await look(null); assert.equal(signed(r, 'hank-maddox').handle, 'ann'); assert.equal(signed(r, 'hank-maddox').last, 2); assert.equal(await money('ann'), 6000 - 500); assert.equal(await money('bob'), 6000);
  assert.equal((await last('ann'))[0].won, true); assert.match((await last('bob'))[0].why, /better offer/); assert.equal(db.prepare("SELECT COUNT(*) AS n FROM member_notices WHERE member IN ('id-ann', 'id-bob')").get().n, 2);
  assert.doesNotMatch(JSON.stringify(r), /weekly/, 'what somebody pays stays between them and the wrestler');
});
test('settling twice changes nothing', async () => {
  await ready('ann'); at(1, 5); await bid('ann', 'hank-maddox', 400); at(1, -1); await Promise.all([look('ann'), look('ann'), look(null)]); await look('ann'); assert.equal(await money('ann'), 5600); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM otw_contracts').get().n, 1);
});
test('an offer under the asking price is turned down, even when it’s the only one', async () => {
  await ready('ann'); at(1, 5); await bid('ann', 'ace-sterling', 500); at(1, -1); assert.equal(signed(await look(null), 'ace-sterling'), null); assert.match((await last('ann'))[0].why, /asking/);
});
test('Ace won’t sign with a rule breaker, whatever they pay', async () => {
  await ready('ann', { side: 'heel', extra: 9000 }); await ready('bob'); at(1, 5); await bid('ann', 'ace-sterling', 1500, 4000); await bid('bob', 'ace-sterling', 900); at(1, -1);
  assert.equal(signed(await look(null), 'ace-sterling').handle, 'bob'); assert.match((await last('ann'))[0].why, /rule breaker/);
});
test('what a wrestler cares about can beat more money', async () => {
  await ready('ann'); await ready('bob'); at(1, 5); await bid('ann', 'riley-hart', 270, 0, 6); await bid('bob', 'riley-hart', 280); await bid('ann', 'victor-sly', 300, 200); await bid('bob', 'victor-sly', 420); at(1, -1);
  const r = await look(null); assert.equal(signed(r, 'riley-hart').handle, 'ann', 'a steady job'); assert.equal(signed(r, 'victor-sly').handle, 'ann', 'cash up front');
});
test('four signings and the salary cap hold when the bids are opened, and the priciest wrestler goes first', async () => {
  await ready('ann', { extra: 20000 }); at(1, 5); for (const [s, n] of [['riley-hart', 300], ['ace-sterling', 900], ['hank-maddox', 400], ['zane-carter', 600]]) assert.equal((await bid('ann', s, n)).status, 200, s); at(1, -1);
  const r = await look('ann'); assert.ok(signed(r, 'ace-sterling')); assert.ok(r.mine.payroll <= C.cap); assert.equal(r.mine.payroll, 1300); assert.match(r.mine.results.find((x) => x.who === 'zane-carter').why, /salary cap/);
});
test('payroll comes out every week, a deal runs out, and then they’re free again', async () => {
  await ready('ann'); at(1, 5); await bid('ann', 'hank-maddox', 400); at(1, -1); await look(null); at(2, -1); await look(null); assert.equal(await money('ann'), 5200); at(3, -1); const r = await look('ann'); assert.equal(signed(r, 'hank-maddox'), null); assert.equal(await money('ann'), 5200); assert.equal(r.mine.payroll, 0);
});
test('if nobody looks for three weeks, every week is still worked out in order', async () => {
  await ready('ann'); at(1, 5); await bid('ann', 'hank-maddox', 400, 0, 4); at(3, -1); assert.ok(signed(await look(null), 'hank-maddox')); assert.equal(await money('ann'), 6000 - 1200);
});
test('miss payroll and the wrestler walks', async () => {
  await ready('ann'); at(1, 5); await bid('ann', 'hank-maddox', 400, 0, 4); at(1, -1); await look(null); db.prepare("UPDATE otw_bank SET amount = 0 WHERE kind IN ('open', 'poster')").run(); db.prepare("UPDATE otw_bank SET amount = 0 WHERE kind = 'salary'").run();
  at(2, -1); assert.equal(signed(await look(null), 'hank-maddox'), null); assert.equal(await money('ann'), 0); assert.match(db.prepare("SELECT text FROM member_notices WHERE member = 'id-ann' ORDER BY id DESC").get().text, /walked/);
});
test('nobody can bid on a wrestler who’s signed, and late in the season only shorter deals are left', async () => {
  await ready('ann'); await ready('bob'); at(1, 5); await bid('ann', 'hank-maddox', 400, 0, 6); at(1, -1); await look(null); at(2, 5); assert.equal((await bid('bob', 'hank-maddox', 900)).status, 409);
  at(5, 5); assert.deepEqual((await look('bob')).lengths, [2]); assert.equal((await bid('bob', 'zane-carter', 400, 0, 4)).status, 422); at(6, 5); assert.deepEqual((await look('bob')).lengths, [1]); at(6, -1); assert.equal((await look(null)).state, 'over');
});
test('somebody who left or was banned doesn’t win, and leaving frees their wrestlers', async () => {
  await ready('ann'); await ready('bob'); at(1, 5); await bid('ann', 'hank-maddox', 900); await bid('bob', 'hank-maddox', 400); db.prepare("UPDATE members SET banned = 1 WHERE id = 'id-ann'").run(); at(1, -1); assert.equal(signed(await look(null), 'hank-maddox').handle, 'bob');
  db.exec('PRAGMA foreign_keys = ON'); db.prepare("DELETE FROM members WHERE id = 'id-bob'").run(); assert.equal(signed(await look(null), 'hank-maddox'), null);
});
test('everybody who wrestles has a price except the three who sit out, and Ace costs the most', () => {
  const crew = ROSTER.filter((g) => !['announcers', 'unexplained'].includes(g.id)).flatMap((g) => g.people).filter((p) => !['Manager', 'Executive assistant'].includes(p.role)).map((p) => p.slug);
  assert.deepEqual(C.talent.map((t) => t.slug).sort(), crew.sort()); assert.ok(C.talent.every((t) => C.wants[t.wants] && t.asks > 0)); assert.ok(C.talent.every((t) => t.slug === 'ace-sterling' || t.asks < 900)); assert.equal(C.face, 'ace-sterling');
});
test('the page has everybody’s price, and Ace is the face of the league', () => {
  const html = readFileSync('dist/outlaw/contracts/index.html', 'utf8'); for (const t of C.talent) assert.ok(html.includes(`data-who="${t.slug}"`), t.slug);
  assert.match(html, /The face of Outlaw Territory/); assert.match(readFileSync('dist/outlaw/roster/ace-sterling/index.html', 'utf8'), /The face of Outlaw Territory/); assert.doesNotMatch(html, /The Franchise/); assert.match(readFileSync('dist/outlaw/index.html', 'utf8'), /href="\/outlaw\/contracts\/"/);
  assert.match(readFileSync('dist/privacy/index.html', 'utf8'), /sealed/);
});
