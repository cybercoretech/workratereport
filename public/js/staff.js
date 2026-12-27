/* The Workrate Report: staff tools for the forum.
 * - Staff login popup (the second step: passkey, authenticator app or backup code)
 * - Member tools popup (warn, mute, suspend)
 * - The staff desk, [data-forum="mod"]
 * - Messages from the staff, shown to the member they're for
 * Uses window.WRMember and window.WRForum. Talks to /api/staff* and /api/forum/mod.
 */
(() => {
  const M = window.WRMember, { api, esc, format, face, when, tag, onSend, say, problem } = window.WRForum;
  const staff = (action, body = {}) => M.json('/api/staff', { method: 'POST', body: JSON.stringify({ action, ...body }) });
  const day = (t) => new Date(t * 1000).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  const google = () => `/api/auth/google?return=${encodeURIComponent(location.pathname + location.search)}`;
  const ROLE = { admin: 'Founder', supermod: 'SuperMod', moderator: 'Moderator', member: 'Member' };
  const MSG = '<p class="desk-msg" role="status" aria-live="polite"></p>';

  /** A popup. `draw(html)` swaps its contents and moves focus to the first field or button. */
  function popup(label) {
    const d = document.createElement('dialog');
    d.className = 'f-dialog'; d.setAttribute('aria-label', label);
    document.body.append(d);
    d.addEventListener('close', () => d.remove());
    d.addEventListener('click', (ev) => { if (ev.target.closest('[data-close]')) d.close(); });
    d.draw = (html) => { d.innerHTML = html; if (!d.open) d.showModal(); (d.querySelector('[autofocus], input, textarea, button, a') ?? d).focus(); return d; };
    return d;
  }

  /* ---------- passkeys ---------- */
  const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const text = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const list = (l) => l?.map((c) => ({ ...c, id: bytes(c.id) }));
  const out = (c, response) => ({ id: c.id, rawId: text(c.rawId), type: c.type, clientExtensionResults: c.getClientExtensionResults(), authenticatorAttachment: c.authenticatorAttachment ?? undefined, response });
  async function makeKey(o) {
    const c = await navigator.credentials.create({ publicKey: { ...o, challenge: bytes(o.challenge), user: { ...o.user, id: bytes(o.user.id) }, excludeCredentials: list(o.excludeCredentials) } });
    return out(c, { clientDataJSON: text(c.response.clientDataJSON), attestationObject: text(c.response.attestationObject), transports: c.response.getTransports?.() ?? [] });
  }
  async function useKey(o) {
    const c = await navigator.credentials.get({ publicKey: { ...o, challenge: bytes(o.challenge), allowCredentials: list(o.allowCredentials) } });
    return out(c, { clientDataJSON: text(c.response.clientDataJSON), authenticatorData: text(c.response.authenticatorData), signature: text(c.response.signature), userHandle: c.response.userHandle ? text(c.response.userHandle) : undefined });
  }
  const keyError = (e) => ({ error: { InvalidStateError: 'This device already has a passkey for your account.', NotAllowedError: 'That was cancelled or took too long. Try again.', SecurityError: 'This browser won’t use a passkey here.' }[e?.name] ?? 'This browser couldn’t use a passkey. Try an authenticator app.' });
  const canKey = Boolean(window.PublicKeyCredential);

  /** Asks for a new passkey, or checks one, in one tap. */
  async function passkey(kind, name) {
    const ask = await staff(kind === 'add' ? 'passkey-new' : 'passkey-ask');
    if (!ask.ok) return ask;
    try { return await staff(kind === 'add' ? 'passkey-add' : 'passkey-check', { name, response: await (kind === 'add' ? makeKey : useKey)(ask.options) }); } catch (e) { return keyError(e); }
  }

  /* ---------- the login popup ---------- */
  function showCodes(d, codes) {
    d.draw(`<h2>Save your backup codes</h2><p>If you lose your phone, one of these gets you in. Each works once. We can’t show them again.</p>
      <ol class="s-codes">${codes.map((c) => `<li><code>${c}</code></li>`).join('')}</ol>
      <div class="f-send"><button class="btn" type="button" data-copy>Copy codes</button><a class="btn ghost" download="wrw-backup-codes.txt" href="data:text/plain;charset=utf-8,${encodeURIComponent(`The Workrate Report: staff backup codes\nEach works once.\n\n${codes.join('\n')}\n`)}">Download</a><button class="btn ghost" type="button" data-done>I’ve saved them</button></div>${MSG}`);
    d.querySelector('[data-copy]').addEventListener('click', async () => {
      const ok = await navigator.clipboard.writeText(codes.join('\n')).then(() => true, () => false);
      say(d, ok ? 'Copied. Paste them somewhere safe.' : 'Copying didn’t work. Use Download instead.', !ok);
    });
    d.querySelector('[data-done]').addEventListener('click', () => location.reload());
    d.addEventListener('cancel', (ev) => ev.preventDefault()); // Escape would lose the codes
  }
  const finish = (d, r) => { if (!r.ok) return r; if (r.codes) showCodes(d, r.codes); else location.reload(); return r; };
  /** Runs a one-button step and shows what went wrong next to it. */
  const step = (d, sel, run) => d.querySelector(sel)?.addEventListener('click', async (ev) => {
    const b = ev.currentTarget; b.disabled = true; say(d, 'Waiting for your device…', false);
    const r = finish(d, await run());
    if (!r.ok) { b.disabled = false; say(d, r.error || 'That didn’t work. Try again.'); }
  });
  /** Six digits send themselves, so there's no button to reach for. */
  const auto = (form) => form.elements.code.addEventListener('input', (ev) => { if (/^\d{6}$/.test(ev.target.value.replace(/\s/g, ''))) form.requestSubmit(); });

  async function addApp(d) {
    const r = await staff('app-start');
    if (!r.ok) { say(d, r.error); return; }
    d.draw(`<h2>Authenticator app</h2><ol class="s-steps"><li>Open an app like Google Authenticator, Aegis or 1Password and add an account.</li><li>Scan this square, or type in the key.</li><li>Enter the six digits the app shows.</li></ol>
      <div class="s-qr" role="img" aria-label="QR code for your authenticator app">${r.qr}</div><p class="s-key"><a href="${esc(r.uri)}">Open in an app on this device</a><br>Key: <code>${r.secret.match(/.{4}/g).join(' ')}</code></p>
      <form class="f-write" novalidate><label class="field">Six-digit code<input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required></label>
      <div class="f-send"><button class="btn" type="submit">Turn it on</button><button class="btn ghost" type="button" data-close>Cancel</button></div>${MSG}</form>`);
    const form = d.querySelector('form');
    auto(form);
    onSend(form, async () => finish(d, await staff('app-add', { code: form.elements.code.value })), 'Checking…');
  }
  async function login() {
    if (document.querySelector('.f-dialog[data-login]')) return;
    const d = popup('Staff login'); d.dataset.login = '';
    const s = await M.json('/api/staff');
    if (!s.ok) { d.draw(`<h2>Staff login</h2><p>${M.me ? 'This account isn’t on the staff.' : 'Staff sign in with Google first, then confirm it’s them.'}</p><div class="f-send">${M.me ? '' : `<a class="btn" href="${google()}">Sign in with Google</a>`}<button class="btn ghost" type="button" data-close>Close</button></div>`); return; }
    if (!s.methods.length && !s.fresh) {
      d.draw(`<h2>Set up your staff login</h2><p>To make sure it’s you, sign in with Google once more. Then you’ll add your second step.</p><div class="f-send"><a class="btn" href="${google()}">Sign in with Google</a><button class="btn ghost" type="button" data-close>Not now</button></div>`);
      return;
    }
    if (!s.methods.length) {
      d.draw(`<h2>Set up your staff login</h2><p>Google signs you in. A second step proves it’s really you, so a stolen password can’t be used to run the forum.</p>
        <div class="s-pick">${canKey ? '<button class="btn" type="button" data-key>Use a passkey</button><p>Your fingerprint, face or screen lock. The quickest one.</p>' : ''}<button class="btn ghost" type="button" data-app>Use an authenticator app</button><p>Six digits from an app on your phone.</p></div>${MSG}<button class="linkish" type="button" data-close>Not now</button>`);
      step(d, '[data-key]', () => passkey('add', 'Passkey'));
      d.querySelector('[data-app]').addEventListener('click', () => addApp(d));
      return;
    }
    const has = (kind) => s.methods.some((m) => m.kind === kind);
    d.draw(`<h2>Staff login</h2><p>Confirm it’s you. Your staff tools stay unlocked for 12 hours.</p>${canKey && has('passkey') ? '<button class="btn s-wide" type="button" data-key autofocus>Use your passkey</button>' : ''}
      <form class="f-write" novalidate><label class="field">${has('app') ? 'Six-digit code, or a backup code' : 'Or a backup code'}<input name="code" autocomplete="one-time-code" maxlength="24" required></label>
      <div class="f-send"><button class="btn${canKey && has('passkey') ? ' ghost' : ''}" type="submit">Unlock</button><button class="btn ghost" type="button" data-close>Cancel</button></div>${MSG}</form>`);
    step(d, '[data-key]', () => passkey('check'));
    const form = d.querySelector('form');
    if (has('app')) auto(form);
    onSend(form, async () => finish(d, await staff('code', { code: form.elements.code.value })), 'Checking…');
  }

  /* ---------- member tools ---------- */
  const DID = { warn: 'Warning', mute: 'Mute', unmute: 'Mute lifted', ban: 'Suspension', unban: 'Suspension lifted', edit: 'Post edited', hide: 'Post removed', 'ref-hide': 'Post hidden', 'ref-refuse': 'Profile change refused', 'ref-picture': 'Picture refused', media: 'Links and pictures allowed', 'media-off': 'Links and pictures turned off' };
  const LENGTHS = [[1, '1 day'], [3, '3 days'], [7, '1 week'], [14, '2 weeks'], [30, '30 days'], [90, '90 days'], [365, '1 year']];
  async function member(handle, done) {
    const d = popup(`Member tools for ${handle}`), r = await api(`/mod?member=${encodeURIComponent(handle)}`);
    if (r.locked) { d.remove(); return; }
    if (!r.ok) { d.draw(`<h2>Member tools</h2><p>${esc(r.error)}</p><button class="btn" type="button" data-close>Close</button>`); return; }
    const m = r.member, name = esc(m.display_name || m.handle), now = Date.now() / 1000;
    const state = [m.banned ? `Suspended ${m.banned_until ? `until ${day(m.banned_until)}` : 'for good'}` : '', m.muted_until > now ? `Muted until ${day(m.muted_until)}` : '', m.media_off_until > now ? `No links or pictures until ${day(m.media_off_until)}` : ''].filter(Boolean);
    const extra = [m.muted_until > now && ['unmute', 'Lift mute'], m.banned && ['unban', 'Lift suspension'], (!m.media_ok || m.media_off_until > now) && ['media', 'Allow links and pictures now'], m.media_off_until <= now && ['media-off', 'No links or pictures for 30 days'], ['avatar', 'Reset avatar'], m.signature && ['signature', 'Clear signature']].filter(Boolean);
    d.draw(`<div class="s-who">${face({ avatar: m.avatar }, 56)}<div><h2>${name}</h2><p class="muted">@${esc(m.handle)}, ${ROLE[m.role]}. ${m.posts.toLocaleString()} posts since ${day(m.created)}.</p></div></div>
      ${state.length ? `<p>${state.map(tag).join('')}</p>` : ''}
      ${r.history.length ? `<details class="s-past"${r.history.length < 4 ? ' open' : ''}><summary>Record (${r.history.length}${r.history.length === 20 ? '+' : ''})</summary><ul>${r.history.map((h) => `<li><b>${DID[h.action]}</b>${h.detail ? `: ${esc(h.detail)}` : ''} <span class="muted">by ${h.action.startsWith('ref-') ? 'The Ref' : esc(h.actor ?? 'former staff')}, ${when(h.created)}</span></li>`).join('')}</ul></details>` : '<p class="muted">Nothing on their record.</p>'}
      ${r.manage ? `<form class="f-write" novalidate><fieldset class="s-acts"><legend>What do you want to do?</legend>${[['warn', 'Warn', 'They get a message'], ['mute', 'Mute', 'They can read, not post'], ['ban', 'Suspend', 'They’re signed out']].map(([v, w, n], i) => `<label><input type="radio" name="action" value="${v}"${i ? '' : ' checked'}><b>${w}</b><span>${n}</span></label>`).join('')}</fieldset>
        <label class="field" data-days hidden>For how long?<select name="days">${LENGTHS.filter(([n]) => n <= r.longest).map(([n, w]) => `<option value="${n}">${w}</option>`).join('')}${r.forGood ? '<option value="0" data-good>For good</option>' : ''}</select></label>
        <label class="field">Reason (they will see it)<textarea name="reason" rows="2" maxlength="300" required></textarea></label>
        <label class="s-check" data-posts hidden><input type="checkbox" name="posts"> Also remove everything they’ve posted</label>
        <div class="f-send"><button class="btn" type="submit">Send warning</button><button class="btn ghost" type="button" data-close>Cancel</button></div>${MSG}</form>
        <p class="f-tools">${extra.map(([a, w]) => `<button type="button" class="linkish" data-quick="${a}">${w}</button>`).join('')}</p>` : '<p>You can’t take action on this account.</p><button class="btn" type="button" data-close>Close</button>'}`);
    const form = d.querySelector('form');
    if (!form) return;
    const el = form.elements, shape = () => {
      const a = el.action.value;
      d.querySelector('[data-days]').hidden = a === 'warn'; d.querySelector('[data-posts]').hidden = a !== 'ban';
      const good = d.querySelector('[data-good]'); if (good) { good.hidden = good.disabled = a !== 'ban'; if (a !== 'ban' && el.days.value === '0') el.days.value = '1'; }
      form.querySelector('[type=submit]').textContent = { warn: 'Send warning', mute: 'Mute member', ban: 'Suspend member' }[a];
    };
    form.addEventListener('change', shape); shape();
    const over = (r2) => { if (r2.ok) { d.close(); (done ?? (() => location.reload()))(); } return r2; };
    onSend(form, async () => over(await api('/mod', 'POST', { action: el.action.value, handle: m.handle, reason: el.reason.value, days: Number(el.days.value), posts: el.action.value === 'ban' && el.posts.checked })), 'Saving…');
    d.querySelectorAll('[data-quick]').forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      const r2 = over(await api('/mod', 'POST', { action: b.dataset.quick, handle: m.handle }));
      if (!r2.ok) { b.disabled = false; say(form, r2.error || 'Try again'); }
    }));
  }

  /* ---------- the desk ---------- */
  const WHAT = { 'ref-draw': 'announced a dream match draw', 'ref-belts': 'reported the title changes', dream: 'ran the dream matches:', switch: 'switched to', login: 'unlocked the staff tools', '2fa-add': 'added a sign-in method', '2fa-remove': 'removed a sign-in method', '2fa-codes': 'made new backup codes', '2fa-reset': 'reset the staff login of', role: 'changed the role of', warn: 'warned', mute: 'muted', unmute: 'lifted the mute on', ban: 'suspended', unban: 'lifted the suspension of',
    avatar: 'reset the avatar of', signature: 'cleared the signature of', edit: 'edited a post by', hide: 'removed a post by', restore: 'restored a post by', topic: 'changed a topic by', resolve: 'closed a report', 'ref-hide': 'hid a post by', 'ref-flag': 'asked the staff to look at', 'ref-refuse': 'refused a profile change by', 'ref-picture': 'refused a picture from', pictures: 'approved the pictures in a post by', 'tryout-offer': 'offered a contract to', 'tryout-decline': 'turned down the tryout of', 'tryout-drop': 'took off the team', 'tryout-sign': 'signed a contract and joined the team', media: 'allowed links and pictures for', 'media-off': 'turned off links and pictures for' };
  const at = (h) => (h ? `<a href="/u/${encodeURIComponent(h)}/">@${esc(h)}</a>` : 'a former member');
  function reports(r) {
    const card = (x) => `<li class="panel f-report" data-id="${x.id}" data-handle="${esc(x.handle)}" data-post="${x.post ?? ''}">
      <p><b>${esc(x.reason)}</b></p><p class="muted${x.ref ? ' s-ref' : ''}">${x.ref ? '<img src="/avatars/the-ref.webp" alt="" width="24" height="24">From The Ref' : `Reported by ${esc(x.reporter ?? 'a former member')}`}, ${when(x.created)}</p>
      <div class="f-about">${face({ avatar: x.avatar }, 56)}<div><p>${x.handle ? `<a href="/u/${encodeURIComponent(x.handle)}/">${esc(x.display_name || x.handle)}</a>` : 'Former member'}${x.post ? ` in <a href="/forum/t/${x.thread}/#p${x.post}">${esc(x.title)}</a>` : ', profile or avatar'}</p>${x.body ? `<div class="f-body">${format(x.body)}</div>` : ''}</div></div>
      <div class="f-send">${x.manage && x.held ? '<button type="button" class="btn" data-do="pictures">Show the pictures</button>' : ''}${x.manage && x.post && x.state === 'ok' ? '<button type="button" class="btn" data-do="hide">Remove post</button>' : ''}${x.manage && x.post && x.state === 'hidden' ? '<button type="button" class="btn" data-do="restore">Put it back</button>' : ''}${x.handle ? '<button type="button" class="btn ghost" data-do="member">Member tools</button>' : ''}
        <button type="button" class="btn ghost" data-do="resolve">${x.ref && x.state === 'hidden' ? 'Keep it hidden' : 'Close report'}</button><span class="desk-msg" role="status"></span></div></li>`;
    const held = [...r.banned.map((m) => ({ ...m, note: `Suspended ${m.banned_until ? `until ${day(m.banned_until)}` : 'for good'}${m.ban_reason ? `: ${m.ban_reason}` : ''}` })), ...r.muted.map((m) => ({ ...m, note: `Muted until ${day(m.muted_until)}` }))];
    return `<section><h2>Open reports</h2>${r.reports.length ? `<ul class="f-reports">${r.reports.map(card).join('')}</ul>` : '<p class="placeholder">No open reports.</p>'}</section>
      <section><h2>Muted and suspended</h2>${held.length ? `<ul class="f-banned">${held.map((m) => `<li data-handle="${esc(m.handle)}"><span>${esc(m.display_name || m.handle)} (@${esc(m.handle)}) <span class="muted">${esc(m.note)}</span></span><button type="button" class="linkish" data-do="member">Member tools</button></li>`).join('')}</ul>` : '<p class="placeholder">Nobody is muted or suspended.</p>'}
        <form class="f-search" data-find><label class="visually-hidden" for="staffFind">Member’s handle</label><input id="staffFind" name="handle" maxlength="24" placeholder="Member’s handle" autocapitalize="none" required><button class="btn ghost" type="submit">Open member tools</button></form></section>`;
  }
  function team(t) {
    const roles = (v) => [['moderator', 'Moderator'], ['supermod', 'SuperMod']].map(([k, w]) => `<option value="${k}"${k === v ? ' selected' : ''}>${w}</option>`).join('');
    const belts = (v) => `<option value="">No belt yet</option>${t.belts.map((b) => `<option value="${b.slug}"${b.slug === v ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}`;
    const fields = (m = {}) => `<label class="field">Role<select name="role">${roles(m.role)}</select></label><label class="field" data-belt>Belt<select name="title">${belts(m.title)}</select></label>`;
    return `<section data-team><h2>Your team</h2><p class="b-lede">Only you see this. Each belt has one holder, and the SuperMod always wears Global.</p><ul class="s-team">${t.team.map((m) => `<li data-handle="${esc(m.handle)}">
      <img src="/board/belts/${m.role === 'admin' ? 'wrw' : m.role === 'supermod' ? 'global' : m.title || 'forum'}-small.webp" alt="" width="190" height="89"${m.role === 'moderator' && !m.title ? ' class="is-none"' : ''}><div><b>${esc(m.display_name || m.handle)}</b> ${at(m.handle)}<br><span class="muted">${ROLE[m.role]}. ${m.methods ? 'Staff login is set up' : 'Staff login not set up yet'}${m.last_seen ? `, last here ${when(m.last_seen)}` : ''}.</span></div>
      ${m.role === 'admin' ? '' : `<form class="s-row" novalidate>${fields(m)}<button class="btn" type="submit">Save</button></form><p class="f-tools"><button type="button" class="linkish" data-team-do="reset">Reset staff login</button><button type="button" class="linkish" data-team-do="drop">Take off the staff</button><span class="desk-msg" role="status"></span></p>`}</li>`).join('')}</ul>
      <h3>Add someone</h3><p>They need to have signed in here once. Their handle is on their profile page.</p><form class="s-row" data-add novalidate><label class="field">Handle<input name="handle" maxlength="25" autocapitalize="none" required></label>${fields()}<button class="btn" type="submit">Add to the staff</button><span class="desk-msg" role="status"></span></form></section>`;
  }
  function tryouts(r) {
    const link = (u) => (/^https?:\/\//i.test(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer nofollow ugc">${esc(u)}</a>` : 'None added');
    const card = (x) => `<li class="panel f-report" data-handle="${esc(x.handle)}"><div class="f-about">${face({ avatar: x.avatar }, 56)}<div><p><b>${esc(x.display_name || x.handle)}</b> ${at(x.handle)}</p><p class="muted">${x.posts} ${x.posts === 1 ? 'post' : 'posts'}, joined ${when(x.created)}. Applied ${when(x.updated)}.</p></div></div>
      <dl class="s-app"><dt>Quiz score</dt><dd><b>${x.score}/10</b>, ${x.tries === 1 ? 'first try' : `try number ${x.tries}`}</dd><dt>Wants to be</dt><dd>${esc(x.roles.join(', '))}</dd><dt>In their words</dt><dd class="s-words">${esc(x.about)}</dd><dt>Work to show</dt><dd>${link(x.link)}</dd><dt>Time each week</dt><dd>${esc(x.hours)}</dd></dl>
      <div class="f-send"><button type="button" class="btn" data-tryout-do="offer">Offer a contract</button><button type="button" class="btn ghost" data-tryout-do="decline">Not this time</button><span class="desk-msg" role="status"></span></div></li>`;
    return `<section id="tryouts"><h2>Tryouts waiting: ${r.waiting.length}</h2><p class="b-lede">Only you see this. Joining the team gives nobody staff tools.</p>${r.waiting.length ? `<ul class="f-reports">${r.waiting.map(card).join('')}</ul>` : '<p class="placeholder">No tryouts waiting.</p>'}
      ${r.team.length ? `<h3>On the team</h3><ul class="f-banned">${r.team.map((x) => `<li data-handle="${esc(x.handle)}"><span>${esc(x.display_name || x.handle)} (${at(x.handle)}) <span class="muted">${esc(x.roles.join(', '))}${x.state === 'offered' ? '. Hasn’t signed yet' : ''}</span></span><span><button type="button" class="linkish" data-tryout-do="drop">${x.state === 'offered' ? 'Take back the offer' : 'Take off the team'}</button> <span class="desk-msg" role="status"></span></span></li>`).join('')}</ul>` : ''}</section>`;
  }
  const entry = (e) => `<li><span>${e.action.startsWith('ref-') ? 'The Ref' : at(e.actor)} ${WHAT[e.action] ?? esc(e.action)}${e.about && e.action !== 'switch' ? ` ${at(e.about)}` : ''}${e.thread ? ` (<a href="/forum/t/${e.thread}/${e.post ? `#p${e.post}` : ''}">see it</a>)` : ''}${e.detail ? `<span class="s-detail">${e.action === 'edit' ? 'It used to say: ' : ''}${esc(e.detail)}</span>` : ''}</span><span class="muted">${when(e.created)}</span></li>`;
  const mine = (s) => `<section><h2>Your staff login</h2><p>Unlocked until ${new Date(s.until * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. ${s.codes} backup ${s.codes === 1 ? 'code' : 'codes'} left.${s.methods.length < 2 ? ' Add a second method so a lost phone can’t lock you out.' : ''}</p>
    <ul class="f-banned">${s.methods.map((m) => `<li><span>${esc(m.name)} <span class="muted">added ${day(m.created)}${m.last_used ? `, last used ${when(m.last_used)}` : ''}</span></span>${s.methods.length > 1 ? `<button type="button" class="linkish" data-remove="${esc(m.id)}">Remove</button>` : ''}</li>`).join('')}</ul>
    <div class="f-send">${canKey ? '<button type="button" class="btn ghost" data-me="key">Add a passkey</button>' : ''}<button type="button" class="btn ghost" data-me="app">Add an authenticator app</button><button type="button" class="btn ghost" data-me="codes">New backup codes</button><button type="button" class="btn ghost" data-me="lock">Lock staff tools</button></div>${MSG}</section>`;

  async function desk(el) {
    const r = await api('/mod');
    if (r.locked || !M.me) { el.innerHTML = `<p>${M.me ? 'Your staff tools are locked.' : 'This page is for the staff.'}</p><button type="button" class="btn" data-staff-link>Staff login</button>`; login(); return; }
    if (!r.ok) { el.innerHTML = problem(r); return; }
    const [t, l, s, tr] = await Promise.all([r.role === 'admin' ? M.json('/api/staff/team') : null, r.role === 'moderator' ? null : M.json('/api/staff/log'), M.json('/api/staff'), r.role === 'admin' ? M.json('/api/staff/tryouts') : null]), again = () => desk(el);
    el.innerHTML = `${reports(r)}${tr?.ok ? tryouts(tr) : ''}${t?.ok ? team(t) : ''}${l?.ok ? `<section><h2>Action log</h2>${l.entries.length ? `<ul class="s-log">${l.entries.map(entry).join('')}</ul>${l.more ? '<button type="button" class="btn ghost" data-more>Show older</button>' : ''}` : '<p class="placeholder">Nothing yet.</p>'}</section>` : ''}${s.ok ? mine(s) : ''}`;
    if (location.hash === '#tryouts' && !el.dataset.drawn) el.querySelector('#tryouts')?.scrollIntoView();
    el.dataset.drawn = '1';

    el.onclick = async (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      const li = b.closest('li'), d = b.dataset, msg = (b.closest('li, section') ?? el).querySelector('.desk-msg');
      const sure = (word) => { if (d.sure) return true; d.sure = '1'; b.textContent = word; return false; };
      const run = async (job) => { b.disabled = true; const x = await job(); if (x.ok) return x; b.disabled = false; if (msg) { msg.className = 'desk-msg warn'; msg.textContent = x.error || 'Try again'; } return null; };
      if (d.do === 'member') member(li.dataset.handle, again);
      else if (d.do === 'hide') { if (await run(() => api(`/post/${li.dataset.post}`, 'PATCH', { state: 'hidden' }))) b.textContent = 'Removed'; }
      else if (d.do === 'restore') { if (await run(() => api(`/post/${li.dataset.post}`, 'PATCH', { state: 'ok' }))) again(); }
      else if (d.do === 'pictures') { if (await run(() => api('/mod', 'POST', { action: 'pictures', post: li.dataset.post }))) again(); }
      else if (d.do === 'resolve') { if (await run(() => api('/mod', 'POST', { action: 'resolve', report: li.dataset.id }))) again(); }
      else if (d.teamDo) { if (sure(d.teamDo === 'reset' ? 'Really reset it? They’ll be signed out.' : 'Really take them off?') && await run(() => crew(d.teamDo === 'reset' ? { action: 'reset', handle: li.dataset.handle } : { action: 'set', handle: li.dataset.handle, role: 'member' }))) again(); }
      else if (d.tryoutDo) { if ((d.tryoutDo === 'offer' || sure(d.tryoutDo === 'decline' ? 'Really turn them down?' : 'Really? They’ll be told.')) && await run(() => M.json('/api/staff/tryouts', { method: 'POST', body: JSON.stringify({ action: d.tryoutDo, handle: li.dataset.handle }) }))) again(); }
      else if (d.remove) { if (sure('Really remove it?') && await run(() => staff('remove', { id: d.remove }))) again(); }
      else if (d.me === 'lock') { if (await run(() => staff('lock'))) location.reload(); }
      else if (d.me === 'key') { const x = await run(() => passkey('add', `Passkey ${s.methods.filter((m) => m.kind === 'passkey').length + 1}`)); if (x) again(); }
      else if (d.me === 'app') { const p = popup('Add an authenticator app'); p.draw(`<h2>Authenticator app</h2>${MSG}<button class="btn" type="button" data-close>Close</button>`); addApp(p); }
      else if (d.me === 'codes') { if (sure('Really? The old codes will stop working.')) { const x = await run(() => staff('codes')); if (x) showCodes(popup('Backup codes'), x.codes); } }
      else if ('more' in d) {
        const page = Number(d.more || 1) + 1, x = await run(() => M.json(`/api/staff/log?page=${page}`));
        if (x) { el.querySelector('.s-log').insertAdjacentHTML('beforeend', x.entries.map(entry).join('')); d.more = page; b.disabled = false; b.hidden = !x.more; }
      }
    };
    const crew = (body) => M.json('/api/staff/team', { method: 'POST', body: JSON.stringify(body) });
    const belt = (form) => { form.querySelector('[data-belt]').hidden = form.elements.role.value === 'supermod'; };
    el.querySelectorAll('.s-row').forEach((form) => {
      belt(form); form.addEventListener('change', () => belt(form));
      form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const f = form.elements, msg = (form.closest('li') ?? form).querySelector('.desk-msg'), b = form.querySelector('[type=submit]');
        b.disabled = true;
        const x = await crew({ action: 'set', handle: form.closest('li')?.dataset.handle ?? f.handle.value, role: f.role.value, title: f.title.value });
        if (x.ok) again(); else { b.disabled = false; msg.className = 'desk-msg warn'; msg.textContent = x.error || 'Try again'; }
      });
    });
    el.querySelector('[data-find]').addEventListener('submit', (ev) => { ev.preventDefault(); const h = ev.target.elements.handle.value.trim().replace(/^@/, ''); if (h) member(h, again); });
  }

  /* ---------- messages from the staff ---------- */
  function notices(me) {
    const page = document.querySelector('.b-page');
    if (!page || !me) return;
    const box = me.notices ?? [];
    if (!box.length && !me.muted_until) return;
    page.insertAdjacentHTML('afterbegin', `<section class="s-notices" aria-label="Messages from the staff">${me.muted_until ? `<p><b>You’re muted until ${day(me.muted_until)}.</b> You can read, but not post.</p>` : ''}
      ${box.map((n) => `<div data-notice="${n.id}">${n.kind === 'ref' ? '<img class="s-refface" src="/avatars/the-ref.webp" alt="" width="56" height="56">' : ''}<p><b>${{ warn: 'A warning from the staff', mute: 'The staff muted you', role: 'Welcome to the staff', belt: 'You won a title', ref: 'The Ref hid a post of yours', 'ref-back': 'Your post is back', care: 'Are you OK?', tryout: 'News from the tryouts' }[n.kind] ?? 'From the staff'}</b><br>${esc(n.text)}${n.kind === 'tryout' ? ` <a href="${me.role === 'admin' ? '/forum/mod/#tryouts' : '/join/'}">See it</a>` : ''}</p><button type="button" class="b-btn">I’ve read this</button></div>`).join('')}</section>`);
    page.querySelector('.s-notices').addEventListener('click', async (ev) => {
      const d = ev.target.closest('button')?.closest('[data-notice]');
      if (!d) return;
      const r = await api('/notices', 'POST', { id: Number(d.dataset.notice) });
      if (r.ok) { const all = d.parentElement; d.remove(); if (!all.children.length) all.remove(); }
    });
  }

  document.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-staff-link]') && !M.me?.unlocked) { ev.preventDefault(); login(); }
    if (ev.target.closest('[data-member-tools]')) member(decodeURIComponent(location.pathname.split('/')[2]));
  });
  M.ready.then((me) => {
    const links = document.querySelectorAll('[data-staff-link]');
    if (me && 'unlocked' in me) links.forEach((a) => { a.hidden = false; a.textContent = me.unlocked ? 'Staff desk' : 'Staff login'; });
    notices(me);
  });
  window.WRStaff = { login, member, desk };
})();
