// The Opening Five: Darkstar picks the five best blackballed stories, and each gets a free Front Row seat. Run `npm run build` first.
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAY, ai, call, db, env, join, lock } from './helpers/forum-api.mjs';

const FIVE = JSON.parse(readFileSync('src/data/opening-five.json', 'utf8')), OPENS = Date.parse(FIVE.opens), CLOSES = Date.parse(FIVE.closes);
const at = (t) => { mock.timers.reset(); mock.timers.enable({ apis: ['Date'], now: t }); db.prepare('UPDATE member_sessions SET expires = 9999999999, staff_until = CASE WHEN staff_until > 0 THEN 9999999999 ELSE staff_until END').run(); };
afterEach(() => mock.timers.reset());
const FORM = { name: 'Mack Brannigan', home: 'Parts Unknown', say: 'they', style: 'brawler', side: 'hero', look: { head: 'broad', face: 'mean', build: 'big', hair: 'mullet', beard: 'horseshoe', paint: 'none', mask: 'none', gear: 'vest', skin: 'tan', hairColor: 'brown', main: 'black', trim: 'red' }, height: 76, weight: 285, finisher: 'The Last Call', move: 'hold', entrance: 'Walks out slow with a lunch box.', territory: 'texas', skills: { power: 6, speed: 4, tech: 3, tough: 8, talk: 4 }, why: 'Told the boss his toupee was on backwards.', bio: 'Mack told one joke about one hairpiece, and it cost them eleven bookings.', promo: 'I looked at that thing on his head and I told the truth. Bring a comb.' };
const hang = (who, enter = true, body = {}) => { ai.say = 'safe'; return call(who, 'outlaw', 'POST', { body: { action: 'hang', ...FORM, enter, ...body } }); };
const five = (who = 'boss') => call(who, 'five', 'GET'), act = (who, action, handle) => call(who, 'five', 'POST', { body: { action, handle } });
const row = (who = 'ann') => db.prepare('SELECT * FROM free_seats WHERE member = ?').get(`id-${who}`);
const me = async (who) => (await call(who, 'me', 'GET')).member;
const win = async (who = 'ann') => { at(OPENS + 1000); await hang(who); at(CLOSES + 1000); return act('boss', 'give', who); };

