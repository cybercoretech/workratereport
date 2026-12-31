// Memberships: who may pay, what Stripe is asked for, and which answers from Stripe are believed.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { DAY, call, db, env, now, start } from './helpers/forum-api.mjs';

/** A stand-in for api.stripe.com. */
let stripe;
const price = (key, amount, interval) => ({ id: `price_${key}`, lookup_key: key, unit_amount: amount, currency: 'usd', recurring: { interval, interval_count: 1 } });
const PRICES = () => [price('wrw_ringside_month', 300, 'month'), price('wrw_front_month', 500, 'month'), price('wrw_front_year', 4500, 'year')];
const sub = (id, who, extra = {}) => (stripe.subs[id] = { id, object: 'subscription', livemode: stripe.live, customer: `cus_${who}`, status: 'active', cancel_at_period_end: false, cancel_at: null, metadata: { member: `id-${who}` },
  items: { data: [{ current_period_end: now() + 30 * DAY, price: stripe.prices[1] }] }, ...extra });
beforeEach(() => {
  stripe = { live: true, prices: PRICES(), subs: {}, sessions: {}, asked: [], down: false };
  env.STRIPE_KEY = 'rk_live_x'; env.STRIPE_WEBHOOK_SECRET = 'whsec_test'; env.STRIPE_OPEN = 'yes';
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url), body = new URLSearchParams(init.body ?? ''), path = u.pathname.slice(4), method = init.method ?? 'GET';
    assert.equal(u.origin, 'https://api.stripe.com'); assert.equal(init.headers.authorization, `Bearer ${env.STRIPE_KEY}`); assert.ok(init.headers['stripe-version']);
    stripe.asked.push({ method, path, body: Object.fromEntries(body) });
    const send = (x, status = 200) => Response.json(x, { status });
    if (stripe.down) return send({ error: { type: 'api_error', message: 'secret detail' } }, 500);
    if (path === 'prices') return send({ data: stripe.prices.filter((p) => p.lookup_key === u.searchParams.get('lookup_keys[]')) });
    if (path === 'checkout/sessions' && method === 'POST') return send({ id: 'cs_live_1', url: 'https://checkout.stripe.com/c/pay/1' });
    if (path === 'billing_portal/sessions') return send({ url: 'https://billing.stripe.com/p/1' });
    if (path.startsWith('coupons/')) { const c = stripe.coupons?.[path.slice(8)]; return c ? send(c) : send({ error: {} }, 404); }
    const [kind, id] = path.split('/').slice(-2), x = kind === 'subscriptions' ? stripe.subs[id] : stripe.sessions[id];
    return x ? send(x) : send({ error: {} }, 404);
  };
});
const get = (who = null) => call(who, 'membership', 'GET');
const send = (who, body, extra) => call(who, 'membership', 'POST', { body, ...extra });
const join = (who, plan = 'front', per = 'month', extra = {}) => send(who, { action: 'join', plan, per, agree: true, ...extra });
/** Stripe's signed message. */
const hook = (object, type = 'customer.subscription.updated', { at = now(), secret = 'whsec_test', sign } = {}) => {
  const raw = JSON.stringify({ id: 'evt_1', type, livemode: stripe.live, data: { object } });
  const v1 = sign ?? createHmac('sha256', secret).update(`${at}.${raw}`).digest('hex');
  return call(null, 'stripe', 'POST', { raw, headers: { 'stripe-signature': `t=${at},v1=${'0'.repeat(64)},v1=${v1},v0=abc` }, origin: '' });
};
const row = (who) => db.prepare('SELECT * FROM memberships WHERE member = ?').get(`id-${who}`);

