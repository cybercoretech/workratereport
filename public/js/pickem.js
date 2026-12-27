/* The pick'em on /pickem/. Talks to /api/pickem, which keeps the picks and works out the scores. */
(() => {
  const box = document.querySelector('[data-pickem]');
  if (!box) return;
  const M = window.WRMember, { json, esc } = M;
  let r, mine, dirty = false, seen = '', editing = false;
  const $ = (q) => box.querySelector(q);
  const load = (show = '') => json(`/api/pickem${show && `?show=${encodeURIComponent(show)}`}`).catch(() => ({}));
  const send = (body) => json('/api/pickem', { method: 'POST', body: JSON.stringify(body) }).catch(() => ({ error: 'No connection. Try again.' }));
  const when = (t) => new Date(t * 1000).toLocaleString(undefined, { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  // Picks made before signing in wait in this browser, so signing in doesn't lose them.
  const KEY = () => `wr-pickem-${r.show.id}`;
  const draft = { get: () => { try { return JSON.parse(sessionStorage.getItem(KEY())); } catch { return null; } }, set: (v) => { try { v ? sessionStorage.setItem(KEY(), JSON.stringify(v)) : sessionStorage.removeItem(KEY()); } catch { /* private mode */ } } };
  const open = () => r.show.state === 'open' && r.show.closes * 1000 > Date.now();
  const hidden = () => !open() && r.show.result && seen !== r.show.id && Date.now() / 1000 - r.show.closes < 3 * 86400;

  function side(m, x) {
    const on = mine.picks[m.id] === x.id, label = x.champ ? 'Champion' : m.sides.some((s) => s.champ) ? 'Challenger' : '';
    const pic = x.pics.length ? `<img src="${esc(x.pics[0])}" alt="" width="88" height="88">` : `<span class="pk-none" aria-hidden="true">${esc(x.name.split(/ (?:& )?/).slice(0, 2).map((w) => w[0]).join(''))}</span>`;
    const inner = `${pic}<span class="pk-name"><b>${esc(x.name)}</b>${label && `<small>${label}</small>`}</span><span class="pk-tick" aria-hidden="true">✓</span>${on && !open() ? '<span class="visually-hidden">Your pick</span>' : ''}`;
    return open() ? `<button type="button" class="pk-side${on ? ' is-on' : ''}" data-m="${esc(m.id)}" data-side="${esc(x.id)}" aria-pressed="${on}">${inner}</button>` : `<div class="pk-side${on ? ' is-on' : ''}">${inner}</div>`;
  }
  function foot(m) {
    const on = mine.lock === m.id;
    if (playing()) return `<div class="pk-foot"><button type="button" class="pk-lock" data-lock="${esc(m.id)}" aria-pressed="${on}">${on ? 'My lock: worth double' : 'Make this my lock'}</button></div>`;
    const won = r.show.result?.winners[m.id], pick = mine.picks[m.id], name = m.sides.find((x) => x.id === won)?.name;
    if (!won) return `<div class="pk-foot"><p>${on ? 'My lock: worth double' : ''}</p></div>`;
    if (won === 'none') return '<div class="pk-foot"><p>No winner, so this one counts for nobody.</p></div>';
    const s = m.sides.find((x) => x.id === won).name.includes(' & ') ? 'win' : 'wins';
    if (!pick) return `<div class="pk-foot"><p>${esc(name)} ${s}.</p></div>`;
    return pick === won ? `<div class="pk-foot is-right"><p>You called it: ${esc(name.replace(/\.$/, ''))}. ${on ? '+2 for your lock' : '+1'}</p></div>` : `<div class="pk-foot is-wrong"><p>${esc(name)} ${s}. No points.</p></div>`;
  }
  const match = (m) => `<fieldset class="pk"><legend>${esc(m.title)}</legend><div class="pk-two${m.sides.length > 2 ? ' is-many' : ''}">${m.sides.map((x) => side(m, x)).join('')}${m.sides.length > 2 ? '' : '<span class="pk-vs" aria-hidden="true">vs</span>'}</div>${foot(m)}${playing() ? '' : split(m)}</fieldset>`;

  /* ---------- your card: what you see once your picks are in ---------- */
  const playing = () => open() && (!r.show.mine || editing || dirty);
  /** How the fans split on a match, or nothing until enough people have picked it. */
  function split(m) {
    const c = r.show.crowd?.split[m.id], you = r.show.mine?.picks[m.id];
    if (!c) return '';
    return `<div class="pk-split"><div class="pk-bar" aria-hidden="true">${m.sides.filter((x) => c[x.id]).map((x) => `<i${x.id === you ? ' class="is-you"' : ''} style="flex-grow:${c[x.id]}"></i>`).join('')}</div><p>${m.sides.map((x) => `<span${x.id === you ? ' class="is-you"' : ''}>${esc(x.name)} <b>${c[x.id]}%</b></span>`).join(' ')}</p></div>`;
  }
  /** With the fans: nobody else has more votes. Alone: under a quarter of them agree. */
  function stand(m) {
    const c = r.show.crowd?.split[m.id], you = c?.[r.show.mine.picks[m.id]];
    if (you === undefined) return '';
    return you === Math.max(...Object.values(c)) ? 'with' : you < 25 ? 'alone' : 'against';
  }
  const SAY = { with: 'You’re with the fans.', against: 'You’re going against the fans.', alone: 'You’re out on your own here.' };
  function cardRow(m) {
    const s = r.show, pick = m.sides.find((x) => x.id === s.mine.picks[m.id]), won = s.result?.winners[m.id], on = s.mine.lock === m.id, name = m.sides.find((x) => x.id === won)?.name;
    const pic = pick?.pics.length ? `<img src="${esc(pick.pics[0])}" alt="" width="64" height="64">` : `<span class="pk-none" aria-hidden="true">${pick ? esc(pick.name.split(/ (?:& )?/).slice(0, 2).map((w) => w[0]).join('')) : '?'}</span>`;
    const result = !won ? '' : won === 'none' ? '<p class="pk-res">No winner, so this one counts for nobody.</p>' : pick?.id === won ? `<p class="pk-res is-right">You called it. ${on ? '+2 for your lock' : '+1'}</p>` : `<p class="pk-res is-wrong">${esc(name)} won. No points.</p>`;
    const where = !won && SAY[stand(m)];
    return `<li>${pic}<div><h3>${esc(m.title)}</h3><p class="pk-mine"><b>${pick ? esc(pick.name) : 'No pick'}</b>${on ? ' <em>My lock</em>' : ''}</p>${result}${where ? `<p>${where}</p>` : ''}</div>${split(m)}</li>`;
  }
  const left = () => { const m = Math.max(1, Math.ceil((r.show.closes * 1000 - Date.now()) / 60000)), d = Math.floor(m / 1440), h = Math.floor(m / 60) % 24; return d ? `${plural(d, 'day')}, ${plural(h, 'hour')}` : h ? `${plural(h, 'hour')}, ${plural(m % 60, 'minute')}` : plural(m, 'minute'); };
  function mineBoard() {
    const s = r.show, c = s.crowd, n = Object.keys(s.mine.picks).length, all = s.matches.length, some = c && Object.keys(c.split).length;
    const lock = s.matches.find((m) => m.id === s.mine.lock), stands = s.matches.map(stand), tile = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
    const scored = s.mine.points !== null, withFans = stands.filter((x) => x === 'with').length, judged = stands.filter(Boolean).length;
    const tiles = [scored ? tile('Points', s.mine.points) + tile('Right', `${s.mine.got} of ${Object.values(s.result.winners).filter((v) => v !== 'none').length}`) + (s.mine.place ? tile(s.state === 'done' ? 'You finished' : 'Right now', `Number ${s.mine.place}`) : '') : tile('Matches picked', `${n} of ${all}`),
      c ? tile('People playing', c.players) : '', open() ? tile('Time to the bell', `<span data-left>${left()}</span>`) : '', scored ? '' : tile('Tiebreaker', s.mine.minutes ? plural(s.mine.minutes, 'minute') : 'No guess yet'), judged ? tile('With the fans', `${withFans} of ${judged}`) : ''].join('');
    const todo = [n < all && 'pick the rest of the card', !lock && 'choose a lock worth double', !s.mine.minutes && 'guess the tiebreaker'].filter(Boolean);
    const more = open() && todo.length ? `<p>You can still ${todo.length > 1 ? `${todo.slice(0, -1).join(', ')} and ${todo.at(-1)}` : todo[0]}.</p>` : '';
    const wait = c && !some ? `<p>${open() ? `You’ll see how the fans split on a match once ${c.need} people have picked it. Check back before the bell.` : 'Not enough people played to show how the fans split.'}</p>` : '';
    return `<section class="pk-yours" aria-labelledby="yours"><div class="pk-yhead"><h2 id="yours" tabindex="-1">${open() ? 'Your picks are in' : 'Your card'}</h2>${open() ? '<button type="button" class="btn" data-edit>Change my picks</button>' : ''}</div><dl class="pk-tiles">${tiles}</dl>${more}${wait}<ul class="pk-list">${s.matches.map(cardRow).join('')}</ul></section>`;
  }

  const row = (x, note) => `<li${x.you ? ' class="is-you"' : ''}><i>${x.place}</i><img class="f-face" src="${M.avatar(x.who.avatar)}" alt="" width="46" height="46"><a href="/u/${esc(x.who.handle)}">${esc(x.who.name)}${x.you ? ' (you)' : ''}</a><span>${note}</span><strong>${x.points}<span class="visually-hidden"> points</span></strong></li>`;
  function boards() {
    const s = r.show, all = Object.values(s.result?.winners ?? {}).filter((v) => v !== 'none').length;
    const night = s.board.length ? `<ol class="pk-table">${s.board.map((x) => row(x, `${x.got} of ${all}`)).join('')}</ol>` : `<p>${s.result ? 'Nobody played this one.' : 'Opens when the first result is in.'}</p>`;
    const race = r.season.board.length ? `<ol class="pk-table">${r.season.board.map((x) => row(x, plural(x.shows, 'show') + (x.perfect ? `, ${plural(x.perfect, 'perfect card')}` : ''))).join('')}</ol>` : '<p>Nobody’s on the board yet. The first finished show starts it.</p>';
    return `<div class="pk-boards"><section aria-labelledby="night"><h2 id="night">Show board</h2>${night}</section><section aria-labelledby="race"><h2 id="race">Season board</h2><p>${esc(r.season.name)}</p>${race}</section></div>`;
  }
  function desk() {
    const s = r.show;
    if (open() || s.state === 'open') return '';
    if (r.locked) return '<p class="pk-state"><button class="btn ghost" type="button" data-unlock>Unlock your staff tools to enter results</button></p>';
    if (!r.owner) return '';
    const w = s.result?.winners ?? {};
    return `<section class="p-block pk-desk" aria-labelledby="desk"><h2 id="desk">Enter the results</h2><form data-desk novalidate><p>Only you can see this. Save as you go, and press Final when the whole card is in. You can fix a mistake any time.</p>
      <ul>${s.matches.map((m) => `<li><label>${esc(m.title)}<select name="${esc(m.id)}"><option value="">Not in yet</option>${m.sides.map((x) => `<option value="${esc(x.id)}"${w[m.id] === x.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}<option value="none"${w[m.id] === 'none' ? ' selected' : ''}>No winner, or called off</option></select></label></li>`).join('')}
      <li><label>How many minutes did ${esc(s.main)} go?<input name="minutes " type="number" min="1" max="120" inputmode="numeric" value="${s.result?.minutes ?? ''}"></label></li></ul>
      <p class="p-btns"><button class="btn ghost" type="submit" value="">Save so far</button><button class="btn" type="submit" value="done">Final</button></p><p class="warn" role="alert"></p></form></section>`;
  }
  const score = () => { const m = r.show.mine; return m && m.points !== null ? `You got ${m.got} right, for ${plural(m.points, 'point')}. ${r.show.state === 'done' ? 'You finished' : 'Right now you’re'} number ${m.place}.` : ''; };
  const count = () => { const n = Object.keys(mine.picks).length, all = r.show.matches.length; return n === all ? `All ${all} picked.${mine.lock ? '' : ' Now choose your lock.'}` : `${n} of ${all} picked. ${n ? '' : 'Tap who you think will win.'}`; };
  function draw() {
    const s = r.show;
    if (!s) { box.innerHTML = '<p class="pk-state">The next card isn’t up yet. Check back soon.</p>'; return; }
    const shows = r.shows.length > 1 ? `<ul class="pk-shows" aria-label="Shows">${r.shows.map((x) => `<li><button type="button" data-show="${esc(x.id)}" aria-pressed="${x.id === s.id}">${esc(x.name)}${x.state === 'done' ? ' (results)' : ''}</button></li>`).join('')}</ul>` : '';
    const line = open() ? `Picks close at the opening bell: ${esc(when(s.closes))}.` : s.state === 'done' ? 'The results are in.' : 'The bell has rung, so picks are closed.';
    const top = `${shows}<div class="pk-top"><h2>${esc(s.name)}</h2><p>${esc(s.place)}. ${line} <a href="${esc(s.source)}" target="_blank" rel="noopener">Official card<span class="visually-hidden"> (opens in a new tab)</span></a></p>`;
    if (hidden()) { box.innerHTML = `${top}</div><div class="pk-spoiler"><p>The results give away who won. Haven’t watched yet? Come back later.</p><button type="button" class="btn" data-reveal>Show me the results</button></div>`; return; }
    const save = r.canPlay ? `<button type="button" class="btn" data-save>Save my picks</button>` : r.signedIn ? '<span>WRW characters don’t play the pick’em.</span>' : `<a class="btn" href="/api/auth/google?return=/pickem/">Sign in to save your picks</a>`;
    box.innerHTML = `${top}<p aria-live="polite"><strong data-line>${esc(playing() ? count() : score())}</strong></p></div>${desk()}${s.mine && !playing() ? mineBoard() : `<div class="pk-card">${s.matches.map(match).join('')}</div>`}
      ${playing() ? `<div class="pk-tie"><label for="pk-min"><b>Tiebreaker:</b> how many minutes will ${esc(s.main)} go?</label><input id="pk-min" type="number" min="1" max="120" inputmode="numeric" value="${mine.minutes ?? ''}">${save}<p role="status" data-msg></p></div>` : ''}${boards()}
      ${r.champions.length ? `<section class="p-block" aria-labelledby="wall"><h2 id="wall">Wall of champions</h2><div><ul class="pk-wall">${r.champions.map((c) => `<li><b>${esc(c.season)}:</b> <a href="/u/${esc(c.who.handle)}">${esc(c.who.name)}</a>, ${plural(c.points, 'point')}</li>`).join('')}</ul></div></section>` : ''}`;
    if (playing()) say(dirty ? 'Not saved yet.' : s.mine ? 'Your picks are saved. You can change them until the bell.' : '');
  }
  const say = (t) => { const p = $('[data-msg]'); if (p) p.textContent = t; };
  // Changes only the buttons, so the keyboard stays where it was.
  function touched() {
    dirty = true; draft.set(mine);
    for (const b of box.querySelectorAll('[data-side]')) { const on = mine.picks[b.dataset.m] === b.dataset.side; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); }
    for (const b of box.querySelectorAll('[data-lock]')) { const on = mine.lock === b.dataset.lock; b.setAttribute('aria-pressed', on); b.textContent = on ? 'My lock: worth double' : 'Make this my lock'; }
    $('[data-line]').textContent = count(); say('Not saved yet.');
  }
  function take(x) {
    r = x; dirty = false; editing = false;
    if (!r.show) return draw();
    const s = r.show, d = open() ? draft.get() : null, from = d ?? s.mine ?? {};
    // A card can change after you pick, so anything that isn't on it any more is dropped.
    const picks = Object.fromEntries(Object.entries(from.picks ?? {}).filter(([k, v]) => s.matches.some((m) => m.id === k && m.sides.some((y) => y.id === v))));
    mine = { picks, lock: picks[from.lock] ? from.lock : '', minutes: from.minutes ?? null };
    dirty = !!d; draw();
  }
  async function save(btn) {
    btn.disabled = true;
    const x = await send({ action: 'save', show: r.show.id, ...mine });
    btn.disabled = false;
    if (!x.ok) return say(x.error || 'That didn’t work. Try again.');
    draft.set(null);
    // The board comes from the server, so the split is up to date. If that fails, show the picks we just saved.
    const id = r.show.id, y = await load(id);
    take(y.ok && y.show?.id === id ? y : { ...r, show: { ...r.show, crowd: null, mine: { ...mine, got: null, points: null, place: null } } });
    const h = $('#yours'); h?.focus({ preventScroll: true }); h?.closest('section').scrollIntoView({ block: 'start' });
  }

  box.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.side) { mine.picks[d.m] = d.side; touched(); }
    else if (d.lock) { if (!mine.picks[d.lock]) { const t = 'Pick a winner in that match first, then make it your lock.'; say(t); $('[data-line]').textContent = t; return; } mine.lock = mine.lock === d.lock ? '' : d.lock; touched(); }
    else if ('save' in d) save(b);
    else if ('edit' in d) { editing = true; draw(); $('.pk-side')?.focus({ preventScroll: true }); $('.pk-top').scrollIntoView({ block: 'start' }); }
    else if ('reveal' in d) { seen = r.show.id; draw(); box.querySelector('h2')?.scrollIntoView({ block: 'nearest' }); }
    else if ('unlock' in d) window.WRStaff?.login();
    else if (d.show) { const x = await load(d.show); if (x.ok) { take(x); $(`[data-show="${CSS.escape(d.show)}"]`)?.focus(); } }
  });
  box.addEventListener('input', (e) => { if (e.target.id !== 'pk-min') return; mine.minutes = e.target.value === '' ? null : Number(e.target.value); dirty = true; draft.set(mine); say('Not saved yet.'); });
  box.addEventListener('submit', async (e) => {
    e.preventDefault();
    // The minutes field has a space in its name, so it can never be mistaken for a match.
    const f = e.target, all = Object.fromEntries(new FormData(f)), done = e.submitter?.value === 'done', min = all['minutes '], show = r.show.id;
    delete all['minutes '];
    e.submitter.disabled = true;
    const x = await send({ action: 'result', show, winners: Object.fromEntries(Object.entries(all).filter(([, v]) => v)), minutes: min === '' ? null : Number(min), done });
    e.submitter.disabled = false;
    if (!x.ok) { if (x.locked) window.WRStaff?.login(); f.querySelector('[role=alert]').textContent = x.error || 'That didn’t work. Try again.'; return; }
    seen = show; take(await load(show));
  });
  window.addEventListener('beforeunload', (e) => { if (dirty && r?.canPlay && open()) e.preventDefault(); });

  // The countdown on your card. When the bell rings, the page moves on by itself.
  setInterval(async () => { const p = $('[data-left]'); if (!p) return; if (open()) { p.textContent = left(); return; } const x = await load(r.show.id); if (x.ok) take(x); }, 20_000);

  Promise.all([load(new URLSearchParams(location.search).get('show') ?? ''), M.ready]).then(([x]) => {
    if (!x.ok) { box.innerHTML = '<p class="pk-state">The card didn’t load. Refresh the page to try again.</p>'; return; }
    take(x);
  });
})();
