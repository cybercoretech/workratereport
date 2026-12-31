/* Me vs. Meltzer: Darkstar's ratings are in the database, so the page sorts itself when it opens.
 * Every match starts under "Waiting on my rating"; member.js has the ratings. */
(() => {
  const TITLES = { higher: 'I rated it higher', lower: 'Meltzer rated it higher', agree: 'We agree', waiting: 'Waiting on my rating' };
  /** A quarter star apart or less is agreeing. The biggest gaps come first. */
  function split(rows) {
    const out = { higher: [], lower: [], agree: [], waiting: [] }, both = [];
    for (const r of rows) {
      if (r.mine === null) { out.waiting.push(r); continue; }
      const gap = Math.round((r.mine - r.dave) * 100) / 100;
      both.push({ ...r, gap });
    }
    both.sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
    for (const r of both) out[r.gap > 0.25 ? 'higher' : r.gap < -0.25 ? 'lower' : 'agree'].push(r);
    const avg = both.reduce((s, r) => s + r.gap, 0) / (both.length || 1);
    out.score = [both.length, out.agree.length, out.higher.length, out.lower.length, both.length ? `${avg > 0 ? '+' : avg < 0 ? '−' : '±'}${Math.abs(avg).toFixed(2)}` : '—'];
    return out;
  }
  globalThis.WRVersus = { split };
  if (typeof document === 'undefined') return;
  const table = document.querySelector('table:has(tr[data-dave])');
  if (!table) return;
  window.WRMember.darkstar().then((mine) => {
    const rows = [...table.querySelectorAll('tr[data-dave]')].map((el) => ({ el, mine: mine[el.dataset.id] ?? null, dave: Number(el.dataset.dave) }));
    const groups = split(rows);
    if (!groups.score[0]) return;
    for (const [k, title] of Object.entries(TITLES)) {
      if (!groups[k].length) continue;
      const t = table.cloneNode(true), h = t.querySelector('h2');
      h.id = k; h.textContent = title;
      t.tBodies[0].replaceChildren(...groups[k].map((r) => r.el));
      table.before(t);
    }
    table.remove();
    document.querySelectorAll('.i-score dd').forEach((dd, i) => { dd.textContent = groups.score[i]; });
    document.querySelector('[data-versus-none]')?.remove();
  });
})();
