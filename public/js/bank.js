/* Your passbook at Last Chance Savings & Loan ([data-bank]). Talks to /api/bank. */
(() => {
  const root = document.querySelector('[data-bank]'), { json, esc } = window.WRMember ?? {};
  if (!root || !json) return;
  const $ = (s) => root.querySelector(s), cash = (n) => `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US')}`, told = (t) => { $('[data-told]').textContent = t; };
  const day = (t) => new Date(t * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  function show(r) {
    const book = r.book ?? [];
    $('[data-balance]').textContent = cash(r.balance ?? 0);
    if (r.name && !r.owner) $('[data-name]').textContent = r.name;
    $('[data-sign]').hidden = r.signedIn !== false; $('[data-open]').hidden = !r.signedIn || r.open || r.owner;
    told(r.signedIn === false ? 'Sign in to open an account. It’s free.' : r.owner ? 'You run the league, so you don’t get an account. Everybody else’s passbook shows here when they sign in.' : r.open ? 'Your newest deposits are at the top.' : 'You don’t have an account yet. Opening one is free.');
    $('[data-book]').hidden = !book.length;
    $('tbody').innerHTML = book.map((l) => `<tr><td>${esc(l.what)}<small>${day(l.at)}</small></td><td>${cash(l.amount)}</td><td>${cash(l.balance)}</td></tr>`).join('');
    for (const s of document.querySelectorAll('[data-left]')) if (r.open && s.dataset.left in r.left) s.textContent = `. ${r.left[s.dataset.left] || 'None'} left this week.`;
  }
  const load = async (opts) => {
    const r = await json('/api/bank', opts).catch(() => ({ error: 'No connection. Try again.' }));
    if (r.ok) show(r); else told(r.error || 'The passbook didn’t load. Try again in a minute.');
    return r.ok;
  };
  $('[data-open]').addEventListener('click', async (e) => { const b = e.currentTarget; b.disabled = true; if (await load({ method: 'POST', body: '{"action":"open"}' })) $('[data-book]').focus(); b.disabled = false; });
  load();
})();