test('nothing can be bought until both Stripe secrets are in', async () => {
  for (const k of ['STRIPE_KEY', 'STRIPE_WEBHOOK_SECRET']) {
    const was = env[k]; delete env[k];
    assert.equal((await get('ann')).open, false); assert.equal((await join('ann')).status, 503); assert.equal((await hook({ id: 'sub_1' })).status, 503);
    env[k] = was;
  }
  assert.equal(stripe.asked.length, 0);
  assert.equal((await get()).open, true);
});
test('with a test key only the owner can try it, because test cards are free', async () => {
  env.STRIPE_KEY = 'rk_test_x';
  assert.deepEqual([(await get('ann')).open, (await get()).open, (await get('mod')).open], [false, false, false]);
  const boss = await get('boss');
  assert.deepEqual([boss.open, boss.test], [true, true]);
  assert.equal((await join('ann')).status, 503);
  assert.equal((await join('boss')).status, 200);
});
test('a live key alone opens nothing: the owner has to say yes as well', async () => {
  for (const say of [undefined, '', 'no', 'true']) {
    env.STRIPE_OPEN = say;
    assert.deepEqual([(await get('ann')).open, (await get()).open, (await join('ann')).status], [false, false, 503], String(say));
  }
  const boss = await get('boss');
  assert.deepEqual([boss.open, boss.test, boss.early], [true, false, true]);
  env.STRIPE_OPEN = 'yes';
  assert.deepEqual([(await get('ann')).open, (await get('boss')).early], [true, false]);
  // "yes" doesn't open a test key: test cards are free.
  env.STRIPE_KEY = 'rk_test_x'; assert.equal((await get('ann')).open, false);
});
test('joining sends people to Stripe’s page with the right price and nothing private', async () => {
  const r = await join('ann', 'front', 'year');
  assert.deepEqual([r.status, r.url], [200, 'https://checkout.stripe.com/c/pay/1']);
  const { body } = stripe.asked.at(-1);
  assert.equal(body.mode, 'subscription'); assert.equal(body['line_items[0][price]'], 'price_wrw_front_year'); assert.equal(body['line_items[0][quantity]'], '1');
  assert.equal(body.client_reference_id, 'id-ann'); assert.equal(body['subscription_data[metadata][member]'], 'id-ann'); assert.match(body['subscription_data[metadata][agreed]'], /^20/);
  assert.match(body.success_url, /^https:\/\/site\.test\/membership\/yours\/\?paid=\{CHECKOUT_SESSION_ID\}$/);
  assert.doesNotMatch(JSON.stringify(body), /private\.test/, 'their email stays here');
  assert.equal(row('ann'), undefined, 'no seat before Stripe says it’s paid');
});
test('joining is refused without the tick, the sign-in, a real seat or the right site', async () => {
  assert.equal((await join(null)).status, 401);
  assert.equal((await join('ann', 'front', 'month', { agree: false })).status, 422);
  for (const [p, t] of [['backstage', 'month'], ['ringside', 'year'], ['front', 'week'], ['__proto__', 'month'], [null, null]]) assert.equal((await join('ann', p, t)).status, 422, `${p} ${t}`);
  assert.equal((await send('ann', { action: 'join', plan: 'front', per: 'month', agree: true }, { origin: 'https://evil.test' })).status, 403);
  db.prepare("INSERT INTO members (id, google_sub, email, handle, role, played_by, created, updated) VALUES ('char', 'c', '', 'tlk', 'member', 'id-boss', 0, 0)").run();
  await call('boss', 'switch', 'POST', { body: { as: 'tlk' } });
  assert.equal((await join('boss')).status, 403);
  assert.ok(!stripe.asked.some((a) => a.path === 'checkout/sessions'));
});
test('a price in Stripe that doesn’t match the page stops the sale', async () => {
  for (const wrong of [{ unit_amount: 700 }, { currency: 'eur' }, { recurring: { interval: 'week', interval_count: 1 } }, { recurring: { interval: 'month', interval_count: 3 } }]) {
    stripe.prices = PRICES(); Object.assign(stripe.prices[1], wrong);
    assert.equal((await join('ann')).status, 502, JSON.stringify(wrong));
  }
  stripe.prices = []; assert.equal((await join('ann')).status, 502);
  assert.ok(!stripe.asked.some((a) => a.path === 'checkout/sessions'));
});
test('when Stripe is down people are told so, without the details', async () => {
  stripe.down = true;
  const r = await join('ann');
  assert.equal(r.status, 502); assert.match(r.error, /haven’t been charged/); assert.doesNotMatch(JSON.stringify(r), /secret|rk_live/);
});

