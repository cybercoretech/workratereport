/* Who holds the Outlaw Territory titles ([data-champ-of]), and how each one was won ([data-road]). Talks to /api/shows. */
(() => {
  const spots = [...document.querySelectorAll('[data-champ-of]')], road = document.querySelector('[data-road]'), { json, esc } = window.WRMember ?? {};
  if (!spots.length || !json) return;
  const NIGHT = ['Monday', 'Friday', 'Saturday'];
  const one = (x) => (x.slug ? `<a href="/outlaw/roster/${esc(x.slug)}/">${esc(x.name)}</a>` : x.by ? `<a href="/u/${encodeURIComponent(x.by.handle)}/">${esc(x.name)}</a>` : esc(x.name));
  const name = (x, mate) => one(x) + (mate ? ` and ${one(mate)}` : '');
  json('/api/shows?titles=1').then((r) => {
    if (!r.ok) return;
    for (const el of spots) { const c = r.champs.find((x) => x.title === el.dataset.champOf); if (c) el.innerHTML = `${'plain' in el.dataset ? esc(c.name) : name(c, c.partner)}${c.defenses ? `<small> ${c.defenses} ${c.defenses === 1 ? 'defense' : 'defenses'}</small>` : ''}`; }
    if (!road) return;
    const list = r.matches.filter((m) => m.title === road.dataset.road), first = list.find((m) => m.prize === 'title'), box = document.querySelector('[data-first-champ]');
    if (first && box) box.innerHTML = name(first.winner, first.partner);
    road.hidden = !list.length;
    road.querySelector('ol').innerHTML = list.map((m) => `<li><b>${NIGHT[m.show]}, week ${m.week}</b><span>${name(m.winner, m.partner)} ${m.loser ? `beat ${name(m.loser, m.loser2)}` : `won a battle royal against ${m.field - 1} others`}${m.prize === 'defense' ? ' and kept the title' : m.prize ? ' and won the title' : ''}</span></li>`).join('');
  }).catch(() => {}); // the page already says what it knows
})();
