/* The Workrate Report: member features on every page.
 * - Header account button (Sign in, or your avatar and handle)
 * - Fan ratings on match pages ([data-fan-rating="<match id>"])
 * - Darkstar's rating in every match list ([data-mine], [data-mine-text])
 * Talks to /api/me and /api/ratings. Member pages are profile.js.
 */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // "preset:<name>" is one of ours; "upload:<token>" is the member's own picture.
  const avatar = (a) => (/^upload:[\w-]+$/.test(a || '') ? `/media/avatar/${a.slice(7)}` : `/avatars/${esc(String(a || 'preset:emblem').replace(/^preset:/, ''))}.webp`);
  const json = async (url, opts = {}) => {
    const res = await fetch(url, { credentials: 'same-origin', ...opts, headers: { 'content-type': 'application/json', ...(opts.headers || {}) } });
    let body = {}; try { body = await res.json(); } catch {}
    return { status: res.status, ...body };
  };
  const here = () => location.pathname + location.search;
  let me = null, sw = null;

  /* ---------- header button ---------- */
  async function header() {
    const slot = $('[data-account]');
    const r = await json('/api/me');
    me = r.member || null;
    // Only the owner's own session gets this from the server.
    const at = r.switch && document.querySelector('[data-switch-src]')?.dataset.switchSrc;
    if (at) { sw = r.switch; ready.then(() => document.head.append(Object.assign(document.createElement('script'), { src: at }))); }
    if (!slot) return;
    if (me) {
      slot.innerHTML = `<a class="account-btn" href="/account/" aria-label="Your account: ${esc(me.display_name)}"><img src="${avatar(me.avatar)}" alt="" width="30" height="30" /><span>${esc(me.display_name)}</span></a>`;
    } else {
      slot.innerHTML = `<a class="account-btn signin" href="/account/?return=${encodeURIComponent(here())}">Sign in</a>`;
    }
  }

  /* ---------- fan ratings ---------- */
  // Past five, Darkstar's rating fills a sixth, purple star.
  const starRow = (r, size = 'lg') => `<span class="stars ${size} is-in" style="--r:${Math.min(5, r ?? 0) / 5}"><span class="stars-row"><i></i></span>${r > 5 ? `<span class="star-purple" style="--p:${r - 5}"><i></i></span>` : ''}</span>`;
  /* Darkstar's ratings, in the match lists. They're in the database, so the page is built without them. */
  let asked;
  const darkstar = () => (asked ??= json('/api/ratings').then((r) => r.mine ?? {}, () => ({})));
  async function fillMine(root = document) {
    const spots = root.querySelectorAll('[data-mine], [data-mine-text]');
    if (!spots.length) return;
    const all = await darkstar();
    for (const el of spots) {
      const r = all[el.dataset.mine ?? el.dataset.mineText];
      if (typeof r !== 'number') continue;
      const row = el.closest('tr'), drawn = el.dataset.drawn !== undefined;
      if (row?.dataset.rating !== undefined) row.dataset.rating = r;
      if (el.dataset.mineText) el.textContent = `, ${r}★ from Darkstar`;
      else if (drawn) el.innerHTML = `<span class="rating-who">Darkstar</span>${starRow(r, '').replace(/<\/span>$/, `<span class="stars-text">${r}★</span></span>`)}`;
      else el.innerHTML = `${r}★<br><small>Darkstar</small>`;
    }
  }

  /* "Where our rating stands": best first, with Darkstar's and the fans' put in once they load. */
  function stand(who, n) {
    const row = $('[data-stand]'), ul = $('.m-stand');
    if (!ul) return;
    ul.querySelector(`[data-by="${who}"]`)?.remove();
    if (n !== null) ul.insertAdjacentHTML('beforeend', `<li data-by="${who}" data-n="${n}"><span>${who}</span><i style="--w:${n / 7}"></i><b>${n.toFixed(2)}</b></li>`);
    ul.append(...[...ul.children].sort((x, y) => y.dataset.n - x.dataset.n));
    row.hidden = ul.children.length < 2;
  }
  async function fanRating(el) {
    const id = el.dataset.fanRating, own = $('[data-owner-rating]'), before = own?.querySelector('[data-owner-stars]').innerHTML, filed = $('.m-stand [data-by="Darkstar"]')?.dataset.n;
    const render = (s, say = '') => {
      const avg = s.average === null ? '<span class="unrated">No fan ratings yet</span>' : `${starRow(s.average)}<span class="fan-avg">${s.average.toFixed(2)}</span>`;
      const count = s.count ? `<span class="muted fan-count">${s.count} ${s.count === 1 ? 'fan' : 'fans'}</span>` : '';
      let control = '';
      if (s.signedIn) {
        const v = s.mine ?? 3, most = s.isOwner ? 6 : 5, step = s.isOwner ? 0.01 : 0.25;
        control = `<div class="fan-control"><label class="visually-hidden" for="fanRange-${esc(id)}">Your rating</label>
          <input type="range" min="0" max="${most}" step="${step}" value="${v}" id="fanRange-${esc(id)}" />
          ${s.isOwner ? `<input type="number" min="0" max="6" step="0.01" value="${v.toFixed(2)}" inputmode="decimal" aria-label="Your rating, exact" />` : `<output>${s.mine === null ? 'Rate it' : s.mine.toFixed(2)}</output>`}
          <button type="button" class="btn" data-fan-save>${s.mine === null ? 'Rate' : 'Update'}</button>
          ${s.mine !== null ? '<button type="button" class="linkish" data-fan-clear>Remove</button>' : ''}</div>${s.isOwner ? '<p class="fan-signin">Past 5 fills the Purple Star.</p>' : ''}`;
      } else {
        control = `<p class="fan-signin"><a href="/account/?return=${encodeURIComponent(here())}">Sign in</a> to add your rating.</p>`;
      }
      const msg = `<p class="fan-msg" role="status" aria-live="polite">${say}</p>`;
      el.innerHTML = `<span class="rating-who">Fans</span><div class="fan-summary">${avg}${count}</div>${s.isOwner ? '' : control + msg}`;
      if (own) own.innerHTML = `<div data-owner-stars>${s.owner === null ? before : `<div class="fan-summary">${starRow(s.owner)}<span class="fan-avg">${s.owner.toFixed(2)}</span></div>`}</div>${s.isOwner ? control + msg : ''}`;
      stand('Darkstar', s.owner ?? (filed ? Number(filed) : null)); stand('Fans', s.average);
      const box = s.isOwner && own ? own : el, range = box.querySelector('input[type=range]');
      if (!range) return;
      const out = box.querySelector('output'), exact = box.querySelector('input[type=number]'), note = (t) => { box.querySelector('.fan-msg').textContent = t; };
      range.addEventListener('input', () => { if (exact) exact.value = Number(range.value).toFixed(2); else out.textContent = Number(range.value).toFixed(2); });
      exact?.addEventListener('input', () => { if (exact.value !== '') range.value = exact.value; });
      box.querySelector('[data-fan-save]').addEventListener('click', async () => {
        const r = await json(`/api/ratings/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ rating: Number((exact ?? range).value) }) });
        if (r.ok) render(r, s.isOwner ? 'Saved as Darkstar’s rating.' : 'Thanks, your rating is in.'); else note(r.error || 'Could not save');
      });
      box.querySelector('[data-fan-clear]')?.addEventListener('click', async () => {
        const r = await json(`/api/ratings/${encodeURIComponent(id)}`, { method: 'DELETE', body: '{}' });
        if (r.ok) render(r); else note(r.error || 'Could not remove it');
      });
    };
    const s = await json(`/api/ratings/${encodeURIComponent(id)}`);
    if (s.status === 404 || s.ok === false) { el.innerHTML = '<span class="rating-who">Fans</span><span class="unrated">Fan ratings are coming soon</span>'; return; }
    render(s);
  }

  document.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-report-member]')) window.WRReport?.({ handle: decodeURIComponent(location.pathname.split('/')[2]) });
  });

  // Other page scripts wait on `WRMember.ready` (a promise, so it can't be
  // missed the way an event could if it fired before they loaded).
  const ready = header().then(() => {
    document.querySelectorAll('[data-fan-rating]').forEach(fanRating);
    document.dispatchEvent(new CustomEvent('wr:member', { detail: me }));
    return me;
  });
  window.WRMember = { json, avatar, esc, ready, starRow, darkstar, fillMine, get me() { return me; }, get switch() { return sw; } };
  fillMine();
})();