test('Stripe’s message gives the seat, once, in order', async () => {
  sub('sub_1', 'ann'); sub('sub_2', 'bob');
  assert.equal((await hook(stripe.subs.sub_1, 'customer.subscription.created')).status, 200);
  await hook({ id: 'cs_live_2', subscription: 'sub_1' }, 'checkout.session.completed'); await hook(stripe.subs.sub_2);
  const { member } = await get('ann');
  assert.deepEqual([member.plan, member.per, member.amount, member.seat, member.founder, member.active, member.ending, member.shown], ['front', 'month', 500, 1, true, true, false, false]);
  assert.equal((await get('bob')).member.seat, 2);
  assert.doesNotMatch(JSON.stringify(member), /cus_|sub_/);
  assert.equal((await join('ann')).status, 409, 'one seat each');
});
test('messages that Stripe didn’t sign, or signed long ago, change nothing', async () => {
  sub('sub_1', 'ann');
  for (const bad of [{ secret: 'whsec_other' }, { sign: 'zz' }, { sign: '' }, { at: now() - 600 }, { at: now() + 600 }]) assert.equal((await hook(stripe.subs.sub_1, undefined, bad)).status, 400, JSON.stringify(bad));
  assert.equal((await call(null, 'stripe', 'POST', { raw: '{}' })).status, 400);
  assert.equal(stripe.asked.length, 0); assert.equal(row('ann'), undefined);
});
test('what counts is what Stripe says when asked, not what the message says', async () => {
  sub('sub_1', 'ann', { status: 'incomplete' });
  await hook({ ...stripe.subs.sub_1, status: 'active' });
  assert.ok(!(await get('ann')).member?.active);
  stripe.down = true;
  assert.equal((await hook(stripe.subs.sub_1)).status, 500, 'so Stripe tries again later');
});
test('messages about other things, other people or the other mode are ignored', async () => {
  sub('sub_1', 'nobody'); sub('sub_2', 'ann', { livemode: false }); sub('sub_3', 'ann', { metadata: {} });
  for (const id of ['sub_1', 'sub_2', 'sub_3']) assert.equal((await hook(stripe.subs[id])).status, 200, id);
  assert.equal((await hook({ id: 'in_1' }, 'invoice.paid')).status, 200);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM memberships').get().n, 0);
});
test('canceling keeps the seat until the paid time runs out, and coming back keeps the number', async () => {
  const s = sub('sub_1', 'ann'); await hook(s);
  s.cancel_at_period_end = true; await hook(s);
  let { member } = await get('ann');
  assert.deepEqual([member.active, member.ending], [true, true]);
  s.cancel_at_period_end = false; s.cancel_at = now() + DAY; await hook(s);
  assert.equal((await get('ann')).member.ending, true);
  s.status = 'canceled'; await hook(s, 'customer.subscription.deleted');
  assert.equal((await get('ann')).member.active, false);
  assert.equal((await join('ann')).status, 200);
  assert.equal(stripe.asked.at(-1).body.customer, 'cus_ann', 'the same customer at Stripe');
  await hook(sub('sub_9', 'ann')); await hook(s, 'customer.subscription.deleted');
  ({ member } = await get('ann'));
  assert.deepEqual([member.active, member.seat], [true, 1], 'an old message doesn’t undo the new one');
});
test('a failed payment gets a week, then the seat goes', async () => {
  const s = sub('sub_1', 'ann', { status: 'past_due' }); await hook(s);
  assert.deepEqual([(await get('ann')).member.active, (await get('ann')).member.late], [true, true]);
  s.items.data[0].current_period_end = now() - 8 * DAY; await hook(s);
  assert.equal((await get('ann')).member.active, false);
});
test('if a renewal message got lost, the page asks Stripe itself', async () => {
  const s = sub('sub_1', 'ann'); await hook(s);
  db.prepare('UPDATE memberships SET until = ?').run(now() - 60);
  assert.ok((await get('ann')).member.until > now() + DAY);
});
test('paying twice keeps the first seat and tells the owner', async () => {
  await hook(sub('sub_1', 'ann')); await hook(sub('sub_2', 'ann')); await hook(stripe.subs.sub_2);
  assert.equal(row('ann').subscription, 'sub_1');
  const told = db.prepare("SELECT text FROM member_notices WHERE member = 'id-boss' AND kind = 'membership'").all();
  assert.equal(told.length, 1); assert.match(told[0].text, /@ann.*two/);
});
test('coming back from Stripe gives the seat right away, but only for your own payment', async () => {
  sub('sub_1', 'ann'); stripe.sessions.cs_live_1 = { client_reference_id: 'id-ann', subscription: 'sub_1' };
  assert.equal((await send('bob', { action: 'paid', session: 'cs_live_1' })).status, 404);
  for (const session of ['../subscriptions/sub_1', 'cs_live_nope', null]) assert.equal((await send('ann', { action: 'paid', session })).status, 404, String(session));
  const r = await send('ann', { action: 'paid', session: 'cs_live_1' });
  assert.deepEqual([r.status, r.member.active, r.member.seat], [200, true, 1]);
  assert.equal(row('bob'), undefined);
});
test('switching seats at Stripe switches the seat here', async () => {
  const s = sub('sub_1', 'ann'); await hook(s);
  s.items.data[0].price = stripe.prices[0]; await hook(s);
  assert.deepEqual([(await get('ann')).member.plan, (await get('ann')).member.amount], ['ringside', 300]);
  // A founding member's old price loses its name when a new price takes it over.
  s.items.data[0].price = { ...stripe.prices[0], lookup_key: null }; await hook(s);
  assert.equal((await get('ann')).member.plan, 'ringside');
});
test('Manage membership opens your own page at Stripe', async () => {
  assert.equal((await send('ann', { action: 'manage' })).status, 404);
  await hook(sub('sub_1', 'ann'));
  assert.equal((await send('ann', { action: 'manage', customer: 'cus_bob' })).url, 'https://billing.stripe.com/p/1');
  assert.deepEqual(stripe.asked.at(-1).body, { customer: 'cus_ann', return_url: 'https://site.test/membership/yours/' });
  assert.equal((await send('ann', { action: 'nonsense' })).status, 422);
});
test('the Supporters page names only people who asked for it', async () => {
  for (const who of ['ann', 'bob', 'mod']) await hook(sub(`sub_${who}`, who));
  assert.deepEqual((await call(null, 'supporters', 'GET')).supporters, []);
  for (const who of ['ann', 'bob', 'mod']) assert.equal((await send(who, { action: 'shown', on: true })).member.shown, true);
  db.prepare("UPDATE members SET visibility = 'private' WHERE handle = 'bob'").run(); db.prepare("UPDATE members SET banned = 1 WHERE handle = 'mod'").run();
  const { supporters } = await call(null, 'supporters', 'GET');
  assert.deepEqual(supporters.map((s) => [s.name, s.handle, s.plan, s.founder]), [['ann', 'ann', 'front', true], ['bob', null, 'front', true]]);
  assert.doesNotMatch(JSON.stringify(supporters), /cus_|private\.test|id-/);
  await send('ann', { action: 'shown', on: false });
  assert.equal((await call(null, 'supporters', 'GET')).supporters.length, 1);
  assert.equal((await send('newbie', { action: 'shown', on: true })).status, 404);
});
test('the badge sits next to posts while the seat is paid for, and changes no rank', async () => {
  const id = await start('ann'), rank = async () => (await call(null, 'thread', 'GET', { id })).posts[0].rank;
  const before = await rank(); assert.equal(before.seat, undefined);
  const s = sub('sub_1', 'ann'); await hook(s);
  assert.deepEqual(await rank(), { ...before, seat: 'Front Row' });
  s.status = 'canceled'; await hook(s);
  assert.equal((await rank()).seat, undefined);
});
test('seats bought while testing don’t count once it’s real', async () => {
  env.STRIPE_KEY = 'rk_test_x'; stripe.live = false; await hook(sub('sub_1', 'boss'));
  assert.equal((await get('boss')).member.active, true);
  env.STRIPE_KEY = 'rk_live_x'; stripe.live = true;
  assert.equal((await get('boss')).member, null);
  assert.equal((await join('boss')).status, 200); assert.equal(stripe.asked.at(-1).body.customer, undefined);
  await hook(sub('sub_2', 'ann')); await hook(sub('sub_3', 'boss'));
  assert.deepEqual([(await get('ann')).member.seat, (await get('boss')).member.seat], [1, 2]);
});
test('founding members are the first fifty', async () => {
  await hook(sub('sub_1', 'ann')); db.prepare('UPDATE memberships SET seat = 50').run();
  assert.equal((await get()).founders, 0);
  await hook(sub('sub_2', 'bob'));
  assert.deepEqual([(await get('ann')).member.founder, (await get('bob')).member.founder], [true, false]);
});

