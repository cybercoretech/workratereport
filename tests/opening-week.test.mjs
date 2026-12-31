// Opening week: everybody who signs in has Front Row's extras, free, until the end of January 7, 2027. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { DAY, call, db, env, now } from './helpers/forum-api.mjs';

const WEEK = JSON.parse(readFileSync('src/data/opening-week.json', 'utf8'));
const day = (n) => new Date((now() + n * DAY) * 1000).toISOString();
const on = () => { env.WEEK = { opens: day(-1), closes: day(3) }; }, over = () => { env.WEEK = { opens: day(-9), closes: day(-1) }; };
const wear = (who, avatar) => call(who, 'me', 'PATCH', { body: { avatar } });
const me = async (who) => (await call(who, 'me', 'GET')).member;
const seat = (who, plan) => db.prepare("INSERT INTO memberships (member, live, customer, subscription, plan, per, amount, status, until, ending, checked) VALUES (?, 0, 'c', ?, ?, 'month', 500, 'active', ?, 0, 1)").run(`id-${who}`, `sub_${who}`, plan, now() + 30 * DAY);

test('the week ends when January 7 does, in Pacific time', () => {
  const say = (t) => new Date(t).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  assert.equal(say(Date.parse(WEEK.closes) - 1000), 'January 7 at 11:59 PM'); assert.match(WEEK.closesText, /^January 7, 11:59 PM/);
});
test('during the week every member has Front Row’s extras, and before or after it they don’t', async () => {
  assert.equal((await wear('ann', 'queen')).status, 422);
  on(); assert.equal((await me('ann')).front, true); assert.equal((await wear('ann', 'queen')).member.avatar, 'preset:queen');
  over(); assert.equal((await me('ann')).front, false); assert.equal((await wear('bob', 'punk')).status, 422);
});
test('when the week ends, a Front Row avatar goes back unless that member has the seat', async () => {
  on(); for (const who of ['ann', 'bob', 'mod']) await wear(who, 'queen');
  seat('bob', 'front'); seat('mod', 'ringside'); over();
  assert.deepEqual([(await me('ann')).avatar, (await me('bob')).avatar, (await me('mod')).avatar], ['preset:emblem', 'preset:queen', 'preset:emblem']);
});
test('it’s never a membership: no card, no stub, no supporter badge', async () => {
  on(); const r = await call('ann', 'membership', 'GET');
  assert.equal(r.week, Date.parse(env.WEEK.closes) / 1000); assert.equal(r.member, null); assert.equal(r.free, null);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM memberships').get().n, 0);
  over(); assert.equal((await call('ann', 'membership', 'GET')).week, null);
});
test('the pages say it’s free, and that paying now is charged now', () => {
  const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');
  assert.match(page('/membership/'), /<div[^>]*data-week[^>]*hidden/); assert.ok(page('/membership/').includes(WEEK.closesText));
  assert.match(page('/membership/join/'), /<p[^>]*data-week[^>]*hidden[^>]*>[^<]*charged today/);
  assert.match(page('/'), /Front Row is free/);
});
test('the line over the Grand Opening counts down to midnight, then says what day it is', () => {
  const c = vm.createContext({}); vm.runInContext(readFileSync('public/js/opening.js', 'utf8'), c);
  const at = (s) => c.WROpening.dayLine(Date.parse(s));
  assert.equal(at('2026-12-31T21:58:57-08:00'), 'New Year’s Eve. 2027 starts in 2:01:03');
  assert.equal(at('2026-12-31T23:59:59-08:00'), 'New Year’s Eve. 2027 starts in 0:00:01');
  assert.equal(at('2027-01-01T00:00:00-08:00'), 'New Year’s Day, 2027');
  assert.equal(at('2027-01-02T00:00:00-08:00'), 'Opening week');
});
