/* The Workrate Report: member features on every page.
 * - Header account button (Sign in, or your avatar and handle)
 * - Fan ratings on match pages ([data-fan-rating="<match id>"])
 * Talks to /api/me and /api/ratings/<id>. Member pages are profile.js.
 */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // "preset:<name>" is one of ours; "upload:<token>" is the member's own picture.
  const avatar = (a) => (/^upload:[\w-]+$/.test(a || '') ? `/media/avatar/${a.slice(7)}` : `/avatars/${esc(String(a || 'preset:belt').replace(/^preset:/, ''))}.webp`);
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
  function starRow(r) {
    return `<span class="stars lg is-in" style="--r:${r === null ? 0 : r / 5}"><span class="stars-row"><i></i></span></span>`;
  }
  async function fanRating(el) {
    const id = el.dataset.fanRating;
    const render = (s) => {
      const avg = s.average === null ? '<span class="unrated">No fan ratings yet</span>' : `${starRow(s.average)}<span class="fan-avg">${s.average.toFixed(2)}</span>`;
      const count = `<span class="muted fan-count">${s.count} ${s.count === 1 ? 'fan' : 'fans'}</span>`;
      let control = '';
      if (s.signedIn) {
        const v = s.mine ?? 3;
        control = `<div class="fan-control"><label class="visually-hidden" for="fanRange-${esc(id)}">Your rating</label>
          <input type="range" min="0" max="5" step="0.25" value="${v}" id="fanRange-${esc(id)}" />
          <output>${s.mine === null ? 'Rate it' : `${s.mine.toFixed(2)}`}</output>
          <button type="button" class="btn" data-fan-save>${s.mine === null ? 'Rate' : 'Update'}</button>
          ${s.mine !== null ? '<button type="button" class="linkish" data-fan-clear>Remove</button>' : ''}</div>`;
      } else {
        control = `<p class="fan-signin"><a href="/account/?return=${encodeURIComponent(here())}">Sign in</a> to add your rating.</p>`;
      }
      el.innerHTML = `<span class="rating-who">Fans</span><div class="fan-summary">${avg}${count}</div>${control}<p class="fan-msg" role="status" aria-live="polite"></p>`;
      const range = el.querySelector('input[type=range]');
      if (range) {
        const out = el.querySelector('output');
        range.addEventListener('input', () => { out.textContent = Number(range.value).toFixed(2); });
        el.querySelector('[data-fan-save]').addEventListener('click', async () => {
          const r = await json(`/api/ratings/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ rating: Number(range.value) }) });
          if (r.ok) { render(r); el.querySelector('.fan-msg').textContent = 'Thanks, your rating is in.'; } else el.querySelector('.fan-msg').textContent = r.error || 'Could not save';
        });
        el.querySelector('[data-fan-clear]')?.addEventListener('click', async () => {
          const r = await json(`/api/ratings/${encodeURIComponent(id)}`, { method: 'DELETE', body: '{}' });
          if (r.ok) render(r);
        });
      }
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
  window.WRMember = { json, avatar, esc, ready, get me() { return me; }, get switch() { return sw; } };
})();
