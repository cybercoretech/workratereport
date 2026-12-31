/* The OTW Heavyweight Title Tournament ([data-tournament]). Talks to /api/tournament and fills in the bracket. */
(() => {
  const root = document.querySelector('[data-tournament]'), { json, esc } = window.WRMember ?? {};
  if (!root || !json) return;
  const $ = (s) => root.querySelector(s);
  /** The big stories need their own picture size; the bracket's are small. */
  const face = (e, size = 96) => (e.look ? `<canvas width="${size}" height="${size}" data-look-of="${esc(JSON.stringify(e.look))}" aria-hidden="true"></canvas>` : e.slug ? `<img src="/outlaw/roster/${esc(e.slug)}.webp" alt="" width="640" height="640">` : '<span class="tn-blank"></span>');
  const name = (e) => (e.slug ? `<a href="/outlaw/roster/${esc(e.slug)}/">${esc(e.name)}</a>` : e.by ? `<a href="/u/${encodeURIComponent(e.by.handle)}/">${esc(e.name)}</a>` : `<span class="tn-open">${esc(e.name)}</span>`);
  function show(r) {
    if (!r.entrants.length) return;
    const who = (seed) => r.entrants.find((e) => e.seed === seed), all = r.rounds.flatMap((x, i) => x.matches.map((m) => ({ ...m, round: x.name, i })));
    for (const m of all) [m.a, m.b].forEach((seed, k) => {
      const el = $(`[data-slot="${m.i + 1}-${m.spot * 2 + k}"]`), e = seed && who(seed); if (!e) return;
      el.innerHTML = `${face(e)}<span class="tn-seed">${seed}</span>${name(e)}`;
      if (m.winner) { const won = m.winner === seed; el.classList.add(won ? 'is-in' : 'is-out'); el.lastElementChild.insertAdjacentHTML('beforeend', `<span class="visually-hidden">${won ? ', won' : ', lost'}</span>`); }
    });
    const done = all.filter((m) => m.winner).sort((x, y) => y.posted - x.posted || y.i - x.i), champ = r.champion && who(r.champion);
    $('[data-join]').hidden = true;
    $('[data-told]').textContent = champ ? 'The tournament is over.' : done.length ? `${done.length} of ${all.length} matches are in.` : 'The draw is in. The first results are coming soon.';
    if (champ) { $('[data-champ]').hidden = false; $('[data-champ]').innerHTML = `${face(champ, 440)}<div><h2>${esc(champ.name)}</h2><p>The first Outlaw Territory Champion${champ.by ? `, made by <a href="/u/${encodeURIComponent(champ.by.handle)}/">${esc(champ.by.name)}</a>` : ''}.</p></div>`; }
    $('[data-results]').hidden = !done.length;
    $('.tn-results').innerHTML = done.map((m) => { const w = who(m.winner), l = who(m.winner === m.a ? m.b : m.a); return `<article>${face(w, 256)}<div><h3>${esc(w.name)} beat ${esc(l.name)}</h3><p class="tn-meta">${esc(m.round)}, ${m.minutes} minutes</p><p>${esc(m.story)}</p></div></article>`; }).join('');
    for (const c of root.querySelectorAll('[data-look-of]')) window.WRLook?.draw(c, JSON.parse(c.dataset.lookOf)).catch(() => {});
  }
  json('/api/tournament').then((r) => (r.ok ? show(r) : Promise.reject())).catch(() => { $('[data-told]').textContent = 'The bracket didn’t load. Try again in a minute.'; });
})();