test('the dates match what the page says, and the contest runs through January 7', () => {
  const say = (t) => new Date(t).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  assert.equal(say(OPENS), 'January 1 at 12:00 AM'); assert.equal(say(CLOSES - 1000), 'January 7 at 11:59 PM'); assert.match(FIVE.closesText, /January 7, 11:59 PM/);
});
test('you enter by ticking the box, only while it’s open, and you can change your mind', async () => {
  at(OPENS - 1000); await hang('ann'); assert.equal(row(), undefined, 'too early'); assert.equal((await call('ann', 'outlaw', 'GET')).five.open, false);
  at(OPENS); await hang('ann', false); assert.equal(row(), undefined, 'didn’t tick it'); await hang('ann', 'yes'); assert.equal(row(), undefined, 'only a real tick counts');
  await hang('ann'); assert.ok(row().entered); assert.deepEqual((await call('ann', 'outlaw', 'GET')).five, { open: true, entered: true });
  await hang('ann', false); assert.equal(row(), undefined); await hang('ann'); await call('ann', 'outlaw', 'POST', { body: { action: 'remove' } }); assert.equal(row(), undefined, 'deleting the outlaw leaves the contest');
  at(CLOSES); await hang('ann'); assert.equal(row(), undefined, 'too late');
});
test('changing a poster after it closes doesn’t take you out', async () => { at(OPENS); await hang('ann'); at(CLOSES + 1000); await hang('ann', false); assert.ok(row()); });
test('the staff can’t enter', async () => { at(OPENS); await hang('mod'); await hang('boss'); assert.equal(row('mod'), undefined); assert.equal(row('boss'), undefined); });
test('only the owner sees the entries, and only the ones that are up', async () => {
  at(OPENS); await hang('ann'); await hang('bob'); db.prepare("UPDATE outlaws SET state = 'waiting' WHERE member = 'id-bob'").run();
  for (const who of [null, 'bob', 'mod', 'deputy']) assert.equal((await five(who)).status, 403, who); lock('boss'); assert.equal((await five()).status, 403);
});
test('the owner’s list has the stories, not the private parts', async () => {
  at(OPENS); await hang('ann'); await hang('bob'); db.prepare("UPDATE outlaws SET state = 'waiting' WHERE member = 'id-bob'").run();
  const r = await five(); assert.deepEqual(r.entries.map((e) => e.by.handle), ['ann']); assert.equal(r.entries[0].why, FORM.why); assert.equal(r.left, 5); assert.equal(r.judging, false); assert.doesNotMatch(JSON.stringify(r), /id-ann|private\.test/);
});
test('nobody wins before it closes, so everyone gets the same chance', async () => { at(OPENS); await hang('ann'); assert.equal((await act('boss', 'give', 'ann')).status, 409); assert.equal(row().given, null); });
test('a winner gets Front Row for three months, is told, and it’s written down', async () => {
  assert.equal((await win()).status, 200); assert.equal(new Date(row().until * 1000).toISOString().slice(0, 10), '2027-04-08');
  assert.equal((await me('ann')).front, true); assert.equal((await me('bob')).front, false);
  assert.match(db.prepare("SELECT text FROM member_notices WHERE member = 'id-ann' ORDER BY id DESC").get().text, /Opening Five.*April/s); assert.equal(db.prepare('SELECT action FROM staff_log ORDER BY id DESC').get().action, 'five-give');
  assert.deepEqual((await call('ann', 'membership', 'GET')).free, { until: row().until, since: row().given, name: 'Front Row' }); assert.equal((await call('ann', 'membership', 'GET')).member, null, 'nothing at Stripe');
  assert.equal((await call(null, 'outlaw', 'GET', { query: '?wall=1' })).wall[0].five, true);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM memberships').get().n, 0, 'no founding spot is used');
});
test('it ends by itself, and a Front Row avatar goes back to the emblem', async () => {
  await win(); db.prepare("UPDATE members SET avatar = 'preset:punk' WHERE id IN ('id-ann', 'id-bob')").run(); assert.equal((await me('ann')).avatar, 'preset:punk');
  at(row().until * 1000 + 1000); const m = await me('ann'); assert.equal(m.front, false); assert.equal(m.avatar, 'preset:emblem'); assert.equal((await call('ann', 'membership', 'GET')).free, null);
  db.prepare("INSERT INTO memberships (member, live, customer, subscription, plan, per, amount, status, until, ending, checked) VALUES ('id-bob', 0, 'c', 's', 'front', 'month', 500, 'active', 9999999999, 0, 1)").run();
  assert.equal((await me('bob')).avatar, 'preset:punk', 'a paid seat keeps its picture');
});
test('five seats, one each, for people whose poster is up', async () => {
  at(OPENS); for (const n of [1, 2, 3, 4, 5, 6]) { join(`w${n}`); await hang(`w${n}`); db.prepare("UPDATE outlaws SET state = 'up' WHERE member = ?").run(`id-w${n}`); }
  at(CLOSES); for (const n of [1, 2, 3, 4, 5]) assert.equal((await act('boss', 'give', `w${n}`)).status, 200, n);
  assert.equal((await act('boss', 'give', 'w6')).status, 409); assert.equal((await act('boss', 'give', 'w1')).status, 409); assert.equal((await act('boss', 'give', 'bob')).status, 404); assert.equal((await five()).left, 0);
  assert.equal((await act('mod', 'take', 'w1')).status, 403); assert.equal((await act('boss', 'take', 'w1')).status, 200); assert.equal((await me('w1')).front, false); db.prepare("UPDATE outlaws SET state = 'down' WHERE member = 'id-w6'").run(); assert.equal((await act('boss', 'give', 'w6')).status, 404);
});
test('a paid seat and a free one get along', async () => {
  await win(); db.prepare("INSERT INTO memberships (member, live, customer, subscription, plan, per, amount, status, until, seat, since, checked) VALUES ('id-ann', 1, 'c', 's', 'ringside', 'month', 300, 'active', ?, 1, 1, 1)").run(Math.floor(Date.now() / 1000) + 30 * DAY);
  env.STRIPE_KEY = 'rk_live_x'; assert.equal((await me('ann')).front, true); const seat = (await call(null, 'member', 'GET', { id: 'ann' })).seat; delete env.STRIPE_KEY; assert.equal(seat?.plan, 'front');
});
test('the rules page, the party and the privacy page say what it is', () => {
  const page = (p) => readFileSync(`dist/${p}index.html`, 'utf8'), rules = page('outlaw/opening-five/').split('<main')[1];
  for (const say of [/18 or older/, /nothing to buy/i, /January 7/, /three months/i, /Darkstar picks/, /never renews/]) assert.match(rules, say);
  assert.match(page(''), /data-opening[\s\S]*?href="\/outlaw\/opening-five\/"[\s\S]*?<\/section>/); assert.match(page('outlaw/blackballed/'), /data-enter/); assert.match(page('privacy/'), /The Opening Five/);
});
