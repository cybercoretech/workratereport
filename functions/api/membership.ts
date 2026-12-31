// Memberships. GET: whether they're open, any sale, and your own seat (?next: and what its next payment comes to).
// POST { action }: join { plan, per, agree, sale }, paid { session }, manage, shown { on }. Paying happens on Stripe's own page.
import { fail, json, type Env } from '../_lib/env';
import { allow, currentMember, now } from '../_lib/members';
import { freeSeat } from '../_lib/five';
import { writer } from '../_lib/forum';
import { freeWeek } from '../_lib/week';
import { FOUNDERS, SEATS, couponOf, holds, isLive, isPublic, nextPayment, openTo, priceOf, refresh, saleFor, seatOf, shownSeat, stripe } from '../_lib/membership';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const me = await currentMember(env, request), open = openTo(env, me);
  let seat = me && await seatOf(env, me);
  // Stripe's message about a renewal can get lost, so ask again once the paid time is up.
  if (me && seat && open && holds(seat) && seat.until < now()) {
    try { await refresh(env, seat.subscription); seat = await seatOf(env, me); } catch (e) { console.error(String(e)); }
  }
  const used = (await env.DB.prepare('SELECT MAX(seat) AS n FROM memberships WHERE live = ?1').bind(Number(isLive(env))).first<{ n: number | null }>())?.n ?? 0;
  const member = shownSeat(seat), next = seat && member?.active && !seat.ending && new URL(request.url).searchParams.has('next') ? await nextPayment(env, seat) : null;
  return json({ ok: true, open, sale: open ? saleFor(env, seat) : null, test: open && !isLive(env), early: open && isLive(env) && !isPublic(env), signedIn: Boolean(me), name: me ? me.display_name || me.handle : null, member: member && { ...member, next }, free: me && await freeSeat(env, me.id), week: freeWeek(env), founders: Math.max(0, FOUNDERS - used) });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const { me, body } = w, site = new URL(request.url).origin;
  if (me.played_by) return fail(403, 'WRW characters can’t be members. Switch back to yourself first.');
  if (!openTo(env, me)) return fail(503, 'Memberships aren’t open yet');
  if (!(await allow(env, `membership:${me.id}`, 30, 3600))) return fail(429, 'That’s a lot of tries. Wait an hour, or write to support@workratereport.com.');
  const seat = await seatOf(env, me);
  try {
    if (body.action === 'join') {
      const plan = String(body.plan), per = String(body.per);
      if (!Object.hasOwn(SEATS, plan) || !Object.hasOwn(SEATS[plan].prices, per)) return fail(422, 'Pick a seat first');
      if (body.agree !== true) return fail(422, 'Tick the box first, so it’s clear that it renews');
      if (holds(seat)) return fail(409, 'You already have a seat. Use Manage membership to change it.');
      // The page says which price it showed. If the sale began or ended since, they need to see the new one first.
      const onSale = per === 'month' && Boolean(saleFor(env, seat));
      if (onSale !== (body.sale === true)) return fail(409, 'The price just changed. Refresh the page to see it before you pay.');
      const { url } = await stripe<{ url: string }>(env, 'checkout/sessions', {
        mode: 'subscription', 'line_items[0][price]': await priceOf(env, plan, per), 'line_items[0][quantity]': '1', ...(onSale && { 'discounts[0][coupon]': await couponOf(env, plan) }),
        client_reference_id: me.id, 'subscription_data[metadata][member]': me.id, 'subscription_data[metadata][agreed]': new Date().toISOString(),
        success_url: `${site}/membership/yours/?paid={CHECKOUT_SESSION_ID}`, cancel_url: `${site}/membership/join/?seat=${plan}`,
        expires_at: String(now() + 3600), ...(seat && { customer: seat.customer }),
      });
      return json({ ok: true, url });
    }
    if (body.action === 'paid') {
      // Stripe's message usually gets here first. This covers the times it doesn't.
      const id = String(body.session);
      if (!/^cs_(live|test)_\w+$/.test(id)) return fail(404, 'We couldn’t find that payment');
      const s = await stripe<{ client_reference_id: string; subscription: string | null }>(env, `checkout/sessions/${id}`).catch(() => null);
      if (s?.client_reference_id !== me.id || !s.subscription) return fail(404, 'We couldn’t find that payment');
      await refresh(env, s.subscription);
      return json({ ok: true, member: shownSeat(await seatOf(env, me)) });
    }
    if (!['manage', 'shown'].includes(String(body.action))) return fail(422, 'Unknown action');
    if (!seat) return fail(404, 'You don’t have a membership yet');
    if (body.action === 'manage') return json({ ok: true, url: (await stripe<{ url: string }>(env, 'billing_portal/sessions', { customer: seat.customer, return_url: `${site}/membership/yours/` })).url });
    await env.DB.prepare('UPDATE memberships SET shown = ?2 WHERE member = ?1').bind(me.id, body.on === true ? 1 : 0).run();
    return json({ ok: true, member: shownSeat(await seatOf(env, me)) });
  } catch (e) {
    console.error(String(e));
    return fail(502, body.action === 'join' ? 'We couldn’t reach Stripe. You haven’t been charged. Try again in a minute.' : 'We couldn’t reach Stripe. Try again in a minute.');
  }
};
