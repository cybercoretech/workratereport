/* Member pages (/u/<handle>/, [data-profile]): the banner, the tale of the tape and what they've put up.
 * Reads /api/members/<handle>, and /data/profile.json for match and wrestler names. */
(() => {
  const { json, avatar, esc, ready } = window.WRMember;
  const el = document.querySelector('[data-profile]');
  if (!el) return;
  const days = (n) => `${n.toLocaleString()} ${n === 1 ? 'day' : 'days'}`;
  const date = (t, o) => new Date(t * 1000).toLocaleDateString(undefined, o);
  const month = (t) => date(t, { year: 'numeric', month: 'long' });
  const block = (title, body, cls = '') => (body ? `<section class="p-block ${cls}"><h2>${title}</h2><div>${body}</div></section>` : '');
  const stars = (r) => `<span class="u-stars"><span class="stars is-in" style="--r:${r / 5}"><span class="stars-row"><i></i></span></span> <b>${Number(r).toFixed(2)}</b></span>`;
  const link = (p) => `/forum/t/${p.thread}/${p.at > 1 ? `?page=${p.at}` : ''}#p${p.id}`;

  ready.then(async (me) => {
    const handle = decodeURIComponent(location.pathname.replace(/^\/u\/?/, '').replace(/\/$/, ''));
    if (!handle) { el.innerHTML = '<p class="placeholder">No member chosen. Try <a href="/account/">your account</a>.</p>'; return; }
    const [r, shelf] = await Promise.all([
      json(`/api/members/${encodeURIComponent(handle)}`),
      fetch('/data/profile.json').then((x) => x.json()).catch(() => ({ matches: {}, faces: {} })),
    ]);
    if (!r.ok) { el.innerHTML = `<p class="placeholder">${esc(r.error || 'No member with that handle.')}</p>`; return; }
    const m = r.member, name = esc(m.display_name), page = r.page ?? { banner: { art: '/eras/today.webp' } }, face = (id) => `/wrestlers/${esc(id)}.jpg`;
    document.title = `${m.display_name} · The Workrate Report`;
    // An older saved id whose page has since gone is left out.
    const known = (id) => Object.hasOwn(shelf.matches, id) && shelf.matches[id];
    const match = (id) => { const k = known(id); return k ? `<a href="/matches/${esc(id)}/">${esc(k.title)}</a><small>${esc(k.event)}</small>` : esc(id); };

    const job = { admin: 'Admin', supermod: 'SuperMod', moderator: 'Moderator' }[m.role], rank = r.rank?.name;
    const who = m.player ? `<p>WRW character, played by ${esc(m.player)}</p>` : '';
    const does = [rank, job !== rank && !m.player && job].filter(Boolean).join(' and ');
    const tools = `${r.self ? '<a class="btn ghost" href="/account/#page">Edit your page</a>' : me ? '<button type="button" class="linkish" data-report-member>Report this member</button>' : ''}${!r.self && me?.unlocked ? ' <button type="button" class="linkish" data-member-tools>Member tools</button>' : ''}`;
    const head = `<header class="u-top"><img class="u-art" src="${esc(page.banner.art)}" alt="" width="1400" height="500">
      <div><img class="u-face${page.frame ? ' is-gold' : ''}" src="${avatar(m.avatar)}" alt="" width="210" height="210"><div><h1>${name}</h1><p>@${esc(m.handle)}</p>${does ? `<p class="u-rank">${esc(does)}</p>` : ''}${who}</div></div></header>
      ${tools ? `<div class="u-tools">${tools}</div>` : ''}`;
    if (m.hidden) { el.innerHTML = `${head}<p class="placeholder">This page is private.</p>`; return; }

    const p = page.pinned;
    const pinned = p && block('Pinned post', `<p class="u-pin"><a href="${link(p)}">${esc(p.title)}</a><small>${esc(p.room)}, ${date(p.created, { year: 'numeric', month: 'short', day: 'numeric' })}</small></p><p>${esc(p.text)}</p>`, 'u-pinned');
    const about = block('About', m.bio && `<p class="u-bio">${esc(m.bio).replace(/\n/g, '<br>')}</p>`);
    const top = page.top.filter((x) => known(x.id));
    const five = block('Top five matches', top.length ? `<ol class="u-five">${top.map((x, i) => `<li><b class="u-n">${i + 1}</b><span class="u-duo">${known(x.id).pics.map((s) => `<img src="${esc(s)}" alt="" loading="lazy">`).join('')}</span><span class="u-what">${match(x.id)}${x.rating === null ? '' : stars(x.rating)}</span></li>`).join('')}</ol>`
      : r.self && '<p class="u-ask"><a href="/account/#page">Pick your top five</a>. Only you see this until you do.</p>', 'u-flush');
    const faces = page.faces.filter((id) => Object.hasOwn(shelf.faces, id));
    const rush = block('My Mount Rushmore', faces.length ? `<ul class="u-rush">${faces.map((id) => `<li><a href="/wrestlers/${esc(id)}/"><img src="${face(id)}" alt="" loading="lazy"><span>${esc(shelf.faces[id])}</span></a></li>`).join('')}</ul>`
      : r.self && r.can?.faces && '<p class="u-ask"><a href="/account/#page">Pick your four faces</a>. Only you see this until you do.</p>', 'u-flush');
    const recent = block('Recent posts', r.recent.length && `<ul class="u-rows">${r.recent.map((x) => `<li><p><a href="${link(x)}">${esc(x.title)}</a><small>${esc(x.room)}</small></p><small>${date(x.created, { month: 'short', day: 'numeric' })}</small></li>`).join('')}</ul>`);
    const facts = [['Watching since', m.watching_since], ['Favorite era', m.favorite_era], ['Favorite promotion', m.favorite_promotion], ['Favorite wrestler', m.favorite_wrestler], ['Forum posts', r.rank.posts.toLocaleString()], ['Matches rated', r.rated.toLocaleString()], ['Member since', month(m.joined)]].filter(([, v]) => v);

    const v = r.viewer, corner = (x) => `<th scope="col"><img src="${avatar(x.avatar)}" alt="" width="92" height="92"><b>${esc(x.name)}</b></th>`, says = (x) => (x ? esc(x) : '<i>Not saying</i>'), n = (x) => x.toLocaleString();
    const tape = v && block('Tale of the tape', `<table class="u-tape"><thead><tr>${corner({ name: m.display_name, avatar: m.avatar })}<td>vs.</td>${corner({ ...v, name: 'You' })}</tr></thead><tbody>${[['Watching since', 'watching_since'], ['Favorite era', 'favorite_era'], ['Favorite promotion', 'favorite_promotion'], ['Favorite wrestler', 'favorite_wrestler']]
      .map(([k, f]) => [k, m[f], v[f]]).concat([['Forum posts', n(r.rank.posts), n(v.posts)], ['Matches rated', n(r.rated), n(v.rated)]]).map(([k, a, b]) => `<tr><td>${says(a)}</td><th scope="row">${k}</th><td>${says(b)}</td></tr>`).join('')}</tbody></table><p class="u-since">Member since ${month(m.joined)}</p>`, 'u-flush');
    const glance = !v && block('At a glance', `<dl class="u-facts">${facts.map(([k, x]) => `<div><dt>${k}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl>`);
    const won = r.reigns.slice().reverse();
    const belts = block('Forum titles', won.length && `<ul class="u-belts">${won.map((x) => `<li><a href="/forum/titles/${esc(x.belt)}/"><img src="/board/belts/${esc(x.belt)}-small.webp" alt="${esc(x.belt.replace(/-/g, ' '))} belt" width="380" height="178" loading="lazy"></a><p>${x.lost ? '' : '<b>Champion now</b>'}<span>Won ${new Date(x.won * 1000).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })}</span><span>${days(x.days)}</span></p></li>`).join('')}</ul>`);
    const s = r.seat;
    const stub = s ? `<div class="mb-stub u-stub${s.plan === 'ringside' ? ' ring' : ''}"><img class="mb-s-art" src="${s.plan === 'ringside' ? '/avatars/chair.webp' : '/sections/champions.webp'}" alt=""><div class="mb-s-main"><img class="mb-s-logo" src="/brand/wrw-logo.webp?v=purple" alt="WRW" width="92" height="43"><p class="mb-s-lvl">${esc(s.name)}</p><p class="mb-s-name">${name}</p>${s.founder ? '<p class="mb-s-found">Founding member</p>' : ''}</div><dl class="mb-s-side"><div><dt>Since</dt><dd>${s.since ? month(s.since) : ''}</dd></div>${s.seat ? `<div><dt>Seat</dt><dd>No. ${s.seat}</dd></div>` : ''}</dl></div>` : '';
    const row = (x) => `<li><p>${match(x.match_id)}</p>${stars(x.rating)}</li>`, all = r.ratings.filter((x) => known(x.match_id));
    const rated = block('Latest ratings', all.length && `<ul class="u-rows">${all.slice(0, 5).map(row).join('')}</ul>${all.length > 5 ? `<details><summary>${all.length - 5} more</summary><ul class="u-rows">${all.slice(5).map(row).join('')}</ul></details>` : ''}`);
    const left = [pinned, about, five, recent].filter(Boolean).join(''), right = [tape, glance, belts, rush, stub, rated].filter(Boolean).join('');
    el.innerHTML = `${head}<div class="u-cols${left ? '' : ' is-one'}">${left ? `<div>${left}</div>` : ''}<div>${right}</div></div>`;
  });
})();
