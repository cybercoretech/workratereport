// The house stables: our four managers, run by the site, who bid against members while the crowd is small. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAY, call, db, env, now } from './helpers/forum-api.mjs';

const read = (f) => JSON.parse(readFileSync(f, 'utf8')), C = read('src/data/otw-contracts.json'), BANK = read('src/data/otw-bank.json'), ROSTER = read('src/data/otw-roster.json');
const WEEK = 7 * DAY, H = C.houses, MONEY = BANK.open + BANK.pay.find((p) => p.id === 'poster').amount;
const at = (round, hours) => { env.SEASON = { houses: true, starts: new Date((now() + hours * 3600 - (round - 1) * WEEK) * 1000).toISOString() }; };
const tick = () => call(null, 'clock', 'POST', { origin: '' }), look = (who) => call(who, 'contracts', 'GET');
const bid = (who, slug, weekly, bonus = 0, weeks = 2) => call(who, 'contracts', 'POST', { body: { action: 'bid', who: slug, weekly, bonus, weeks } });
const poster = (id) => db.prepare(`INSERT INTO outlaws (member, name, home, say, style, side, face, why, bio, promo, state, note, created, updated, hung) VALUES (?1, ?1, 'Ohio', 'they', 'brawler', 'hero', '', 'why', 'bio', 'promo', 'up', '', 1, 1, 1)`).run(id);
const ready = async (who) => { poster(`id-${who}`); await call(who, 'bank', 'POST', { body: { action: 'open' } }); };
/** More members with a poster and an account. */
const crowd = (n) => { for (let i = 0; i < n; i++) { db.prepare("INSERT INTO members (id, google_sub, email, handle, role, created, updated) VALUES (?1, ?1, ?1, ?2, 'member', 1, 1)").run(`id-c${i}`, `crowd${i}`); poster(`id-c${i}`); db.prepare("INSERT INTO otw_bank (member, kind, ref, amount, week, at) VALUES (?, 'open', '', 5000, 0, 1)").run(`id-c${i}`); } };
const offers = (round) => db.prepare('SELECT * FROM otw_house_offers WHERE round = ? ORDER BY house, who').all(round);
/** Puts in one house offer by hand, as if it had been locked in on Saturday. */
const fixed = (round, who, weekly, { house = 'silas-crowe', weeks = 2 } = {}) => { db.prepare('INSERT OR IGNORE INTO otw_house_rounds (season, round, locked, ready) VALUES (1, ?, 1, 0)').run(round); db.prepare('INSERT INTO otw_house_offers (season, round, house, who, bonus, weekly, weeks) VALUES (1, ?, ?, ?, 0, ?, ?)').run(round, house, who, weekly, weeks); };
const signed = (r, slug) => r.talent.find((t) => t.slug === slug).signed;

