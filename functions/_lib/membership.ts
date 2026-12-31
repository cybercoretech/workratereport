// Memberships. Stripe holds the cards, the payments and the receipts. The site keeps a copy of each
// subscription's state, and always asks Stripe for it: nothing in a browser or a message is taken at its word.
import type { Env } from './env';
import { freeSeat, running } from './five';
import { freeWeek } from './week';
import { FIRST_AVATAR, FRONT_AVATARS, now, type Member } from './members';

export const SEATS: Record<string, { name: string; prices: Record<string, number> }> = {
  ringside: { name: 'Ringside', prices: { month: 300 } },
  front: { name: 'Front Row', prices: { month: 500, year: 4500 } },
};
export const FOUNDERS = 50;
/** How long a seat outlives its paid time while Stripe retries a card. */
const GRACE = 7 * 86400;
const ALIVE = "('active', 'trialing', 'past_due')";
const alive = (status: string) => ALIVE.includes(`'${status}'`);

export const isLive = (env: Env) => /^[rs]k_live_/.test(env.STRIPE_KEY ?? '');
/** A live key isn't enough to sell to everybody: the owner also has to set STRIPE_OPEN to "yes". */
export const isPublic = (env: Env) => isLive(env) && env.STRIPE_OPEN === 'yes';
/** Off until both secrets are in. Before it's public only the owner gets in. A test key is never public, because anyone can type a test card. */
export const openTo = (env: Env, me: Member | null) => Boolean(env.STRIPE_KEY && env.STRIPE_WEBHOOK_SECRET) && (isPublic(env) || me?.role === 'admin');

/** The opening sale: cents off each monthly seat for a new member's first months. Stripe takes it off through the coupons wrw_opening_<seat>. */
export const SALE = { months: 3, off: { ringside: 100, front: 200 } as Record<string, number> };
/** What to show, or null when there's no sale for this person. Only a first seat gets it. */
export function saleFor(env: Env, seat: Seat | null) {
  const day = env.STRIPE_SALE ?? '', end = /^\d{4}-\d\d-\d\d$/.test(day) ? Date.parse(`${day}T23:59:59-08:00`) : NaN;
  if (seat || !(end > Date.now())) return null;
  return { until: day, months: SALE.months, prices: Object.fromEntries(Object.entries(SALE.off).map(([plan, off]) => [plan, SEATS[plan].prices.month - off])) };
}

export async function stripe<T>(env: Env, path: string, form?: Record<string, string>): Promise<T> {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: form ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${env.STRIPE_KEY}`, 'stripe-version': '2026-12-16.endive', ...(form && { 'content-type': 'application/x-www-form-urlencoded' }) },
    ...(form && { body: new URLSearchParams(form).toString() }),
  });
  if (!res.ok) throw new Error(`Stripe said ${res.status} to ${path.split(/[/?]/)[0]}`);
  return res.json();
}

/** Stripe's signature: HMAC-SHA256 of "<time>.<body>", no more than five minutes old. */
export async function signedByStripe(secret: string, header: string, body: string) {
  const parts = header.split(',').map((p) => p.split('=')), t = Number(parts.find(([k]) => k === 't')?.[1]);
  if (!Number.isInteger(t) || Math.abs(now() - t) > 300) return false;
  const text = new TextEncoder(), key = await crypto.subtle.importKey('raw', text.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  for (const [k, v] of parts) {
    if (k !== 'v1' || !/^[0-9a-f]{64}$/.test(v ?? '')) continue;
    if (await crypto.subtle.verify('HMAC', key, Uint8Array.from(v.match(/../g)!, (h) => parseInt(h, 16)), text.encode(`${t}.${body}`))) return true;
  }
  return false;
}

interface Price { id: string; lookup_key: string | null; unit_amount: number; currency: string; recurring: { interval: string; interval_count: number } | null }
interface Subscription { id: string; livemode: boolean; customer: string; status: string; cancel_at_period_end: boolean; cancel_at: number | null; metadata: { member?: string }; items: { data: { current_period_end: number; price: Price }[] } }

/** The price to charge. It has to match what the page says, or nothing is sold. */
export async function priceOf(env: Env, plan: string, per: string) {
  const p = (await stripe<{ data: Price[] }>(env, `prices?active=true&lookup_keys[]=wrw_${plan}_${per}`)).data[0];
  if (p?.unit_amount !== SEATS[plan].prices[per] || p.currency !== 'usd' || p.recurring?.interval !== per || p.recurring.interval_count !== 1) throw new Error(`The Stripe price wrw_${plan}_${per} is missing or doesn't match the site`);
  return p.id;
}

/** The coupon for a sale seat. Like the price, it has to match what the page says. */
export async function couponOf(env: Env, plan: string) {
  const id = `wrw_opening_${plan}`, c = await stripe<{ amount_off: number | null; percent_off: number | null; currency: string | null; duration: string; duration_in_months: number | null; valid: boolean }>(env, `coupons/${id}`);
  if (!c.valid || c.amount_off !== SALE.off[plan] || c.percent_off || c.currency !== 'usd' || c.duration !== 'repeating' || c.duration_in_months !== SALE.months) throw new Error(`The Stripe coupon ${id} doesn't match the site`);
  return id;
}

