/* Outlaw Territory contracts ([data-contracts]). Talks to /api/contracts. */
(() => {
  const root = document.querySelector('[data-contracts]'), { json, esc } = window.WRMember ?? {};
  if (!root || !json) return;
  const $ = (s) => root.querySelector(s), cards = [...root.querySelectorAll('[data-who]')], nameOf = (slug) => cards.find((c) => c.dataset.who === slug)?.dataset.name ?? '';
  const cash = (n) => `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US')}`, weeks = (n) => `${n} ${n === 1 ? 'week' : 'weeks'}`, cap = Number(root.dataset.cap), spots = Number(root.dataset.spots);
  const when = (t) => new Date(t * 1000).toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const box = $('dialog'), form = $('[data-form]'), F = form.elements; let now = null, on = null;
  const send = (body) => json('/api/contracts', body ? { method: 'POST', body: JSON.stringify(body) } : undefined).catch(() => ({ error: 'No connection. Try again.' }));

  function show(r) {
    now = r; const m = r.mine, can = r.state === 'open' && m && !r.owner && m.account && m.poster;
    $('[data-when]').textContent = { none: 'Offers open the Saturday before the season starts. We’ll set the date soon.', waiting: `Offers for week ${r.round} open ${when(r.opens)}.`, open: `Offers for week ${r.round} are open until ${when(r.closes)}.`, over: 'The season is over, and so are the contracts.' }[r.state];
    const todo = !r.signedIn ? [['/account/?return=%2Foutlaw%2Fcontracts%2F', 'Sign in with Google']] : r.owner ? [] : [!m.poster && ['/outlaw/blackballed/', 'Create your wrestler'], !m.account && ['/outlaw/bank/', 'Open a bank account']].filter(Boolean);
    $('[data-todo]').hidden = !todo.length; $('[data-todo]').innerHTML = todo.map(([to, t]) => `<a class="btn" href="${to}">${t}</a>`).join('');
    $('[data-own]').hidden = !m || r.owner || Boolean(todo.length);
    if (m) {
      $('[data-balance]').textContent = cash(m.balance); $('[data-payroll]').textContent = `${cash(m.payroll)} of ${cash(cap)}`; $('[data-open-spots]').textContent = `${m.spots} of ${spots}`;
      $('[data-stable]').innerHTML = m.stable.map((d) => `<li><img src="/outlaw/roster/${esc(d.who)}.webp" alt="" width="640" height="640"><b>${esc(nameOf(d.who))}</b>${cash(d.weekly)} a week, through week ${d.last}</li>`).join('') + '<li><span class="ct-spot">Open spot</span></li>'.repeat(Math.max(0, spots - m.stable.length));
      const list = (at, rows) => { $(at).hidden = !rows.length; $(`${at} ul`).innerHTML = rows.join(''); };
      list('[data-offers]', m.bids.map((b) => `<li><b>${esc(nameOf(b.who))}</b><span>${cash(b.weekly)} a week for ${weeks(b.weeks)}${b.bonus ? `, ${cash(b.bonus)} bonus` : ''}</span></li>`));
      list('[data-results]', m.results.map((b) => `<li><b>${esc(nameOf(b.who))}</b><span>${b.won ? 'Signed with you' : esc(b.why)}</span></li>`));
    }
    for (const t of r.talent) for (const c of cards.filter((x) => x.dataset.who === t.slug)) {
      const mineToo = m?.bids.some((b) => b.who === t.slug), b = c.querySelector('[data-offer]');
      c.querySelector('[data-state]').innerHTML = t.signed ? `Signed with <a href="${t.signed.house ? `/outlaw/roster/${esc(t.signed.house)}/` : `/u/${encodeURIComponent(t.signed.handle)}/`}">${esc(t.signed.name)}</a>${t.signed.house ? ' (house stable)' : ''} through week ${t.signed.last}` : mineToo ? 'Your offer is in' : '';
      b.hidden = !(can && t.free); b.textContent = mineToo ? 'Change your offer' : 'Make an offer'; b.setAttribute('aria-label', `${b.textContent}: ${c.dataset.name}`);
    }
  }
  const cost = () => { const w = Number(F.weekly.value) || 0, b = Number(F.bonus.value) || 0, n = Number(F.weeks.value); $('[data-cost]').textContent = `${cash(b + w)} when they sign, ${cash(b + w * n)} by the end. You have ${cash(now.mine.balance)}.`; };
  const bad = (t = '') => { $('[data-bad]').textContent = t; };
  function offer(card) {
    on = card.dataset.who; const had = now.mine.bids.find((b) => b.who === on);
    $('[data-title]').textContent = `Your offer to ${card.dataset.name}`; $('[data-about]').textContent = `Asking ${cash(Number(card.dataset.asks))} a week. ${card.querySelector('.ct-wants').textContent.trim().replace(/([^.])$/, '$1.')}`;
    F.weeks.innerHTML = now.lengths.map((n) => `<option value="${n}">${weeks(n)}</option>`).join('');
    F.weekly.value = had?.weekly ?? card.dataset.asks; F.bonus.value = had?.bonus ?? 0; if (had) F.weeks.value = had.weeks;
    $('[data-withdraw]').hidden = !had; bad(); cost(); box.showModal(); F.weekly.focus();
  }
  async function done(body) {
    const all = [...form.querySelectorAll('button')]; all.forEach((b) => { b.disabled = true; });
    const r = await send(body); all.forEach((b) => { b.disabled = false; });
    if (!r.ok) return bad(r.error || 'That didn’t work. Try again.');
    box.close(); show(r); cards.find((c) => c.dataset.who === on)?.querySelector('[data-offer]').focus();
  }
  form.addEventListener('input', cost);
  form.addEventListener('submit', (e) => { e.preventDefault(); done({ action: 'bid', who: on, weekly: Number(F.weekly.value), bonus: Number(F.bonus.value), weeks: Number(F.weeks.value) }); });
  root.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if ('offer' in b.dataset) offer(b.closest('[data-who]')); else if ('close' in b.dataset) box.close(); else if ('withdraw' in b.dataset) done({ action: 'withdraw', who: on }); });
  send().then((r) => (r.ok ? show(r) : ($('[data-when]').textContent = r.error || 'The calendar didn’t load. Try again in a minute.')));
})();