test('the four managers lock in their offers once, when bidding opens and not before', async () => {
  at(1, 60); await tick(); assert.equal(offers(1).length, 0);
  at(1, 50); await Promise.all([tick(), tick(), look(null)]); const first = offers(1); assert.equal(new Set(first.map((o) => o.house)).size, 4);
  await tick(); await look(null); assert.deepEqual(offers(1), first, 'locked means locked');
});
test('they can’t see a member’s offer, and they’re locked in before the first one is saved', async () => {
  await ready('ann'); at(1, 50); assert.equal((await bid('ann', 'hank-maddox', 400)).status, 200); const first = offers(1); assert.ok(first.length); await bid('ann', 'hank-maddox', 700); await tick(); assert.deepEqual(offers(1), first);
  db.exec('DELETE FROM otw_house_offers; DELETE FROM otw_house_rounds; ALTER TABLE otw_bids RENAME TO hidden'); await tick(); assert.ok(offers(1).length, 'they work it out without ever reading the members’ offers'); db.exec('ALTER TABLE hidden RENAME TO otw_bids');
});
test('their offers are sealed too: nobody sees them, the owner included', async () => {
  fixed(1, 'ava-storm', 677); at(1, 5); for (const who of [null, 'ann', 'boss']) assert.doesNotMatch(JSON.stringify(await look(who)), /677|silas/, String(who));
  at(1, -1); const r = await look(null); assert.deepEqual(signed(r, 'ava-storm'), { house: 'silas-crowe', name: 'Silas Crowe', last: 2 }); assert.doesNotMatch(JSON.stringify(r), /677|weekly/);
});
test('the better offer wins either way, and a member wins a tie', async () => {
  await ready('ann'); for (const [s, n] of [['victor-sly', 400], ['zane-carter', 350], ['riley-hart', 260]]) fixed(1, s, n, { house: s === 'riley-hart' ? 'lexi-lavish' : 'silas-crowe' });
  at(1, 5); await bid('ann', 'victor-sly', 360); await bid('ann', 'zane-carter', 360); await bid('ann', 'riley-hart', 260); at(1, -1); const r = await look('ann');
  assert.equal(signed(r, 'victor-sly').house, 'silas-crowe'); assert.match(r.mine.results.find((x) => x.who === 'victor-sly').why, /better offer/); assert.equal(signed(r, 'zane-carter').handle, 'ann'); assert.equal(signed(r, 'riley-hart').handle, 'ann');
});
test('a wrestler who signed with a house stable is off the market until the deal runs out', async () => {
  await ready('ann'); fixed(1, 'hank-maddox', 400); at(1, -1); await look(null); db.exec("INSERT INTO otw_house_rounds (season, round, locked, ready) VALUES (1, 2, 1, 0), (1, 3, 1, 0)");
  at(2, 5); assert.equal((await bid('ann', 'hank-maddox', 900)).status, 409); at(3, 5); assert.equal((await bid('ann', 'hank-maddox', 400)).status, 200);
});
test('one steps back for every few members who are ready to play, until none are left', async () => {
  const houses = async () => { db.exec('DELETE FROM otw_house_offers; DELETE FROM otw_house_rounds'); await tick(); return new Set(offers(1).map((o) => o.house)).size; };
  at(1, 50); crowd(H.membersEach - 1); assert.equal(await houses(), 4); db.exec("DELETE FROM outlaws; DELETE FROM otw_bank; DELETE FROM members WHERE id LIKE 'id-c%'");
  crowd(H.membersEach); assert.equal(await houses(), 3); db.exec("DELETE FROM outlaws; DELETE FROM otw_bank; DELETE FROM members WHERE id LIKE 'id-c%'");
  crowd(H.membersEach * 4); assert.equal(await houses(), 0);
});
test('a house that steps back keeps its deals until they run out', async () => {
  fixed(1, 'hank-maddox', 400); at(1, -1); await look(null); crowd(H.membersEach * 4); at(2, 50); await tick(); assert.equal(offers(2).length, 0); at(2, -1); assert.equal(signed(await look(null), 'hank-maddox').house, 'silas-crowe');
});
test('over whole seasons they stay inside the cap, their money and two signings, and leave Ace to the members', async () => {
  for (let season = 0; season < 25; season++) {
    db.exec('DELETE FROM otw_house_offers; DELETE FROM otw_house_rounds; DELETE FROM otw_rounds; DELETE FROM forum_posts; DELETE FROM forum_threads');
    for (let round = 1; round <= C.weeks; round++) {
      at(round, 50); await tick(); at(round, -1); await tick();
      const on = db.prepare('SELECT * FROM otw_house_offers WHERE won = 1 AND walked IS NULL AND round <= ?1 AND round + weeks - 1 >= ?1').all(round); assert.equal(new Set(on.map((o) => o.who)).size, on.length, 'nobody works for two people');
      for (const m of H.managers) { const mine = on.filter((o) => o.house === m.slug); assert.ok(mine.length <= H.signings); assert.ok(mine.reduce((n, o) => n + o.weekly, 0) <= C.cap); }
    }
    const all = db.prepare('SELECT * FROM otw_house_offers').all(); assert.equal(all.filter((o) => o.walked).length, 0, 'they never miss payroll'); assert.ok(all.some((o) => o.won));
    for (const o of all) { const t = C.talent.find((x) => x.slug === o.who); assert.notEqual(o.who, C.face); assert.ok(o.weekly >= t.asks && o.round + o.weeks - 1 <= C.weeks && o.won !== null); if (t.wants === 'clean') assert.notEqual(H.managers.find((m) => m.slug === o.house).side, 'heel'); }
    for (const m of H.managers) assert.ok(all.filter((o) => o.won && o.house === m.slug).reduce((n, o) => n + o.bonus + o.weekly * o.weeks, 0) <= MONEY);
  }
});
test('Sal says it was a house stable, in the forum and on Discord, and never what they paid', async () => {
  fixed(1, 'hank-maddox', 437); at(1, -1); await tick(); const body = db.prepare('SELECT body FROM forum_posts').get().body; assert.match(body, /Hank Maddox.*Silas Crowe’s house stable.*week 2/); assert.doesNotMatch(body, /437|\$/);
  assert.deepEqual((await call(null, 'clock', 'GET')).signings, [{ name: 'Hank Maddox', by: 'Silas Crowe’s house stable', last: 2 }]); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM otw_bank').get().n, 0, 'their money isn’t in the members’ bank');
});
test('if something breaks while they’re picking, nothing is half done', async () => {
  at(1, 50); db.exec('ALTER TABLE otw_house_offers RENAME TO broken'); const log = console.error; console.error = () => {};
  try { assert.equal((await tick()).status, 500); } finally { console.error = log; }
  db.exec('ALTER TABLE broken RENAME TO otw_house_offers'); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM otw_house_rounds').get().n, 0); await tick(); assert.ok(offers(1).length);
});
test('the houses are our real managers, and nobody can sign them', () => {
  const people = ROSTER.flatMap((g) => g.people); assert.equal(H.managers.length, 4);
  for (const m of H.managers) { assert.equal(people.find((p) => p.slug === m.slug).role, 'Manager'); assert.ok(!C.talent.some((t) => t.slug === m.slug)); assert.ok(['hero', 'heel'].includes(m.side)); }
});
test('the season starts on a Monday evening, before Sal’s Discord post goes out', () => {
  const bell = new Date(C.starts); assert.equal(bell.toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric' }), 'Monday, January 18, 2027 at 6 PM');
  assert.ok(Date.UTC(2027, 0, 19, 0, 20) > bell.getTime());
});
test('the page says who the house stables are, that the site runs them, and when it all starts', () => {
  const html = readFileSync('dist/outlaw/contracts/index.html', 'utf8'); assert.match(html, /House stables/); assert.match(html, /run by the site/);
  for (const m of H.managers) assert.match(html, new RegExp(`/outlaw/roster/${m.slug}/`)); assert.match(readFileSync('dist/outlaw/index.html', 'utf8'), /Monday, January 18, 2027/);
});