/* ---------- the built pages ---------- */
const html = (p) => readFileSync(`dist${p}index.html`, 'utf8');
test('the pages say what it costs, that it renews and that nothing earned is for sale', () => {
  const page = html('/membership/').split('<main')[1];
  for (const words of [/\$3/, /\$5/, /\$45 a year/, /\$10/, /renews/, /Cancel/, /never sold/, /Stripe/, /Opens soon/]) assert.match(page, words);
  assert.match(html('/membership/join/'), /noindex/); assert.match(html('/membership/yours/'), /noindex/);
  assert.match(html('/privacy/'), /Memberships<[\s\S]*Stripe’s own page/); assert.match(html('/support/').split('<main')[1], /href="\/membership\/"/);
  assert.ok(existsSync('dist/supporters/index.html'));
  // Only art we made ourselves goes on anything paid.
  const own = /^\/(avatars|sections|brand|board)\//;
  for (const p of ['/membership/', '/membership/join/', '/membership/yours/']) for (const [, src] of html(p).split('<main')[1].split('</main>')[0].matchAll(/<img[^>]+src="([^"]+)"/g)) assert.match(src, own, src);
});

/* What a Front Row seat unlocks */
const FRONT = ['rocker', 'cowboy', 'ghoul', 'queen', 'punk', 'beast'];
const wear = (who, avatar) => call(who, 'me', 'PATCH', { body: { avatar } });
const face = (who) => db.prepare('SELECT avatar FROM members WHERE id = ?').get(`id-${who}`).avatar;
test('the extra avatars need a Front Row seat', async () => {
  assert.equal((await wear('ann', 'rocker')).status, 422);
  await hook(sub('sub_1', 'ann', { items: { data: [{ current_period_end: now() + 30 * DAY, price: stripe.prices[0] }] } }));
  assert.equal((await wear('ann', 'rocker')).status, 422, 'Ringside');
  assert.equal((await call('ann', 'me', 'GET')).member.front, false);
  await hook(sub('sub_1', 'ann'));
  assert.equal((await call('ann', 'me', 'GET')).member.front, true);
  for (const a of FRONT) { assert.equal((await wear('ann', a)).status, 200, a); assert.equal(face('ann'), `preset:${a}`); }
  assert.equal((await wear('bob', 'the-ref')).status, 422);
  assert.equal((await wear('boss', 'ghoul')).status, 200, 'the owner has all of them');
});
test('the extra avatar goes back when the seat does, and nobody else’s changes', async () => {
  await hook(sub('sub_1', 'ann')); await hook(sub('sub_2', 'bob'));
  await wear('ann', 'queen'); await wear('bob', 'punk'); await wear('boss', 'beast');
  await hook(sub('sub_1', 'ann', { cancel_at_period_end: true }));
  assert.equal(face('ann'), 'preset:queen', 'canceled, but still paid for');
  await hook(sub('sub_1', 'ann', { status: 'canceled' }), 'customer.subscription.deleted');
  await hook(sub('sub_2', 'bob', { items: { data: [{ current_period_end: now() + 30 * DAY, price: stripe.prices[0] }] } }));
  assert.deepEqual([face('ann'), face('bob'), face('boss')], ['preset:emblem', 'preset:emblem', 'preset:beast']);
});
test('an avatar you picked yourself stays when a seat ends', async () => {
  await hook(sub('sub_1', 'ann')); await wear('ann', 'fan');
  await hook(sub('sub_1', 'ann', { status: 'canceled' }));
  assert.equal(face('ann'), 'preset:fan');
});
test('Front Row reads a new era page first, and everyone can on the day', async () => {
  const look = (who, era = 'test-era') => call(who, 'early', 'GET', { path: `/early/${era}/`, params: { path: [era, ''] } });
  env.EARLY = { 'test-era': new Date(Date.now() + 864e5).toISOString() };
  await hook(sub('sub_1', 'ann'));
  assert.equal((await look('ann')).status, 200); assert.equal((await look('boss')).status, 200);
  for (const who of [null, 'bob']) { const r = await look(who); assert.equal(r.status, 302); assert.equal(r.headers.get('location'), '/eras/test-era/#need-seat'); assert.match(r.headers.get('cache-control'), /no-store/); }
  env.EARLY = { 'test-era': new Date(Date.now() - 1000).toISOString() };
  assert.equal((await look(null)).status, 200);
  assert.equal((await look('ann', 'nothing')).status, 302);
});
test('the pages show the avatars, the first look and the refund', () => {
  const page = readFileSync('dist/membership/index.html', 'utf8'), account = readFileSync('dist/account/index.html', 'utf8');
  for (const a of FRONT) {
    assert.ok(existsSync(`dist/avatars/${a}.webp`), a); assert.ok(readFileSync(`dist/avatars/${a}.webp`).length < 40e3, a);
    assert.ok(page.includes(`/avatars/${a}.webp`), a); assert.match(account, new RegExp(`<input[^>]*value="${a}"[^>]*disabled`), a);
  }
  assert.match(page, /a week before everyone else/); assert.match(page, /14 days/);
});

