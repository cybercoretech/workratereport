/* Get Blackballed ([data-bb]), each outlaw's own page ([data-wanted]) and the wall ([data-wall]).
 * Talks to /api/outlaw. The poster itself is drawn by outlaw-poster.js.
 */
(() => {
  const { json, esc } = window.WRMember, { draw, save, from } = window.WROutlaw ?? {};
  const send = (body) => json('/api/outlaw', { method: 'POST', body: JSON.stringify(body) }).catch(() => ({ error: 'No connection. Try again.' }));
  const say = (el, text, bad = false) => { el.textContent = text; el.classList.toggle('warn', bad); };
  /** A second press before anything is thrown away. */
  const sure = (b, word) => { if (b.dataset.sure) return true; b.dataset.sure = '1'; b.textContent = word; return false; };

  /* ---------- making one ---------- */
  const named = (f) => Object.fromEntries([...f.elements].filter((e) => e.name).map((e) => [e.name, f.elements[e.name]]));
  function maker(root) {
    const $ = (s) => root.querySelector(s), form = $('[data-form]'), ring = $('[data-ring]'), looks = $('[data-look-form]'), F = { ...named(form), ...named(ring) }, L = named(looks), skills = $('[data-starts]'), S = skills.dataset, starts = JSON.parse(S.starts), rows = [...skills.children], why = $('[data-why]'), canvas = $('[data-poster]'), bio = $('[data-bio]'), promo = $('[data-promo]'), said = $('[data-said]'), wrote = $('[data-wrote]'), KEEP = 'wr-outlaw';
    const box = $('[data-enter]'); let look = 'poster', signedIn = false, left = 3, mine = null;
    const points = () => Object.fromEntries(rows.map((r) => [r.dataset.skill, Number(r.querySelector('output').value)])), look_ = () => Object.fromEntries(Object.entries(L).map(([k, e]) => [k, e.value]));
    const answers = () => ({ name: F.name.value, home: F.home.value, say: F.say.value, style: F.style.value, side: F.side.value, height: Number(F.height.value), weight: Number(F.weight.value), territory: F.territory.value, finisher: F.finisher.value, move: F.move.value, entrance: F.entrance.value, skills: points(), look: look_(), why: why.value });
    let own = false; // whether they've moved a skill themselves
    function setSkills(to) {
      const spare = S.points - Object.values(to).reduce((a, n) => a + n, 0);
      for (const r of rows) { const n = to[r.dataset.skill], [less, more] = r.querySelectorAll('button'); r.querySelector('output').value = n; r.querySelector('meter').value = n; less.disabled = n <= S.low; more.disabled = n >= S.high || spare <= 0; }
      $('[data-points-left]').textContent = spare ? `${spare} ${spare === 1 ? 'point' : 'points'} left to spend.` : 'All your points are spent. Take one away to move it.';
    }
    /** The clay wrestler, the names of the colors, and no bare chests on her. */
    function show() {
      const bare = looks.querySelector('[name=gear][value=none]'), she = F.say.value === 'she'; bare.closest('label').hidden = she; if (she && bare.checked) L.gear.value = 'singlet';
      for (const s of looks.querySelectorAll('[data-named]')) s.textContent = `: ${looks.querySelector(`[name=${s.dataset.named}]:checked`).dataset.name}`;
      window.WRLook.draw($('[data-wrestler]'), look_()).catch(() => {});
    }
    const paint = () => { const a = answers(); draw(canvas, look, { name: a.name.trim() || 'Your name', home: a.home.trim() || 'Parts Unknown', style: ring.querySelector('[name=style]:checked').dataset.word, look: a.look, why: a.why.trim() || 'Won’t say.' }).catch(() => {}); };
    const fill = (o) => { for (const k of Object.keys(F)) if (o[k]) F[k].value = o[k]; for (const k of Object.keys(o.look ?? {})) if (L[k]) L[k].value = o.look[k]; if (o.skills) { own = true; setSkills(o.skills); } else if (starts[o.style]) setSkills(starts[o.style]); if (o.why) why.value = o.why; bio.value = o.bio ?? ''; promo.value = o.promo ?? ''; };
    // What they typed survives the trip to Google and back.
    const keep = () => { try { sessionStorage.setItem(KEEP, JSON.stringify({ ...answers(), bio: bio.value, promo: promo.value, enter: box.querySelector('input').checked })); } catch {} };
    const count = () => { $('[data-left]').textContent = left ? `The writer has ${left} more ${left === 1 ? 'draft' : 'drafts'} for you today.` : 'No more drafts today. You can still change every word yourself.'; for (const b of root.querySelectorAll('[data-write]')) b.disabled = signedIn && !left; };
    const link = () => { const at = $('[data-mine]'); at.hidden = !mine || mine.state === 'draft'; if (!at.hidden) at.innerHTML = `${{ up: `<b>${esc(mine.name)} is up.</b> Changes show once you hang the poster again.`, waiting: `<b>${esc(mine.name)} is waiting for the staff.</b> You’ll get a message when somebody has looked.`, down: `<b>The staff took ${esc(mine.name)} down.</b> ${esc(mine.note)}` }[mine.state]} <a href="/outlaw/wanted/${mine.id}/">See the page</a>`; $('[data-remove]').hidden = !mine; };
    const signIn = (el) => { keep(); el.classList.add('warn'); el.innerHTML = `<a href="/account/?return=${encodeURIComponent('/outlaw/blackballed/')}">Sign in with Google</a> first. What you typed will be here when you get back.`; };
    async function load() {
      const r = await json('/api/outlaw').catch(() => ({}));
      signedIn = Boolean(r.signedIn); left = r.left ?? 3; mine = r.mine ?? null; box.hidden = !r.five?.open; box.querySelector('input').checked = Boolean(r.five?.entered);
      let kept = null; try { kept = JSON.parse(sessionStorage.getItem(KEEP)); if (signedIn) sessionStorage.removeItem(KEEP); } catch {}
      if (kept || mine) fill(kept ?? mine); if (kept?.enter) box.querySelector('input').checked = true;
      count(); link(); show(); paint();
    }
    for (const f of [form, ring, looks]) f.addEventListener('submit', (e) => e.preventDefault());
    root.addEventListener('input', (e) => {
      if (e.target.name === 'style' && !own) setSkills(starts[F.style.value]);
      if (e.target.name === 'say' || e.target.closest('[data-look-form]')) show();
      if (e.target.closest('form, [data-why]')) paint();
    });
    root.addEventListener('click', async (e) => {
      const b = e.target.closest('button'), d = b?.dataset;
      if (!b) return;
      const row = b.closest('[data-skill]');
      if (row) { own = true; const p = points(); p[row.dataset.skill] += 'plus' in d ? 1 : -1; setSkills(p); if (b.disabled) row.querySelector('button:enabled')?.focus(); }
      else if (d.drawer) { root.querySelectorAll('[data-drawer]').forEach((x) => x.setAttribute('aria-pressed', x === b)); root.querySelectorAll('[data-in]').forEach((x) => { x.hidden = x.dataset.in !== d.drawer; }); }
      else if ('random' in d) { for (const [k, e] of Object.entries(L)) { const all = [...e].filter((x) => !(k === 'gear' && x.value === 'none')), rare = (k === 'mask' || k === 'paint') && Math.random() < .7; e.value = rare ? 'none' : all[Math.floor(Math.random() * all.length)].value; } show(); paint(); }
      else if (d.idea) { why.value = d.idea; paint(); }
      else if (d.look) { look = d.look; root.querySelectorAll('[data-look]').forEach((x) => x.setAttribute('aria-pressed', x === b)); paint(); }
      else if ('save' in d) save(canvas, `${F.name.value || 'outlaw'}-${look}`);
      else if ('write' in d) {
        if (!signedIn) { signIn(wrote); return; }
        if (bio.value.trim() && !sure(b, 'Replace what’s there?')) return;
        delete d.sure; b.disabled = true; b.textContent = 'Writing…'; say(wrote, 'The writer is at the typewriter. This takes a few seconds.');
        const r = await send({ action: 'draft', ...answers() });
        b.textContent = 'Write my story'; left = r.left ?? left; count(); if (left) b.disabled = false;
        if (!r.ok) { say(wrote, r.error || 'That didn’t work. Try again.', true); return; }
        bio.value = r.bio; promo.value = r.promo; say(wrote, 'Done. Read it, and change anything you like.'); say(said, ''); if (!mine) { mine = { state: 'draft' }; link(); }
        document.getElementById('story').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      } else if ('hang' in d) {
        if (!signedIn) { signIn(said); return; }
        b.disabled = true; say(said, 'The Ref is reading it…');
        const r = await send({ action: 'hang', ...answers(), bio: bio.value, promo: promo.value, enter: box.querySelector('input').checked });
        b.disabled = false;
        if (!r.ok) { say(said, r.error || 'That didn’t work. Try again.', true); return; }
        if (r.state === 'up') { location.href = `/outlaw/wanted/${r.id}/`; return; }
        mine = { ...answers(), id: r.id, state: r.state }; link(); say(said, 'Got it. A person on the staff will look at it before it goes up, and you’ll get a message.');
      } else if ('remove' in d) {
        if (!sure(b, 'Really delete it for good?')) return;
        const r = await send({ action: 'remove' }); if (!r.ok) { say(said, r.error || 'That didn’t work. Try again.', true); return; }
        mine = null; delete d.sure; b.textContent = 'Delete my outlaw'; bio.value = promo.value = ''; link(); say(said, 'Deleted.');
      }
    });
    setSkills(starts[F.style.value]); show(); paint(); load();
  }

  /* ---------- one outlaw's page ---------- */
  async function poster(root) {
    const id = location.pathname.match(/^\/outlaw\/wanted\/(\d+)\/?$/)?.[1], r = id ? await json(`/api/outlaw?id=${id}`).catch(() => ({})) : {}, o = r.outlaw, h1 = root.querySelector('h1'), box = root.querySelector('[data-body]');
    if (!o) { h1.textContent = 'No poster here'; box.innerHTML = '<p>Somebody tore it down, or it was never up. <a href="/outlaw/blackballed/">Make your own</a> or <a href="/outlaw/roster/">see the roster</a>.</p>'; return; }
    h1.textContent = o.name;
    const text = (t) => esc(t).split(/\n+/).map((p) => `<p>${p}</p>`).join('');
    root.querySelector('[data-line]').textContent = `${o.style}. ${o.side}. From ${from(o.home)}.${o.height ? ` ${Math.floor(o.height / 12)}′${o.height % 12}″, ${o.weight} pounds.` : ''}`;
    box.innerHTML = `${o.state && o.state !== 'up' ? `<p class="o-soon"><b>${o.state === 'waiting' ? 'Waiting for the staff.' : 'Taken down.'}</b> Only ${o.mine ? 'you and the staff' : 'the staff and its maker'} can see this page. ${esc(o.note)}</p>` : ''}
      <div class="bb-pair"><figure><canvas data-draw="poster" width="1080" height="1350" role="img"></canvas><button class="btn" type="button" data-save="poster">Save the poster</button></figure><figure><canvas data-draw="letter" width="1080" height="1350" role="img"></canvas><button class="btn ghost" type="button" data-save="letter">Save the letter</button></figure></div>
      <div class="bb-words"><section aria-labelledby="bio"><h2 id="bio">The story so far</h2>${text(o.bio)}</section><section aria-labelledby="promo"><h2 id="promo">First promo</h2><blockquote>${text(o.promo)}</blockquote></section></div>
      ${o.skills ? `<div class="lk-card"><div class="lk-clay"><canvas data-clay width="560" height="560" role="img" aria-label="${esc(o.name)} as a clay figure"></canvas></div><div><h2>In the ring</h2><dl><div><dt>Finisher</dt><dd>${esc(o.finisher)} <small>${esc(o.move)}</small></dd></div>${o.entrance ? `<div><dt>Entrance</dt><dd>${esc(o.entrance)}</dd></div>` : ''}<div><dt>Home territory</dt><dd>${esc(o.territory)}</dd></div></dl>
        <ul class="lk-skills lk-read">${Object.entries({ power: 'Power', speed: 'Speed', tech: 'Technique', tough: 'Toughness', talk: 'Talking' }).map(([k, n]) => `<li><span><b>${n}</b></span><output>${o.skills[k]}</output><meter min="0" max="10" value="${o.skills[k]}" aria-hidden="true"></meter></li>`).join('')}</ul></div></div>` : ''}
      <p class="bb-by">Made by <a href="/u/${encodeURIComponent(o.by.handle)}/">${esc(o.by.name)}</a>, a member here. ${o.mine ? '<a href="/outlaw/blackballed/">Change it</a>' : `Something wrong with it? Report it from <a href="/u/${encodeURIComponent(o.by.handle)}/">their page</a>.`}</p>
      <p class="p-btns"><button class="btn ghost" type="button" data-copy>Copy the link</button><a class="btn ghost" href="/outlaw/wall/">See the wall</a><a class="btn ghost" href="/outlaw/blackballed/">${o.mine ? 'Back to the form' : 'Get blackballed yourself'}</a></p>
      ${o.manage ? `<div class="bb-staff"><p><b>Staff</b></p>${o.state === 'up' ? '' : '<button class="btn" type="button" data-rule="up">Put it up</button>'}${o.state === 'down' ? '' : '<label class="bb-f">Why it’s coming down (they’ll see this)<input class="t-area" data-note maxlength="200"></label><button class="btn ghost" type="button" data-rule="down">Take it down</button>'}</div>` : ''}<p class="bb-note" role="status" data-told></p>`;
    const canvases = [...box.querySelectorAll('[data-draw]')], clay = box.querySelector('[data-clay]'), told = box.querySelector('[data-told]');
    if (clay) window.WRLook.draw(clay, o.look).catch(() => {});
    for (const x of canvases) await draw(x, x.dataset.draw, o).catch(() => {});
    box.addEventListener('click', async (e) => {
      const b = e.target.closest('button'), d = b?.dataset;
      if (!b) return;
      if (d.save) save(canvases.find((x) => x.dataset.draw === d.save), `${o.name}-${d.save}`);
      else if ('copy' in d) { try { await navigator.clipboard.writeText(location.origin + location.pathname); b.textContent = 'Copied'; } catch { say(told, location.origin + location.pathname); } }
      else if (d.rule) { b.disabled = true; const x = await send({ action: d.rule, id: o.id, note: box.querySelector('[data-note]')?.value ?? '' }); if (x.ok) location.reload(); else { b.disabled = false; say(told, x.error || 'Try again', true); } }
    });
  }
  /* ---------- the wall ---------- */
  function wall(root) {
    const ul = root.querySelector('ul'), told = root.querySelector('[data-told]'), more = root.querySelector('[data-more]'); let next = '';
    const card = (o) => `<li><a href="/outlaw/wanted/${o.id}/"><span class="o-wanted">Wanted</span>${o.look ? `<canvas class="bb-old" data-look-of="${esc(JSON.stringify(o.look))}" width="400" height="400" aria-hidden="true"></canvas>` : `<img class="bb-old" src="/avatars/${esc(o.face)}.webp" alt="" width="640" height="640" loading="lazy" decoding="async">`}<h3>${esc(o.name)}</h3></a><p class="o-role">${esc(o.style)}</p>${o.five ? '<p><b>One of the Opening Five</b></p>' : ''}<p><b>Blackballed:</b> ${esc(o.why)}</p><p class="bb-made">Made by <a href="/u/${encodeURIComponent(o.by.handle)}/">${esc(o.by.name)}</a></p></li>`;
    // Each one is drawn when it's about to be seen.
    const near = new IntersectionObserver((seen) => { for (const { isIntersecting, target } of seen) if (isIntersecting) { near.unobserve(target); window.WRLook.draw(target, JSON.parse(target.dataset.lookOf)).catch(() => {}); } }, { rootMargin: '300px' });
    async function load() {
      more.disabled = true; const r = await json(`/api/outlaw?wall=1${next ? `&before=${next}` : ''}`).catch(() => ({})); more.disabled = false;
      if (!r.ok) { say(told, 'The wall didn’t load. Try again.', true); more.hidden = false; more.textContent = 'Try again'; return; }
      const from = ul.children.length; ul.insertAdjacentHTML('beforeend', r.wall.map(card).join('')); for (const x of ul.querySelectorAll('canvas:not([data-seen])')) { x.dataset.seen = ''; near.observe(x); } if (from) ul.children[from]?.querySelector('a').focus();
      next = r.next; more.hidden = !next; more.textContent = 'Show more'; say(told, r.total ? `${r.total} ${r.total === 1 ? 'outlaw' : 'outlaws'} so far, newest first.` : 'Nobody’s up yet. Yours could be the first.');
    }
    more.addEventListener('click', load); load();
  }
  const board = document.querySelector('[data-wall]');
  if (board) wall(board);
  const bb = document.querySelector('[data-bb]'), one = document.querySelector('[data-wanted]');
  if (bb) maker(bb);
  if (one) poster(one);
})();