interface Discount { end: number | null; source?: { coupon: string | { id: string } | null } }
/** What the next payment comes to, in cents. Null if Stripe can't say, or knows of a discount we don't. */
export async function nextPayment(env: Env, s: Seat) {
  try {
    const { discounts } = await stripe<{ discounts?: Discount[] }>(env, `subscriptions/${s.subscription}?expand[]=discounts`);
    let amount = s.amount;
    for (const d of discounts ?? []) {
      if (d.end !== null && d.end <= s.until) continue;
      const c = d.source?.coupon, id = typeof c === 'string' ? c : c?.id, plan = /^wrw_opening_(ringside|front)$/.exec(id ?? '')?.[1];
      if (!plan) return null;
      if (plan === s.plan) amount -= SALE.off[plan]; // The coupon only works on its own seat.
    }
    return amount;
  } catch (e) { console.error(String(e)); return null; }
}

/** Asks Stripe about a subscription and saves the answer. */
export async function refresh(env: Env, id: string) {
  const asked = Date.now(), s = await stripe<Subscription>(env, `subscriptions/${id}`), live = Number(isLive(env)), member = s.metadata.member;
  if (!member || s.livemode !== isLive(env)) return;
  const had = await env.DB.prepare('SELECT plan, subscription, status, live FROM memberships WHERE member = ?1').bind(member).first<{ plan: string; subscription: string; status: string; live: number }>();
  const item = s.items.data[0], [, plan] = /^wrw_(ringside|front)_/.exec(item.price.lookup_key ?? '') ?? [undefined, had?.subscription === id ? had.plan : undefined];
  if (!plan) throw new Error('A subscription has a price without a wrw_ lookup key');
  if (had && had.live === live && had.subscription !== id && alive(had.status) && alive(s.status)) {
    await env.DB.prepare(`INSERT INTO member_notices (member, kind, text, created) SELECT o.id, 'membership', t.words, ?2 FROM members o,
        (SELECT '@' || handle || ' has two memberships at Stripe. Cancel and refund the extra one there: ' || ?3 AS words FROM members WHERE id = ?1) t
      WHERE o.role = 'admin' AND NOT EXISTS (SELECT 1 FROM member_notices n WHERE n.member = o.id AND n.text = t.words)`).bind(member, now(), id).run();
    return;
  }
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO memberships (member, live, customer, subscription, plan, per, amount, status, until, ending, checked) SELECT id, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11 FROM members WHERE id = ?1
      ON CONFLICT(member) DO UPDATE SET customer = excluded.customer, subscription = excluded.subscription, plan = excluded.plan, per = excluded.per, amount = excluded.amount, status = excluded.status,
        until = excluded.until, ending = excluded.ending, checked = excluded.checked, live = excluded.live,
        seat = CASE WHEN live = excluded.live THEN seat END, since = CASE WHEN live = excluded.live THEN since END
      WHERE live < excluded.live OR (live = excluded.live AND checked <= excluded.checked AND (subscription = excluded.subscription OR excluded.status IN ${ALIVE}))`)
      .bind(member, live, s.customer, id, plan, item.price.recurring?.interval ?? 'month', item.price.unit_amount, s.status, item.current_period_end, s.cancel_at_period_end || s.cancel_at ? 1 : 0, asked),
    env.DB.prepare(`UPDATE memberships SET since = ?2, seat = (SELECT COALESCE(MAX(x.seat), 0) + 1 FROM memberships x WHERE x.live = memberships.live) WHERE member = ?1 AND seat IS NULL AND status IN ${ALIVE}`).bind(member, now()),
    // No Front Row seat anymore: an avatar that came with it goes back to the emblem.
    env.DB.prepare(`UPDATE members SET avatar = '${FIRST_AVATAR}', updated = ?2 WHERE id = ?1 AND role != 'admin' AND avatar IN (${FRONT_AVATARS.map((a) => `'preset:${a}'`).join(', ')})
      AND NOT EXISTS (SELECT 1 FROM memberships WHERE member = ?1 AND plan = 'front' AND status IN ${ALIVE})
      AND NOT EXISTS (SELECT 1 FROM free_seats y WHERE y.member = ?1 AND ${running()})`).bind(member, now()),
  ]);
}

export interface Seat { customer: string; subscription: string; plan: string; per: string; amount: number; status: string; until: number; ending: number; seat: number | null; since: number | null; shown: number }
export const seatOf = (env: Env, me: Member) => env.DB.prepare('SELECT * FROM memberships WHERE member = ?1 AND live = ?2').bind(me.id, Number(isLive(env))).first<Seat>();
export const holds = (s: Seat | null) => Boolean(s && alive(s.status) && s.until > now() - GRACE);
/** Front Row's extras. The owner has them all, and in opening week so does everybody. */
export const frontRow = async (env: Env, me: Member) => {
  if (me.role === 'admin' || freeWeek(env)) return true;
  const s = await seatOf(env, me);
  return (holds(s) && s?.plan === 'front') || Boolean(await freeSeat(env, me.id));
};
/** The same test in SQL, for a memberships row called x. */
export const paidUp = (env: Env) => `x.live = ${Number(isLive(env))} AND x.status IN ${ALIVE} AND x.until > ${now() - GRACE}`;
export const shownSeat = (s: Seat | null) => s && {
  plan: s.plan, name: SEATS[s.plan].name, per: s.per, amount: s.amount, active: holds(s), late: s.status === 'past_due', until: s.until, ending: Boolean(s.ending),
  seat: s.seat, founder: s.seat !== null && s.seat <= FOUNDERS, since: s.since, shown: Boolean(s.shown),
};