/* The opening sale: the first three months for less */
const inDays = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const coupon = (plan, off, extra = {}) => ({ id: `wrw_opening_${plan}`, amount_off: off, percent_off: null, currency: 'usd', duration: 'repeating', duration_in_months: 3, valid: true, ...extra });
const sale = (extra) => { env.STRIPE_SALE = inDays(30); stripe.coupons = { wrw_opening_front: coupon('front', 200, extra), wrw_opening_ringside: coupon('ringside', 100, extra) }; };
const lastJoin = () => stripe.asked.findLast((a) => a.path === 'checkout/sessions').body;
test('the sale takes the right amount off the monthly seats, and nothing off the year', async () => {
  sale();
  assert.deepEqual((await get()).sale, { until: inDays(30), months: 3, prices: { ringside: 200, front: 300 } });
  assert.equal((await join('ann', 'front', 'month', { sale: true })).status, 200); assert.equal(lastJoin()['discounts[0][coupon]'], 'wrw_opening_front');
  assert.equal((await join('ann', 'ringside', 'month', { sale: true })).status, 200); assert.equal(lastJoin()['discounts[0][coupon]'], 'wrw_opening_ringside');
  assert.equal((await join('ann', 'front', 'year')).status, 200); assert.equal(lastJoin()['discounts[0][coupon]'], undefined);
});
test('no sale before it is set, after its last day, with a bad date, or for someone who had a seat before', async () => {
  sale();
  for (const day of [undefined, '', 'soon', '2027-13-45', inDays(-2)]) { env.STRIPE_SALE = day; assert.equal((await get()).sale, null, String(day)); }
  env.STRIPE_SALE = inDays(0); assert.ok((await get()).sale, 'its last day counts');
  await hook(sub('sub_1', 'ann', { status: 'canceled' }));
  assert.equal((await get('ann')).sale, null);
  assert.equal((await join('ann')).status, 200); assert.equal(lastJoin()['discounts[0][coupon]'], undefined);
});
test('nobody is charged a price they weren’t shown', async () => {
  sale();
  assert.equal((await join('ann')).status, 409, 'the page showed the regular price');
  env.STRIPE_SALE = inDays(-2);
  assert.equal((await join('ann', 'front', 'month', { sale: true })).status, 409, 'the page showed the sale price');
  for (const wrong of [{ amount_off: 100000 }, { currency: 'eur' }, { duration: 'forever' }, { duration_in_months: 12 }, { valid: false }]) { sale(wrong); assert.equal((await join('ann', 'front', 'month', { sale: true })).status, 502, JSON.stringify(wrong)); }
  assert.ok(!stripe.asked.some((a) => a.path === 'checkout/sessions'));
});
test('your membership says what the next payment really is', async () => {
  const next = async () => (await call('ann', 'membership', 'GET', { query: '?next' })).member.next, end = (d) => now() + d * DAY;
  const on = (discounts) => hook(sub('sub_1', 'ann', { discounts }));
  await on([{ id: 'di_1', end: end(60), source: { coupon: 'wrw_opening_front' } }]); assert.equal(await next(), 300);
  await on([{ id: 'di_1', end: end(30) - 5, source: { coupon: 'wrw_opening_front' } }]); assert.equal(await next(), 500, 'the sale is over by then');
  await on([{ id: 'di_1', end: end(60), source: { coupon: 'wrw_opening_ringside' } }]); assert.equal(await next(), 500, 'that one was for the other seat');
  await on([]); assert.equal(await next(), 500);
  await on([{ id: 'di_1', end: end(60), source: { coupon: 'something_else' } }]); assert.equal(await next(), null, 'unknown, so no amount');
  stripe.down = true; assert.equal(await next(), null);
});
test('the sale has its tag, and the page only shows it when there is a sale', () => {
  const page = readFileSync('dist/membership/index.html', 'utf8');
  assert.match(page, /<div[^>]*data-sale[^>]*hidden/); assert.ok(readFileSync('dist/brand/sale-tag.webp').length < 60e3); assert.match(page, /sale-tag\.webp/);
});
