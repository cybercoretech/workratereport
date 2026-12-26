/* The dream match bracket on /dream/. Talks to /api/dream, which counts the votes and makes the draws. */
(() => {
  const box = document.querySelector('[data-dream]');
  if (!box) return;
  const M = window.WRMember, { json, esc } = M, ROUND = ['Round one', 'Quarterfinals', 'Semifinals', 'The final'];
  const LEDE = ['Eight of today’s best on one side, eight legends on the other. You vote for who wins each match, and the two sides only meet in the final.', 'Eight left. Who wins?', 'One more win and they’re in the final.', 'The best of today against the best of all those years. One match for the whole thing.'];
  const credits = document.querySelector('[data-credits]'), lede = document.querySelector('[data-lede]');
  let people = {}, r;
  const who = (id) => people[id] ?? { name: id, src: '/avatars/belt.webp' };
  const day = (t, o) => new Date(t * 1000).toLocaleString(undefined, o);
  const send = (body) => json('/api/dream', { method: 'POST', body: JSON.stringify(body) }).catch(() => ({ error: 'No connection. Try again.' }));
  const load = () => json('/api/dream').catch(() => ({}));
  const live = () => r.bracket?.state === 'open' && !r.bracket.waiting;

  function card(m, big) {
    const known = m.votes_a !== undefined, all = (m.votes_a ?? 0) + (m.votes_b ?? 0), a = all ? Math.round((m.votes_a / all) * 100) : 50, vote = live() && r.canVote;
    const on = m.winner ?? m.mine;
    const side = (id, pct) => {
      const inner = `<img src="${esc(who(id).src)}" alt="" width="360" height="480"><span class="dm-name">${esc(who(id).name)}</span>${known ? `<span class="dm-pct">${pct}%</span>` : ''}`, cls = `dm-side${on ? (on === id ? ' is-on' : ' is-off') : ''}`;
      return vote ? `<button type="button" class="${cls}" data-vote="${m.id}" data-pick="${esc(id)}" aria-pressed="${m.mine === id}">${inner}</button>` : `<div class="${cls}">${inner}</div>`;
    };
    const tie = r.bracket.waiting && !m.winner;
    const line = m.winner ? `${esc(who(m.winner).name)} wins${m.called ? `. It was a tie, and Darkstar made the call${m.why ? `: ${esc(m.why)}` : ''}` : ''}.` : tie ? 'It’s a tie. Darkstar makes the call.' : m.mine ? `Your vote: ${esc(who(m.mine).name)}. ${all} ${all === 1 ? 'vote' : 'votes'} so far.` : vote ? 'Pick who wins.' : r.signedIn ? '' : `<a href="/api/auth/google?return=/dream/">Sign in to vote</a>`;
    return `<article class="duel${big ? ' is-big' : ''}" data-match="${m.id}" aria-label="${esc(who(m.a).name)} against ${esc(who(m.b).name)}">
      <div class="dm-faces">${side(m.a, a)}<span class="dm-vs" aria-hidden="true">vs</span>${side(m.b, 100 - a)}</div>${known ? `<div class="dm-bar" aria-hidden="true"><i style="width:${a}%"></i></div>` : ''}
      <div class="dm-foot"><p>${line}</p>${m.thread ? `<a href="/forum/t/${m.thread}/">Read the arguments</a>` : r.signedIn ? '<button type="button" class="linkish" data-talk aria-expanded="false">Make your case</button>' : ''}</div>
      ${tie && r.owner ? `<form class="dm-call" data-call="${m.id}"><label class="field">Why? (everybody can read it)<input name="why" maxlength="200"></label>${[m.a, m.b].map((id) => `<button class="btn" type="submit" value="${esc(id)}">${esc(who(id).name)} wins</button>`).join('')}<p class="dm-msg warn" role="alert"></p></form>` : ''}<p class="dm-msg warn" role="alert" data-msg></p></article>`;
  }

  function tree(b) {
    const slot = (id, out, bare) => (id ? `<span class="dm-slot${out ? ' is-out' : ''}"><img src="${esc(who(id).src)}" alt="${bare ? esc(who(id).name) + (out ? ', out' : '') : ''}">${bare ? '' : `<b>${esc(who(id).name)}</b>`}</span>` : '<span class="dm-slot is-empty"></span>');
    const half = (s) => `<div class="dm-half${s ? ' is-right' : ''}">${[0, 1, 2].map((k) => {
      const of = 8 >> k, list = (b.rounds[k] ?? []).slice((s * of) / 2, ((s + 1) * of) / 2);
      const cells = list.length ? list.flatMap((m) => [m.a, m.b].map((id) => slot(id, m.winner && m.winner !== id, k > 0))) : Array.from({ length: of }, () => slot());
      return `<div class="dm-r dm-r${k}">${cells.join('')}</div>`;
    }).join('')}</div>`;
    const f = b.rounds[3]?.[0];
    return `<section aria-labelledby="road"><h2 id="road">The road to the final</h2><div class="dm-tree">${half(0)}<div class="dm-mid"><img src="/board/belts/wrw.webp" alt=""><b>Final</b><div>${f ? [f.a, f.b].map((id) => slot(id, f.winner && f.winner !== id, true)).join('') : slot() + slot()}</div></div>${half(1)}</div><p>Every round is a new random draw, so a winner can land anywhere on their side. Nobody knows who’s next until Sunday night.</p></section>`;
  }

  function desk() {
    if (r.locked) return '<p class="dm-btns"><button class="btn ghost" type="button" data-unlock>Unlock your staff tools to run the bracket</button></p>';
    if (!r.draft?.ready) return '';
    const taken = [...r.draft.modern, ...r.draft.classic], every = Object.values(people);
    const pick = (side, name) => `<div><h3 class="is-${side}">${name}</h3><ol>${r.draft[side].map((id, i) => `<li><select aria-label="${name}, spot ${i + 1}" data-swap="${esc(id)}">${every.filter((w) => w.id === id || (w.sides.includes(side) && !taken.includes(w.id))).map((w) => `<option value="${esc(w.id)}"${w.id === id ? ' selected' : ''}>${esc(w.name)}</option>`).join('')}</select></li>`).join('')}</ol></div>`;
    return `<section class="p-block dm-desk" aria-labelledby="next16"><h2 id="next16">The next 16</h2><div><p>Only you can see this. Swap any name, then open the voting. The first round is drawn at random when you open it.</p>
      <div class="dm-cols">${pick('modern', 'Modern')}${pick('classic', 'Classic')}</div><p class="dm-btns"><button class="btn" type="button" data-do="open">Open the voting</button><button class="btn ghost" type="button" data-do="shuffle">Draw a new 16</button></p><p class="dm-msg warn" role="alert" data-msg></p></div></section>`;
  }

  function draw() {
    const b = r.bracket, now = b?.rounds.at(-1);
    let html = desk();
    if (!b) html += '<p class="dm-state">The first bracket opens soon. Check back for the draw.</p>';
    else if (b.state === 'done') {
      const f = now[0], beat = f.winner === f.a ? f.b : f.a, top = Math.max(f.votes_a, f.votes_b), all = f.votes_a + f.votes_b;
      lede.textContent = 'The fans have spoken.';
      html += `<div class="dm-champ"><img src="${esc(who(f.winner).src)}" alt=""><div><p>Winner of the WRW dream match bracket</p><h2>${esc(who(f.winner).name)}</h2><p>Beat ${esc(who(beat).name)} in the final${f.called ? ' on Darkstar’s call' : ` with ${Math.round((top / all) * 100)}% of the vote`}. The next bracket opens soon.</p></div><img src="/brand/belt-large.webp" alt="The WRW belt"></div>`;
    } else {
      const done = now.filter((m) => m.mine).length;
      lede.textContent = LEDE[b.round];
      html += `<div class="dm-state"><h2>${ROUND[b.round]}</h2>${r.canVote && !b.waiting ? `<span>${done === now.length ? 'All your votes are in' : `You’ve voted in ${done} of ${now.length}`}</span>` : ''}<span>${b.waiting ? 'Voting is closed' : `Closes ${esc(day(b.closes, { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}`}</span></div>`;
      const half = now.length / 2;
      html += now.length === 1 ? card(now[0], true) : `<div class="dm-cols"><section><h3>Modern</h3>${now.slice(0, half).map((m) => card(m)).join('')}</section><section><h3 class="is-classic">Classic</h3>${now.slice(half).map((m) => card(m)).join('')}</section></div>`;
    }
    if (b) html += tree(b);
    if (r.past?.length) html += `<section class="p-block" aria-labelledby="past"><h2 id="past">Past winners</h2><div><ul class="dm-past">${r.past.map((p) => `<li><b>${esc(who(p.winner).name)}</b> beat ${esc(who(p.beat).name)}, ${esc(day(p.finished, { month: 'long', year: 'numeric' }))}</li>`).join('')}</ul></div></section>`;
    box.innerHTML = html;
    const shown = b ? [...new Set(b.rounds[0].flatMap((m) => [m.a, m.b]))].map(who).filter((w) => w.credit) : [];
    credits.hidden = !shown.length;
    credits.querySelector('p').innerHTML = `${shown.map((w) => `<a href="${esc(w.source)}" rel="noopener" target="_blank">${esc(w.name)}</a>: ${esc(w.credit)}, ${esc(w.license)}`).join('. ')}. Cropped to fit.`;
  }
  const wrong = (el, text) => { const m = el.closest('form')?.querySelector('.dm-msg') ?? el.closest('article, .dm-desk')?.querySelector('[data-msg]'); if (m) m.textContent = text || 'That didn’t work. Try again.'; };
  async function act(el, body) {
    el.disabled = true;
    const x = await send(body);
    if (!x.ok) { el.disabled = false; if (x.locked) window.WRStaff?.login(); return wrong(el, x.error); }
    r = x.bracket ? { ...r, bracket: x.bracket } : x.draft ? { ...r, draft: x.draft } : await load();
    draw();
    return true;
  }

  box.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.vote) {
      const { vote, pick } = b.dataset;
      if (await act(b, { action: 'vote', match: Number(vote), pick })) [...box.querySelectorAll('[data-vote]')].find((x) => x.dataset.vote === vote && x.dataset.pick === pick)?.focus({ preventScroll: true });
    } else if (b.dataset.do) act(b, { action: b.dataset.do });
    else if ('unlock' in b.dataset) window.WRStaff?.login();
    else if ('talk' in b.dataset) {
      const duel = b.closest('article'), open = duel.querySelector('.dm-talk');
      b.setAttribute('aria-expanded', String(!open));
      if (open) return open.remove();
      b.closest('.dm-foot').insertAdjacentHTML('afterend', '<form class="dm-talk"><label class="field">Why does your pick win?<textarea name="body" rows="4" maxlength="5000" required></textarea></label><div><button class="btn" type="submit">Post it in the forum</button></div><p class="dm-msg warn" role="alert"></p></form>');
      duel.querySelector('textarea').focus();
    }
  });
  box.addEventListener('change', (ev) => { const s = ev.target.closest('[data-swap]'); if (s) act(s, { action: 'swap', out: s.dataset.swap, in: s.value }); });
  box.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = ev.target, go = ev.submitter ?? f.querySelector('button');
    if (f.dataset.call) return act(go, { action: 'call', match: Number(f.dataset.call), pick: go.value, why: f.elements.why.value.trim() });
    go.disabled = true;
    const x = await json(`/api/forum/match/dream-${f.closest('article').dataset.match}`, { method: 'POST', body: JSON.stringify({ body: f.elements.body.value }) }).catch(() => ({ error: 'No connection. Try again.' }));
    if (x.ok && !x.held) { location.href = `/forum/t/${x.thread}/#p${x.post}`; return; }
    go.disabled = false; f.querySelector('.dm-msg').textContent = x.held || x.error || 'That didn’t work. Try again.';
  });

  Promise.all([load(), fetch('/data/dream.json').then((x) => x.json()).catch(() => []), M.ready]).then(([x, list]) => {
    people = Object.fromEntries(list.map((w) => [w.id, w]));
    if (!x.ok) { box.innerHTML = '<p class="dm-state">The bracket didn’t load. Refresh the page to try again.</p>'; return; }
    r = x; draw();
  });
})();
