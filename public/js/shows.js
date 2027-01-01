/* Outlaw Territory's weekly shows ([data-shows]). Talks to /api/shows: the results, and the member's own game plan. */
(() => {
  const root = document.querySelector('[data-shows]'), { json, esc } = window.WRMember ?? {};
  if (!root || !json) return;
  const $ = (s) => root.querySelector(s), NAMES = JSON.parse(root.dataset.names), form = $('[data-form]'), which = $('[data-which]');
  const title = (s) => `${NAMES[s.show]}, week ${s.week}`, when = (t) => new Date(t * 1000).toLocaleString([], { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const face = (x) => (x.look ? `<canvas width="320" height="320" data-look-of="${esc(JSON.stringify(x.look))}" aria-hidden="true"></canvas>` : x.slug ? `<img src="/outlaw/roster/${esc(x.slug)}.webp" alt="" width="640" height="640" loading="lazy">` : '<span class="sh-blank"></span>');
  const name = (x) => (x.slug ? `<a href="/outlaw/roster/${esc(x.slug)}/">${esc(x.name)}</a>` : x.by ? `<a href="/u/${encodeURIComponent(x.by.handle)}/">${esc(x.name)}</a>` : esc(x.name));
  const PRIZE = { title: 'New champion', defense: 'Still the champion', team: 'New champions' };
  /** won is null when nobody won, like a face-off. */
  const side = (x, won, prize, right) => `<div class="sh-side${won === null ? '' : won ? ' is-in' : ' is-out'}${right ? ' is-right' : ''}">${face(x)}<p><b>${name(x)}</b><span class="sh-won">${won === null ? '' : won ? PRIZE[prize] ?? 'Winner' : '<span class="visually-hidden">Lost</span>'}</span>${x.approach ? `<small>${esc(x.approach)}<br>${esc(x.attitude)}</small>` : ''}</p></div>`;
  /** A battle royal: the winner, then everybody else from the last one out to the first. */
  const field = (b) => `<div class="sh-one">${side(b.sides[0], true, b.prize)}</div><ol class="sh-field" aria-label="Everybody else, from the last one out to the first">${b.sides.slice(1).map((x, i) => `<li>${face(x)}${name(x)}<small>${i ? i === b.sides.length - 2 ? 'First one out' : '' : 'Last one out'}</small></li>`).join('')}</ol>`;
  /** Two sides, with one wrestler each or a team. */
  const sides = (b) => { const tag = b.kind === 'tag', half = (at, right) => { const won = b.winner === null ? null : tag ? b.winner >> 1 === at >> 1 : b.winner === at; return tag ? `<div class="sh-team">${side(b.sides[at], won, b.prize && 'team', right)}${side(b.sides[at + 1], won, b.prize && 'team', right)}</div>` : side(b.sides[at], won, b.prize, right); }; return `<div class="sh-sides">${half(0)}<span class="sh-vs" aria-hidden="true">vs.</span>${half(tag ? 2 : 1, true)}</div>`; };
  const bout = (b) => `<li><h3>${esc(b.type)}</h3><p class="sh-meta">${b.cup ? `${esc(b.cup)} of the title tournament, ` : b.title ? `${esc(b.title)}, ` : ''}${b.minutes} minutes${b.rivals ? '. Somebody asked for this one' : ''}</p>${b.kind === 'royal' ? field(b) : sides(b)}<p class="sh-story">${esc(b.story)}</p></li>`;
  function results(r) {
    const s = r.show, next = r.next ? `${s ? 'Next up: ' : ''}${title(r.next)}${!r.next.at ? '' : r.next.at * 1000 < Date.now() ? '. The story is being written' : `, ${when(r.next.at)}`}.` : 'The season is over.';
    $('[data-told]').textContent = next;
    $('[data-pick]').hidden = r.shows.length < 2; $('[data-card]').hidden = !s;
    if (!s) return;
    $('[data-title]').textContent = title(s);
    which.innerHTML = [...r.shows].reverse().map((x) => `<option value="week=${x.week}&amp;show=${x.show}"${x.week === s.week && x.show === s.show ? ' selected' : ''}>${esc(title(x))}</option>`).join('');
    $('[data-card]').innerHTML = s.bouts.map(bout).join('');
    for (const c of root.querySelectorAll('[data-look-of]')) window.WRLook?.draw(c, JSON.parse(c.dataset.lookOf)).catch(() => {});
  }
  function plan(r) {
    const m = r.mine, todo = !r.signedIn ? ['/account/?return=%2Foutlaw%2Fshows%2F', 'Sign in with Google'] : m && !m.poster ? ['/outlaw/blackballed/', 'Create your wrestler'] : null, open = Boolean(m?.poster && m.week);
    $('[data-todo]').hidden = !todo; if (todo) $('[data-todo]').innerHTML = `<a class="btn" href="${todo[0]}">${todo[1]}</a>`;
    form.hidden = !open;
    $('[data-plan-told]').textContent = !r.signedIn ? 'Sign in to set a plan for your wrestler. It’s free.' : !m?.poster ? 'You need a wrestler with a poster up first.' : !m.week ? 'The season is over, so there’s nothing left to plan.' : `${m.plan ? 'You have a plan' : 'Set a plan'} for ${m.name} in week ${m.week}.${m.locks ? ` You can change it until ${when(m.locks)}.` : ''} Nobody sees it before the show.`;
    if (!open) return;
    const foes = $('[data-foes]'); foes.hidden = !m.foes.length; foes.innerHTML = m.foes.map((f) => `<option value="@${esc(f.handle)}">${esc(f.name)}</option>`).join('');
    const pick = form.elements.partner; $('[data-partner]').hidden = !m.teams || !m.foes.length; pick.innerHTML = `<option value="">Nobody</option>${foes.innerHTML}`; pick.value = m.partner; if (pick.selectedIndex < 0) pick.value = '';
    $('[data-picked]').textContent = m.pickedBy.length ? `${m.pickedBy.map((f) => f.name).join(' and ')} picked you.` : '';
    if (m.plan) { for (const k of ['approach', 'attitude']) form.elements[k].value = m.plan[k]; form.elements.rival.value = m.plan.rival; if (form.elements.rival.selectedIndex < 0) form.elements.rival.value = ''; }
  }
  const FAIL = { error: 'No connection. Try again.' };
  which.addEventListener('change', async () => { const r = await json(`/api/shows?${which.value}`).catch(() => FAIL); if (r.ok) { results(r); $('[data-title]').focus(); } else $('[data-told]').textContent = r.error || 'That show didn’t load. Try again in a minute.'; });
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); const b = form.querySelector('[type=submit]'), said = $('[data-saved]'), { approach, attitude, rival, partner } = Object.fromEntries(new FormData(form));
    if (!approach || !attitude) { said.textContent = 'Pick one of each first.'; return; }
    b.disabled = true; said.textContent = 'Saving…';
    const r = await json('/api/shows', { method: 'POST', body: JSON.stringify({ action: 'plan', approach, attitude, rival, partner }) }).catch(() => FAIL);
    if (r.ok) plan(r); said.textContent = r.ok ? 'Saved.' : r.error || 'That didn’t save. Try again.'; b.disabled = false;
  });
  json('/api/shows').then((r) => (r.ok ? (results(r), plan(r)) : Promise.reject())).catch(() => { $('[data-told]').textContent = 'The shows didn’t load. Try again in a minute.'; });
})();
