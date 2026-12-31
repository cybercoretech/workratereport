/* Memberships: the seats, the check before paying, your own seat and the Supporters page. Talks to /api/membership.
   Cards are only ever typed on Stripe's own pages. */
(() => {
  const box = document.querySelector('[data-membership]');
  if (!box) return;
  const M = window.WRMember, { json, esc } = M, view = box.dataset.membership, $ = (s) => box.querySelector(s), all = (s) => box.querySelectorAll(s);
  const OPTIONS = [['front', 'month', 5, 'Front Row, $5 a month'], ['front', 'year', 45, 'Front Row, $45 a year. Three months free'], ['ringside', 'month', 3, 'Ringside, $3 a month']];
  const NAME = { front: 'Front Row', ringside: 'Ringside' }, OOPS = 'No connection. Try again.';
  const day = (d) => d.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }), at = (t) => day(new Date(t * 1000));
  const dayOf = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }), usd = (c) => (c % 100 ? (c / 100).toFixed(2) : c / 100);
  const send = (body) => json('/api/membership', { method: 'POST', body: JSON.stringify(body) }).catch(() => ({ error: OOPS }));
  const put = (k, text) => { $(`[data-s="${k}"]`).textContent = text; }, state = (html) => { const e = $('[data-state]'); e.innerHTML = html; e.hidden = !html; };
  const signIn = (back) => `<a href="/api/auth/google?return=${encodeURIComponent(back)}">Sign in with Google</a> first, so your seat goes to the right person.`;
  // Only ever leaves for Stripe itself.
  const leave = (url) => { const u = new URL(url); if (u.protocol === 'https:' && u.hostname.endsWith('.stripe.com')) { location.href = u.href; return true; } return false; };

  function stub(s) {
    const e = $('[data-stub]'), q = (k) => e.querySelector(`[data-${k}]`);
    e.classList.toggle('ring', s.plan === 'ringside');
    q('art').src = JSON.parse(q('art').dataset.art)[s.plan];
    q('lvl').textContent = NAME[s.plan]; q('name').textContent = s.name; q('founder').hidden = !s.founder;
    q('since').textContent = new Date(s.since * 1000).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    q('seatbox').hidden = !s.seat; q('seat').textContent = `No. ${s.seat}`;
  }

  function seats(r) {
    for (const e of all('[data-buy]')) e.hidden = !r.open || Boolean(r.member?.active);
    for (const e of all('[data-soon]')) { e.hidden = r.open && !r.member?.active; if (r.member?.active) e.textContent = e.closest('li').querySelector('h3').textContent === r.member.name ? 'This is your seat' : 'Switch under Your membership'; }
    $('[data-mine]').hidden = !r.member;
    if (r.sale) {
      $('[data-sale]').hidden = false; $('[data-until]').textContent = dayOf(r.sale.until);
      for (const [plan, was, more] of [['ringside', 3, ''], ['front', 5, '. Or $45 for the whole year']]) $(`[data-price="${plan}"]`).innerHTML = `<s><span class="visually-hidden">Regular price </span>$${was}</s> <b>$${usd(r.sale.prices[plan])}</b> a month for your first ${r.sale.months} months, then $${was}${more}`;
    }
    if (r.open && !r.founders) $('[data-founding]').hidden = true;
  }

  function join(r) {
    if (!r.open) return state('Memberships open soon. <a href="/membership/">See the seats</a>.');
    const want = new URLSearchParams(location.search).get('seat');
    if (!r.signedIn) return state(signIn(`/membership/join/?seat=${NAME[want] ? want : 'front'}`));
    if (r.member?.active) return state('You already have a seat. <a href="/membership/yours/">Go to your membership</a>.');
    const form = $('[data-form]'), msg = $('[data-msg]');
    let [plan, per, price] = OPTIONS.find((o) => o[0] === want) ?? OPTIONS[0];
    const low = (p = plan, t = per) => (t === 'month' && r.sale ? usd(r.sale.prices[p]) : 0);
    $('[data-options]').innerHTML = OPTIONS.map(([p, t, full, name]) => [p, t, low(p, t) ? `${NAME[p]}, $${low(p, t)} a month for ${r.sale.months} months, then $${full}` : name]).map(([p, t, text]) => `<label class="mb-opt"><input type="radio" name="seat" value="${p}-${t}"${p === plan && t === per ? ' checked' : ''}> ${text}</label>`).join('');
    const draw = () => {
      const next = new Date(), d = next.getDate(), cut = low();
      next.setMonth(next.getMonth() + (per === 'year' ? 12 : cut ? r.sale.months : 1));
      if (next.getDate() !== d) next.setDate(0); // January 31 renews on the last day of February
      put('seat', NAME[plan]); put('now', `$${cut || price}.00`); put('then', `${cut ? `$${cut}.00 a month until ${day(next)}. From that day, ` : ''}$${price}.00 every ${per}${cut ? '' : `, starting ${day(next)}`}, until you cancel`);
      put('agree', `I’m 18 or older, and I understand this renews at ${cut ? `$${cut} a month for the first ${r.sale.months} months, then ` : ''}$${price} every ${per} until I cancel.`);
      stub({ plan, name: r.name, founder: r.founders > 0, since: r.member?.since ?? Date.now() / 1000, seat: r.member?.seat });
    };
    form.addEventListener('change', (ev) => { if (ev.target.name !== 'seat') return; [plan, per, price] = OPTIONS.find((o) => `${o[0]}-${o[1]}` === ev.target.value); form.elements.agree.checked = false; draw(); });
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const b = form.querySelector('button');
      b.disabled = true; msg.textContent = '';
      const x = await send({ action: 'join', plan, per, agree: form.elements.agree.checked, sale: low() > 0 });
      if (x.ok && leave(x.url)) return;
      b.disabled = false; msg.textContent = x.error || 'That didn’t work. Try again.';
    });
    // The browser's Back button can bring this page back with the button still off.
    addEventListener('pageshow', () => { form.querySelector('button').disabled = false; });
    state(''); form.hidden = false; draw();
  }

  async function yours(r) {
    const q = new URLSearchParams(location.search), paid = q.get('paid');
    if (paid) history.replaceState(null, '', location.pathname);
    let words = '';
    if (paid && r.signedIn) {
      if (!r.member?.active) { const x = await send({ action: 'paid', session: paid }); if (x.ok) r.member = x.member; }
      words = r.member?.active ? 'You’re in. Thanks for helping keep the lights on.' : 'Stripe is still confirming your payment. Refresh this page in a minute.';
    }
    if (!r.signedIn) return state(signIn('/membership/yours/'));
    $('[data-none]').hidden = Boolean(r.member || paid);
    if (r.free && !r.member?.active) {
      stub({ plan: 'front', name: r.name, founder: true, since: r.free.since }); $('[data-stub] [data-founder]').textContent = 'The Opening Five';
      put('seat', 'Front Row, won in the Opening Five'); put('status', `Free until ${at(r.free.until)}`); put('next', 'None. It ends by itself');
      for (const e of all('[data-manage], [data-manage-note], [data-showbox], [data-again], [data-none]')) e.hidden = true;
      $('[data-seatview]').hidden = false; return state('Darkstar picked your story. Enjoy the seat.');
    }
    if (!r.member) return state(esc(words) || 'You don’t have a membership yet.');
    const draw = (m) => {
      stub({ ...m, name: r.name });
      put('seat', `${m.name}, $${m.amount / 100} a ${m.per}`);
      put('status', !m.active ? 'Ended' : m.late ? 'Your last payment didn’t go through. Check your card under Manage membership' : m.ending ? `Canceled. Your seat is yours until ${at(m.until)}` : 'Active');
      put('next', !m.active || m.ending ? 'None' : m.late ? 'Stripe will try your card again' : `${m.next == null ? '' : `$${(m.next / 100).toFixed(2)} on `}${at(m.until)}`);
      $('[data-shown]').checked = m.shown; $('[data-showbox]').hidden = !m.active; $('[data-again]').hidden = m.active;
    };
    state(esc(words) || (r.member.active ? '' : 'Your seat has ended. Your stub number is still yours if you come back.'));
    $('[data-seatview]').hidden = false; draw(r.member);
    const msg = $('[data-msg]');
    $('[data-manage]').addEventListener('click', async (ev) => {
      const b = ev.currentTarget; b.disabled = true; msg.textContent = '';
      const x = await send({ action: 'manage' });
      if (x.ok && leave(x.url)) return;
      b.disabled = false; msg.textContent = x.error || 'That didn’t work. Try again.';
    });
    addEventListener('pageshow', (ev) => { if (ev.persisted) location.reload(); });
    $('[data-shown]').addEventListener('change', async (ev) => {
      const c = ev.currentTarget, on = c.checked; c.disabled = true; msg.textContent = '';
      const x = await send({ action: 'shown', on });
      c.disabled = false; if (!x.ok) { c.checked = !on; msg.textContent = x.error || OOPS; }
    });
  }

  if (view === 'supporters') {
    json('/api/supporters').catch(() => ({})).then((r) => {
      if (!r.ok) return state('The list didn’t load. Refresh the page to try again.');
      state(r.supporters.length ? '' : 'Nobody is up here yet. Members can add their name from their membership page.');
      $('ul').innerHTML = r.supporters.map((s) => `<li><img src="${esc(M.avatar(s.avatar))}" alt="" width="64" height="64" loading="lazy"><div><b>${s.handle ? `<a href="/u/${encodeURIComponent(s.handle)}/">${esc(s.name)}</a>` : esc(s.name)}</b><span>${esc(s.seat)}${s.founder ? ', founding member' : ''}</span></div></li>`).join('');
    });
    return;
  }
  json(`/api/membership${view === 'yours' ? '?next' : ''}`).catch(() => ({})).then((r) => {
    if (!r.ok) { if (view !== 'seats') state('This didn’t load. Refresh the page to try again.'); return; }
    $('[data-test]').hidden = !r.test && !r.early;
    if (r.early) $('[data-test]').textContent = 'Not open yet: only you can see this. The Stripe key is live, so a real card is really charged.';
    for (const e of all('[data-week]')) e.hidden = !r.week;
    ({ seats, join, yours })[view](r);
  });
})();
