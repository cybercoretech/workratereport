/* The Workrate Report: staff tools for the forum.
 * - Staff login popup (the second step: passkey, authenticator app or backup code)
 * - Member tools popup (warn, mute, suspend)
 * - The control page, [data-forum="mod"]: each role gets only its own tabs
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
  const DID = { warn: 'Warning', unwarn: 'Warning taken back', mute: 'Mute', unmute: 'Mute lifted', ban: 'Suspension', unban: 'Suspension lifted', edit: 'Post edited', hide: 'Post removed', 'ref-hide': 'Post hidden', 'ref-hold': 'First post held', 'ref-refuse': 'Profile change refused', 'ref-picture': 'Picture refused', media: 'Links and pictures allowed', 'media-off': 'Links and pictures turned off' };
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
      <p class="k-strikes"><b>${r.next.strikes === 0 ? 'No strikes' : r.next.strikes === 1 ? '1 strike' : `${r.next.strikes} strikes`}</b> in the last year. ${['Next: a warning.', 'Next: a 7-day suspension.'][r.next.strikes] ?? (r.forGood ? 'Next: suspended for good.' : 'Next: suspended for good. Only Darkstar can do that, so give the longest you can.')}</p>
      ${r.manage ? `<form class="f-write" novalidate><fieldset class="s-acts"><legend>What do you want to do?</legend>${[['warn', 'Warn', 'They get a message'], ['mute', 'Mute', 'They can read, not post'], ['ban', 'Suspend', 'They’re signed out']].map(([v, w, n], i) => `<label><input type="radio" name="action" value="${v}"${i ? '' : ' checked'}><b>${w}</b><span>${n}</span></label>`).join('')}</fieldset>
        <label class="field" data-days hidden>For how long?<select name="days">${LENGTHS.filter(([n]) => n <= r.longest).map(([n, w]) => `<option value="${n}">${w}</option>`).join('')}${r.forGood ? '<option value="0" data-good>For good</option>' : ''}</select></label>
        <label class="field">Reason (they will see it)<textarea name="reason" rows="2" maxlength="300" required></textarea></label>
        <label class="s-check" data-posts hidden><input type="checkbox" name="posts"> Also remove everything they’ve posted</label>
        <div class="f-send"><button class="btn" type="submit">Send warning</button><button class="btn ghost" type="button" data-close>Cancel</button></div>${MSG}</form>
        <p class="f-tools">${extra.map(([a, w]) => `<button type="button" class="linkish" data-quick="${a}">${w}</button>`).join('')}</p>` : '<p>You can’t take action on this account.</p><button class="btn" type="button" data-close>Close</button>'}`);
    const form = d.querySelector('form');
    if (!form) return;
    // Starts on what the house rules call for next.
    form.elements.action.value = r.next.action; if (r.next.action === 'ban') form.elements.days.value = String(r.next.days);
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
  const WHAT = { 'mail-reply': 'answered mail about', 'mail-done': 'finished mail about', 'mail-pass': 'passed on mail about', 'mail-delete': 'deleted mail about', 'ref-draw': 'announced a dream match draw', 'ref-belts': 'reported the title changes', 'sal-deals': 'posted who signed where, as Sal,', room: 'worked on the rooms:', dream: 'ran the dream matches:', pickem: 'entered pick’em results:', switch: 'switched to', login: 'unlocked the staff tools', '2fa-add': 'added a sign-in method', '2fa-remove': 'removed a sign-in method', '2fa-codes': 'made new backup codes', '2fa-reset': 'reset the staff login of', role: 'changed the role of', warn: 'warned', unwarn: 'took back the warning to', mute: 'muted', unmute: 'lifted the mute on', ban: 'suspended', unban: 'lifted the suspension of',
    avatar: 'reset the avatar of', signature: 'cleared the signature of', edit: 'edited a post by', hide: 'removed a post by', restore: 'restored a post by', topic: 'changed a topic by', resolve: 'closed a report', 'ref-hide': 'hid a post by', 'ref-hold': 'held the first post of', setting: 'changed a switch:', 'ref-flag': 'asked the staff to look at', 'ref-refuse': 'refused a profile change by', 'ref-picture': 'refused a picture from', pictures: 'approved the pictures in a post by', 'otw-draw': 'made the draw for the OTW tournament', 'otw-run': 'ran an OTW match:', 'otw-post': 'posted an OTW result:', 'otw-show': 'posted an OTW show:', 'five-give': 'gave an Opening Five seat to', 'five-take': 'took back the free seat of', 'outlaw-up': 'put up the outlaw of', 'outlaw-down': 'took down the outlaw of', 'tryout-offer': 'offered a contract to', 'tryout-decline': 'turned down the tryout of', 'tryout-drop': 'took off the team', 'tryout-sign': 'signed a contract and joined the team', media: 'allowed links and pictures for', 'media-off': 'turned off links and pictures for' };
  const at = (h) => (h ? `<a href="/u/${encodeURIComponent(h)}/">@${esc(h)}</a>` : 'a former member');
  const KIND = (x) => (x.first ? 'First post' : x.ref && x.state === 'hidden' ? 'Held post' : x.ref ? 'Check this' : 'Report');
  function reports(r) {
    const card = (x) => `<li class="panel f-report" data-id="${x.id}" data-handle="${esc(x.handle)}" data-post="${x.post ?? ''}">
      <p><span class="k-kind">${KIND(x)}</span><b>${x.first ? esc(x.reason.replace(/^First post:? ?/, '') || 'A new member says hello') : esc(x.reason)}</b></p><p class="muted${x.ref ? ' s-ref' : ''}">${x.ref ? '<img src="/avatars/the-ref.webp" alt="" width="24" height="24">From The Ref' : `Reported by ${esc(x.reporter ?? 'a former member')}`}, ${when(x.created)}</p>
      <div class="f-about">${face({ avatar: x.avatar }, 56)}<div><p>${x.handle ? `<a href="/u/${encodeURIComponent(x.handle)}/">${esc(x.display_name || x.handle)}</a>` : 'Former member'}${x.post ? ` in <a href="/forum/t/${x.thread}/#p${x.post}">${esc(x.title)}</a>` : ', profile or avatar'}</p>${x.body ? `<div class="f-body">${format(x.body)}</div>` : ''}</div></div>
      <div class="f-send">${x.manage && x.first && x.state === 'hidden' ? `<button type="button" class="btn" data-do="restore">Approve${x.held ? ' with pictures' : ''}</button><button type="button" class="btn ghost" data-do="greet">Approve and reply</button>` : ''}${x.manage && x.held && !x.first ? '<button type="button" class="btn" data-do="pictures">Show the pictures</button>' : ''}${x.manage && x.post && x.state === 'ok' ? '<button type="button" class="btn" data-do="hide">Remove post</button>' : ''}${x.manage && x.post && x.state === 'hidden' && !x.first ? '<button type="button" class="btn" data-do="restore">Put it back</button>' : ''}${x.handle ? '<button type="button" class="btn ghost" data-do="member">Member tools</button>' : ''}
        <button type="button" class="btn ghost" data-do="resolve">${x.first && x.state === 'hidden' ? 'No' : x.ref && x.state === 'hidden' ? 'Keep it hidden' : 'Close report'}</button><span class="desk-msg" role="status"></span></div></li>`;
    const held = [...r.banned.map((m) => ({ ...m, note: `Suspended ${m.banned_until ? `until ${day(m.banned_until)}` : 'for good'}${m.ban_reason ? `: ${m.ban_reason}` : ''}` })), ...r.muted.map((m) => ({ ...m, note: `Muted until ${day(m.muted_until)}` }))];
    return { cards: r.reports.map(card).join(''), held: `<section><h2>Muted and suspended</h2>${held.length ? `<ul class="f-banned">${held.map((m) => `<li data-handle="${esc(m.handle)}"><span>${esc(m.display_name || m.handle)} (@${esc(m.handle)}) <span class="muted">${esc(m.note)}</span></span><button type="button" class="linkish" data-do="member">Member tools</button></li>`).join('')}</ul>` : '<p class="placeholder">Nobody is muted or suspended.</p>'}</section>` };
  }
  const outlaws = (list) => list.map((o) => `<li class="panel f-report" data-outlaw="${o.id}"><p><span class="k-kind">Outlaw</span><b>${esc(o.name)}</b>, ${esc(o.style)} from ${esc(o.home)}</p><p class="muted">Made by ${at(o.by.handle)}, ${when(o.updated)}. ${esc(o.note)}</p>
      <div class="f-body"><p><b>What they did:</b> ${esc(o.why)}</p><p><b>Bio:</b> ${esc(o.bio)}</p><p><b>Promo:</b> ${esc(o.promo)}</p></div><label class="field">If it’s a no, tell them why<input data-why maxlength="200"></label>
      <div class="f-send"><button type="button" class="btn" data-outlaw-do="up">Put it up</button><button type="button" class="btn ghost" data-outlaw-do="down">No</button><a href="/outlaw/wanted/${o.id}/">See the poster</a><span class="desk-msg" role="status"></span></div></li>`).join('');
  const five = (r) => `<h2>The Opening Five</h2><p>${r.judging ? (r.left ? `Pick the best stories. ${r.left} ${r.left === 1 ? 'seat' : 'seats'} left.` : 'All five seats are given out.') : 'Read the stories as they come in. You can pick winners once the contest closes.'}</p>${r.entries.length ? `<ul class="f-reports">${r.entries.map((o) => `<li class="panel f-report" data-handle="${esc(o.by.handle)}"><p>${o.given ? `${tag('Winner')} ` : ''}<b>${esc(o.name)}</b>, ${esc(o.style)} from ${esc(o.home)}. Made by ${at(o.by.handle)}</p><div class="f-body"><p><b>What they did:</b> ${esc(o.why)}</p><p><b>Bio:</b> ${esc(o.bio)}</p><p><b>Promo:</b> ${esc(o.promo)}</p></div>
      <div class="f-send">${o.given ? '<button type="button" class="btn ghost" data-five="take">Take it back</button>' : r.judging && r.left ? '<button type="button" class="btn" data-five="give">Give them a seat</button>' : ''}<a href="/outlaw/wanted/${o.id}/">See the poster</a><span class="desk-msg" role="status"></span></div></li>`).join('')}</ul>` : '<p class="placeholder">No stories yet.</p>'}`;
  /** The tournament: make the draw, run a match, read its story and post it. */
  function tourney(r) {
    const who = (s) => r.entrants.find((e) => e.seed === s)?.name ?? '', all = r.rounds.flatMap((x, i) => x.matches.map((m) => ({ ...m, r: i + 1, round: x.name }))), begun = all.some((m) => m.winner);
    const at_ = (m) => `data-r="${m.r}" data-s="${m.spot}"`, open = all.filter((m) => m.a && m.b && !m.posted), left = open.filter((m) => m.winner), ready = open.filter((m) => !m.winner);
    const drawing = `<section class="panel f-report"><p>${r.entrants.length ? 'The draw is made. You can draw again until the first match is run.' : 'The draw seeds our eight and picks up to eight members’ wrestlers at random. Our roster fills any spots left.'}</p><div class="f-send"><button type="button" class="btn${r.entrants.length ? ' ghost' : ''}" data-tn="draw"${r.entrants.length ? '' : ' data-sure="1"'}>${r.entrants.length ? 'Draw again' : 'Make the draw'}</button><span class="desk-msg" role="status"></span></div></section>`;
    return `<h2>OTW Heavyweight Title Tournament</h2><p>${r.champion ? `It’s over. ${esc(who(r.champion))} won the Territory Crown.` : 'Running a match locks the result. You can change the story, but not who won.'} <a href="/outlaw/tournament/">See the bracket</a></p>${begun ? '' : drawing}
      <ul class="f-reports">${left.map((m) => `<li class="panel f-report" ${at_(m)}><p>${tag('Only you can see this')} <b>${esc(who(m.winner))}</b> beat ${esc(who(m.winner === m.a ? m.b : m.a))}</p><p>${esc(m.round)}, ${m.minutes} minutes. The winner had a ${m.chance}% chance going in.</p><label class="field">The story<textarea class="t-area" data-story maxlength="900" rows="7">${esc(m.story)}</textarea></label>
        <div class="f-send"><button type="button" class="btn" data-tn="post">Post the result</button><button type="button" class="btn ghost" data-tn="write">Write it again</button><span class="desk-msg" role="status"></span></div></li>`).join('')}${ready.map((m) => `<li class="panel f-report" ${at_(m)}><p><b>${esc(who(m.a))}</b> against <b>${esc(who(m.b))}</b></p><p>${esc(m.round)}, seeds ${m.a} and ${m.b}</p><div class="f-send"><button type="button" class="btn" data-tn="run">Run the match</button><span class="desk-msg" role="status"></span></div></li>`).join('')}</ul>`;
  }
  /** The weekly shows: read the one that's waiting and post all of it at once. */
  function weekly(r) {
    const s = r.show, N = ['Monday Night Mayhem', 'Friday Frenzy', 'Saturday Morning Madness'], title = (x) => `${N[x.show]}, week ${x.week}`, head = '<h2>OTW Shows</h2>', see = ' <a href="/outlaw/shows/">See the shows page</a>';
    if (!s) return `${head}<p class="placeholder">${r.next ? `Nothing to post. Next is ${title(r.next)}${r.next.at ? `, ${new Date(r.next.at * 1000).toLocaleString([], { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''}. Your phone will tell you when it’s ready.` : 'The season is over. All eighteen shows are up.'}${see}</p>`;
    if (!s.ready) return `${head}<p class="placeholder">${title(s)} is being written. Look again in fifteen minutes.</p>`;
    return `<div data-show="${s.show}" data-week="${s.week}">${head}<p>${tag('Only you can see this')} <b>${title(s)}</b></p><p>The results are locked. Change any words you like, then post the whole show.${see}</p>
      <ul class="f-reports">${s.bouts.map((b, i) => { const tag = b.kind === 'tag', talk = b.kind === 'faceoff', team = (i) => (tag ? `${b.sides[i].name} and ${b.sides[i + 1].name}` : b.sides[i].name), w = team(talk ? 0 : b.winner), l = team(tag ? (b.winner ? 0 : 2) : b.winner === 1 ? 0 : 1); return `<li class="panel f-report" data-spot="${i}"><p><b>${esc(w)}</b> ${talk ? `and <b>${esc(l)}</b>, no match` : b.kind === 'royal' ? `won, and ${esc(l)} was the last one out` : `beat ${esc(l)}`}</p><p>${esc(b.type)}${b.cup ? `, ${esc(b.cup)} of the tournament` : b.title ? `, ${esc(b.title)}${b.prize === 'title' ? ', a new champion' : b.prize ? ', the champion keeps it' : ''}` : ''}, ${b.minutes} minutes.${talk ? '' : ` The winner${tag ? 's' : ''} had a ${b.chance}% chance going in.`}</p><label class="field">The story<textarea class="t-area" data-story maxlength="900" rows="7">${esc(b.story)}</textarea></label>
        <div class="f-send"><button type="button" class="btn ghost" data-sh="write">Write it again</button><span class="desk-msg" role="status"></span></div></li>`; }).join('')}</ul>
      <section><div class="f-send"><button type="button" class="btn" data-sh="post">Post the show</button><span class="desk-msg" role="status"></span></div></section></div>`;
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
    const card = (x) => `<li class="panel f-report" data-handle="${esc(x.handle)}"><p><span class="k-kind">Tryout</span></p><div class="f-about">${face({ avatar: x.avatar }, 56)}<div><p><b>${esc(x.display_name || x.handle)}</b> ${at(x.handle)}</p><p class="muted">${x.posts} ${x.posts === 1 ? 'post' : 'posts'}, joined ${when(x.created)}. Applied ${when(x.updated)}.</p></div></div>
      <dl class="s-app"><dt>Quiz score</dt><dd><b>${x.score}/10</b>, ${x.tries === 1 ? 'first try' : `try number ${x.tries}`}</dd><dt>Wants to be</dt><dd>${esc(x.roles.join(', '))}</dd><dt>In their words</dt><dd class="s-words">${esc(x.about)}</dd><dt>Work to show</dt><dd>${link(x.link)}</dd><dt>Time each week</dt><dd>${esc(x.hours)}</dd></dl>
      <div class="f-send"><button type="button" class="btn" data-tryout-do="offer">Offer a contract</button><button type="button" class="btn ghost" data-tryout-do="decline">Not this time</button><span class="desk-msg" role="status"></span></div></li>`;
    return { cards: r.waiting.map(card).join(''), team: r.team.length ? `<section><h2>Volunteers</h2><p class="b-lede">They passed the tryout. That gives nobody staff tools.</p><ul class="f-banned">${r.team.map((x) => `<li data-handle="${esc(x.handle)}"><span>${esc(x.display_name || x.handle)} (${at(x.handle)}) <span class="muted">${esc(x.roles.join(', '))}${x.state === 'offered' ? '. Hasn’t signed yet' : ''}</span></span><span><button type="button" class="linkish" data-tryout-do="drop">${x.state === 'offered' ? 'Take back the offer' : 'Take off the team'}</button> <span class="desk-msg" role="status"></span></span></li>`).join('')}</ul></section>` : '' };
  }
  const entry = (e) => `<li><span>${e.action.startsWith('ref-') ? 'The Ref' : at(e.actor)} ${WHAT[e.action] ?? esc(e.action)}${e.about && e.action !== 'switch' ? ` ${at(e.about)}` : ''}${e.thread ? ` (<a href="/forum/t/${e.thread}/${e.post ? `#p${e.post}` : ''}">see it</a>)` : ''}${e.detail ? `<span class="s-detail">${e.action === 'edit' ? 'It used to say: ' : ''}${esc(e.detail)}</span>` : ''}</span><span class="muted">${e.undo && e.about ? `<button type="button" class="b-btn" data-undo="${e.undo}" data-handle="${esc(e.about)}" data-post="${e.post ?? ''}">Undo</button> ` : ''}${when(e.created)}</span></li>`;
  const mine = (s) => `<section><h2>Your staff login</h2><p>Unlocked until ${new Date(s.until * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. ${s.codes} backup ${s.codes === 1 ? 'code' : 'codes'} left.${s.methods.length < 2 ? ' Add a second method so a lost phone can’t lock you out.' : ''}</p>
    <ul class="f-banned">${s.methods.map((m) => `<li><span>${esc(m.name)} <span class="muted">added ${day(m.created)}${m.last_used ? `, last used ${when(m.last_used)}` : ''}</span></span>${s.methods.length > 1 ? `<button type="button" class="linkish" data-remove="${esc(m.id)}">Remove</button>` : ''}</li>`).join('')}</ul>
    <div class="f-send">${canKey ? '<button type="button" class="btn ghost" data-me="key">Add a passkey</button>' : ''}<button type="button" class="btn ghost" data-me="app">Add an authenticator app</button><button type="button" class="btn ghost" data-me="codes">New backup codes</button><button type="button" class="btn ghost" data-me="lock">Lock staff tools</button></div>${MSG}</section>`;

  /* ---------- phone alerts, one browser at a time ---------- */
  const ALERTS = '/api/staff/alerts', canAlert = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const alertBox = `<section><h2>Phone alerts</h2><p>A pop-up on this device when a post or report needs somebody, at most once every ten minutes. Turn it on from each phone or computer you want it on.</p>
    ${canAlert ? '<div class="f-send" data-alerts><button type="button" class="btn" data-alert="on" hidden>Turn on alerts here</button><button type="button" class="btn ghost" data-alert="test" hidden>Send a test alert</button><button type="button" class="btn ghost" data-alert="off" hidden>Turn off here</button></div>' : '<p>This browser can’t show alerts. On an iPhone, add the site to your Home Screen first and open it from there.</p>'}<p role="status" data-alert-msg></p></section>`;
  const post = (body) => M.json(ALERTS, { method: 'POST', body: JSON.stringify(body) });
  const mySub = async () => (await navigator.serviceWorker.getRegistration('/forum/mod/'))?.pushManager.getSubscription();
  async function alertButtons(el) {
    const on = canAlert && Boolean(await mySub().catch(() => null)) && Notification.permission === 'granted';
    el.querySelectorAll('[data-alert]').forEach((b) => { b.hidden = (b.dataset.alert === 'on') === on; b.disabled = false; });
  }
  async function turnOn() {
    if (await Notification.requestPermission() !== 'granted') return 'Your browser is blocking alerts from this site. Allow notifications in its site settings, then try again.';
    const r = await M.json(ALERTS);
    if (!r.ok) return r.error || 'Try again.';
    const reg = await navigator.serviceWorker.register('/alerts.js', { scope: '/forum/mod/' });
    await new Promise((ok) => { const w = reg.installing ?? reg.waiting; if (reg.active || !w) ok(); else w.addEventListener('statechange', () => w.state === 'activated' && ok()); });
    const applicationServerKey = Uint8Array.from(atob(r.key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    let sub;
    try { sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey }); }
    catch { return navigator.brave ? 'Brave has push turned off. Open Brave’s settings, then Privacy and security, turn on “Use Google services for push messaging”, restart Brave and try again.' : 'Your browser couldn’t set up alerts. Try again, or use another browser.'; }
    const x = await post({ action: 'on', sub: sub.toJSON() });
    if (!x.ok) { await sub.unsubscribe(); return x.error || 'Try again.'; }
    return 'Alerts are on. Send a test to be sure.';
  }
  async function alertAct(el, what) {
    const msg = el.querySelector('[data-alert-msg]'); msg.textContent = 'One moment…';
    try {
      if (what === 'on') msg.textContent = await turnOn();
      else if (what === 'off') { const s = await mySub(); if (s) { await post({ action: 'off', endpoint: s.endpoint }); await s.unsubscribe(); } msg.textContent = 'Alerts are off on this device.'; }
      else { const x = await post({ action: 'test' }); msg.textContent = !x.ok ? x.error || 'Try again.' : x.sent ? 'Sent. It should show in a few seconds.' : `It didn’t go through. ${x.why}`; }
    } catch { msg.textContent = 'That didn’t work. Try again.'; }
    alertButtons(el);
  }

  /* ---------- the parts of the control page ---------- */
  const numbers = (n) => `<ul class="k-nums">${[[n.members, 'Members', `${n.members_day} new today`], [n.topics, 'Topics', 'on the forum'], [n.posts, 'Posts', `${n.posts_day} new today`], [n.votes, 'Dream votes', 'all rounds'], [n.tryouts, 'Tryouts', 'waiting'], [n.seats, 'Paid seats', 'right now']].map(([b, w, x]) => `<li><b>${b.toLocaleString()}</b><span>${w}</span><small>${x}</small></li>`).join('')}</ul>`;
  const SWITCH = {
    hold_first: ['Hold first posts', 'Each new member’s first post waits for you or a mod.'],
    signups: ['New sign-ups', 'New people can join with Google. Members can always sign in.', 'Really stop new sign-ups?'],
    posting: ['Posting', 'Turn it off in an emergency. Everyone can still read, and the staff can still post.', 'Really stop all posting?'],
  };
  const siteTools = (on) => `<ul class="k-list">${Object.entries(SWITCH).map(([k, [name, note, sure]]) => `<li><div><b>${name}</b><p data-note>${note}</p></div><button type="button" class="k-sw" role="switch" aria-checked="${on[k]}" aria-label="${name}" data-switch="${k}"${sure ? ` data-ask="${sure}"` : ''}><i></i><span>${on[k] ? 'On' : 'Off'}</span></button></li>`).join('')}
    <li><div><b>Dream match voting</b><p>Open the voting and see the draw on its own page.</p></div><a class="btn ghost" href="/dream/">Dream matches</a></li>
    <li><div><b>Pick’em results</b><p>After the show, tap who won on the pick’em page and the scores work themselves out.</p></div><a class="btn ghost" href="/pickem/">Pick’em</a></li></ul>${MSG}`;
  const people = (list, owner) => (list.length ? `<ul class="k-list">${list.map((m) => `<li data-handle="${esc(m.handle)}">${face({ avatar: m.avatar }, 44)}<div><b>${esc(m.name)}</b> ${at(m.handle)}<p>${ROLE[m.role] ?? 'Member'}. ${m.posts} ${m.posts === 1 ? 'post' : 'posts'}, joined ${when(m.created)}.${m.banned ? ' Suspended.' : m.muted_until > Date.now() / 1000 ? ' Muted.' : ''}</p></div><div class="f-send"><button type="button" class="btn ghost" data-do="member">Member tools</button>${owner && m.role === 'member' && !m.banned ? '<button type="button" class="btn ghost" data-do="promote">Promote</button>' : ''}</div></li>`).join('')}</ul>` : '<p class="placeholder">Nobody by that name.</p>');
  const memberTools = (list, owner) => `<form class="k-find" data-people><label class="field">Find a member<input type="search" name="q" maxlength="60" placeholder="Name or handle" autocapitalize="none"></label><button class="btn" type="submit">Find</button></form><h2>Members, newest first</h2><div data-found>${people(list, owner)}</div>`;
  const topicTools = () => `<form class="k-find" data-topics><label class="field">Find a topic<input type="search" name="q" maxlength="200" placeholder="Words from the title, or its link"></label><button class="btn" type="submit">Find</button><a class="btn ghost" href="/forum/new/">New topic</a></form><div data-topiclist><p class="placeholder">Find a topic to pin, lock, move or remove it.</p></div>`;
  let ROOMS = JSON.parse(document.getElementById('forumRooms')?.textContent || '[]');
  const topicRow = (t) => `<li data-thread="${t.id}"><div><b><a href="/forum/t/${t.id}/">${esc(t.title)}</a></b><p>${esc(ROOMS.find((x) => x.id === t.room)?.name ?? t.room)}. ${t.posts} ${t.posts === 1 ? 'post' : 'posts'}.${['pinned', 'locked', 'hidden'].filter((k) => t[k]).map((k) => ` ${tag({ pinned: 'Pinned', locked: 'Locked', hidden: 'Removed' }[k])}`).join('')}</p>
    ${t.match ? '' : `<label>Move to <select data-move><option value="">Pick a room</option>${ROOMS.filter((x) => x.id !== t.room && x.id !== 'matches').map((x) => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></label>`}<span class="desk-msg" role="status"></span></div>
    <div class="f-send">${[['pinned', 'Pin', 'Unpin'], ['locked', 'Lock', 'Unlock'], ['hidden', 'Remove', 'Put back']].map(([k, on, off]) => `<button type="button" class="btn ghost" data-set="${k}" data-to="${!t[k]}">${t[k] ? off : on}</button>`).join('')}</div></li>`;
  async function findTopics(el) {
    const box = el.querySelector('[data-topiclist]'), q = el.querySelector('[data-topics]').elements.q.value.trim();
    if (!q) return;
    const x = await M.json(`/api/staff/find?topics=${encodeURIComponent(q)}`);
    box.innerHTML = !x.ok ? problem(x) : x.topics.length ? `<ul class="k-list">${x.topics.map(topicRow).join('')}</ul>` : '<p class="placeholder">No topic like that.</p>';
    box.querySelectorAll('[data-move]').forEach((m) => m.addEventListener('change', async () => {
      const li = m.closest('li'), y = m.value ? await api(`/thread/${li.dataset.thread}`, 'PATCH', { room: m.value }) : null;
      if (y?.ok) li.outerHTML = topicRow(y.thread); else if (y) { const msg = li.querySelector('.desk-msg'); msg.className = 'desk-msg warn'; msg.textContent = y.error || 'Try again'; }
      if (y?.ok) findTopics(el);
    }));
  }
  /* The contact form's messages. Moderators get the forum's, the owner gets all of them. */
  const letter = (m, owner) => `<li data-mail="${m.id}"><div class="k-letter"><b>${esc(m.label)}</b> <span class="muted">from ${m.handle ? at(m.handle) : `${esc(m.name)}, not signed in`}, ${when(m.created)}</span>${m.email ? `<p><a href="mailto:${esc(encodeURIComponent(m.email).replace('%40', '@'))}?subject=${encodeURIComponent('Your message to The Workrate Report')}">${esc(m.email)}</a></p>` : ''}<p class="k-words">${esc(m.text)}</p>${m.reply ? `<p class="k-words"><b>Our answer:</b> ${esc(m.reply)}</p>` : ''}
    ${m.state === 'done' ? '' : m.handle ? '<label class="field">Your answer, sent to their page on the site<textarea rows="3" maxlength="2000" data-answer></textarea></label>' : owner ? '' : '<p>They weren’t signed in, so this needs an email. Pass it to Darkstar.</p>'}<span class="desk-msg" role="status"></span></div>
    <div class="f-send">${m.state === 'done' ? '<button type="button" class="btn ghost" data-mail-do="open">Put it back</button>' : `${m.handle ? '<button type="button" class="btn" data-mail-do="reply">Send answer</button>' : ''}<button type="button" class="btn ghost" data-mail-do="done">Done</button>${owner ? '' : '<button type="button" class="btn ghost" data-mail-do="pass">Pass to Darkstar</button>'}`}${owner ? '<button type="button" class="btn ghost" data-mail-do="delete">Delete</button>' : ''}</div></li>`;
  const mailbox = (list, owner) => `<div data-letters>${list.length ? `<ul class="k-list">${list.map((m) => letter(m, owner)).join('')}</ul>` : '<p class="placeholder">No new mail.</p>'}</div><button type="button" class="btn ghost" data-mail-old>Show finished mail</button>`;
  /* The Live tab asks again every 20 seconds, only while it's open and the page is in front. */
  const WARN = { flood: (w) => `${at(w.handle)} wrote ${w.n} posts in ten minutes.`, rush: (w) => `${w.n} posts in the last ten minutes.`, signups: (w) => `${w.n} people signed up in the last hour.`, hidden: (w) => `The Ref hid ${w.n} posts in the last hour.` };
  let ticking;
  async function live(el) {
    clearTimeout(ticking);
    const box = el.querySelector('[data-live]');
    if (!box?.isConnected || el.dataset.tab !== 't-live') return;
    // Never redraw under a button somebody is about to press.
    if (!document.hidden && !box.querySelector('[data-sure], button:focus-visible')) {
      const r = await M.json('/api/staff/watch');
      if (!box.isConnected || el.dataset.tab !== 't-live') return;
      if (r.locked) { desk(el); return; }
      if (r.ok) {
        const last = Number(box.dataset.last ?? Infinity), badge = el.querySelector('#t-needs em');
        box.dataset.last = r.posts[0]?.id ?? 0;
        const row = (p) => `<li class="${p.state === 'hidden' ? 'is-hidden' : ''}${p.id > last ? ' is-fresh' : ''}" data-handle="${esc(p.handle)}" data-post="${p.id}">${face({ avatar: p.avatar }, 44)}<div><b>${p.handle ? `<a href="/u/${encodeURIComponent(p.handle)}/">${esc(p.name)}</a>` : 'The Ref'}</b> in <a href="/forum/t/${p.thread}/#p${p.id}">${esc(p.title)}</a> <span class="muted">${when(p.created)}</span>${p.state === 'hidden' ? ` ${tag('Not showing')}` : ''}<p>${esc(p.text)}</p><span class="desk-msg" role="status"></span></div>
          <div class="f-send">${p.handle && p.role === 'member' ? `${p.state === 'ok' ? '<button type="button" class="btn ghost" data-do="hide">Remove</button>' : ''}<button type="button" class="btn ghost" data-do="member">Member tools</button>` : ''}</div></li>`;
        const others = r.online - r.here.length;
        box.innerHTML = `<p class="k-pulse"><b>Live</b> Checked at ${new Date(r.at * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}. ${r.hour} ${r.hour === 1 ? 'post' : 'posts'} and ${r.signups} ${r.signups === 1 ? 'sign-up' : 'sign-ups'} in the last hour.</p>
          <div role="status">${r.warnings.map((w) => `<p class="k-warn"><b>Heads up.</b> ${WARN[w.kind](w)}</p>`).join('')}</div>
          <p>${r.online ? `Here now: ${r.here.map((m) => at(m.handle)).join(', ')}${others ? `${r.here.length ? ' and ' : ''}${others} with a private profile` : ''}.` : 'No members here right now.'}</p>
          <h2>Newest posts</h2>${r.posts.length ? `<ul class="k-list k-live">${r.posts.map(row).join('')}</ul>` : '<p class="placeholder">No posts yet.</p>'}`;
        const n = r.waiting + el.querySelectorAll('#k-needs :is([data-tryout-do=offer], [data-room-do=yes])').length;
        if (badge && Number(badge.textContent) !== n) { badge.textContent = n; badge.hidden = !n; el.dataset.stale = '1'; }
      }
    }
    ticking = setTimeout(() => live(el), 20000);
  }
  /** Site updates waiting on GitHub, the bots' included. Public list, so no key is needed. */
  async function updates(box) {
    const list = await fetch('https://api.github.com/repos/cybercoretech/workratereport/pulls?state=open&per_page=20').then((x) => (x.ok ? x.json() : null), () => null);
    if (!list?.length) return;
    box.innerHTML = `<h2>Site updates to merge</h2><ul class="k-list">${list.map((p) => `<li><div><b>${esc(p.title)}</b><p>Number ${Number(p.number)}, opened ${when(Date.parse(p.created_at) / 1000)}.</p></div><a class="btn ghost" href="https://github.com/cybercoretech/workratereport/pull/${Number(p.number)}" target="_blank" rel="noopener">Open on GitHub</a></li>`).join('')}</ul>`;
  }

  async function desk(el) {
    const r = await api('/mod');
    if (r.locked || !M.me) { el.innerHTML = `<p>${M.me ? 'Your staff tools are locked.' : 'This page is for the staff.'}</p><button type="button" class="btn" data-staff-link>Staff login</button>`; login(); return; }
    if (!r.ok) { el.innerHTML = problem(r); return; }
    const owner = r.role === 'admin', [t, l, s, tr, c, rm, found, ml, ol, fv, tn, sh] = await Promise.all([owner ? M.json('/api/staff/team') : null, r.role === 'moderator' ? null : M.json('/api/staff/log'), M.json('/api/staff'), owner ? M.json('/api/staff/tryouts') : null, owner ? M.json('/api/staff/control') : null, api('/rooms?manage=1'), M.json('/api/staff/find?members='), M.json('/api/staff/mail'), M.json('/api/outlaw?waiting=1'), owner ? M.json('/api/staff/five') : null, owner ? M.json('/api/tournament?desk=1') : null, owner ? M.json('/api/shows?desk=1') : null]), again = () => desk(el);
    if (rm.ok) ROOMS = rm.rooms;
    const rep = reports(r), tries = tr?.ok ? tryouts(tr) : { cards: '', team: '' }, count = r.reports.length + (tr?.waiting?.length ?? 0) + (rm.asked?.length ?? 0) + (ol.waiting?.length ?? 0);
    const tabs = [
      ['needs', `Needs you <em${count ? '' : ' hidden'}>${count}</em>`, `<ul class="f-reports">${rep.cards}${window.WRRooms.asked(rm)}${outlaws(ol.waiting ?? [])}${tries.cards}</ul><p class="k-done"${count ? ' hidden' : ''}>All caught up. Nothing needs you.</p>${owner ? '<div data-updates></div>' : ''}`],
      ...(ml?.ok ? [['mail', `Mail <em${ml.mail.length ? '' : ' hidden'}>${ml.mail.length}</em>`, mailbox(ml.mail, owner)]] : []),
      ...(fv?.ok ? [['five', 'Opening Five', five(fv)]] : []),
      ...(sh?.ok ? [['weekly', `OTW Shows <em${sh.show?.ready ? '' : ' hidden'}>1</em>`, weekly(sh)]] : []),
      ...(tn?.ok ? [['tourney', 'OTW Tournament', tourney(tn)]] : []),
      ['live', 'Live', '<div data-live><p class="placeholder">Looking…</p></div>'],
      ['forum', 'Forum', topicTools()],
      ...(rm.asked ? [['rooms', 'Rooms', window.WRRooms.panel(rm)]] : []),
      ['members', 'Members', `${memberTools(found?.members ?? [], owner)}${rep.held}${t?.ok ? team(t) : ''}${tries.team}`],
      ...(c?.ok ? [['site', 'Site switches', siteTools(c.switches)]] : []),
      ...(l?.ok ? [['history', 'History', `${l.entries.length ? `<ul class="s-log">${l.entries.map(entry).join('')}</ul>${l.more ? '<button type="button" class="btn ghost" data-more>Show older</button>' : ''}` : '<p class="placeholder">Nothing yet.</p>'}${MSG}`]] : []),
      ...(s.ok ? [['login', 'Alerts and login', alertBox + mine(s)]] : []),
    ];
    if (owner) document.querySelector('.b-page h1').textContent = 'Control page';
    el.innerHTML = `${c?.ok ? numbers(c.numbers) : ''}${owner ? '<p class="p-more"><a href="/style/">Style page</a></p>' : ''}<div class="k-tabs" role="tablist" aria-label="${owner ? 'Control page' : 'Staff desk'}">${tabs.map(([id, name]) => `<button type="button" role="tab" id="t-${id}" aria-controls="k-${id}">${name}</button>`).join('')}</div>${tabs.map(([id, , html]) => `<div role="tabpanel" class="k-panel" id="k-${id}" aria-labelledby="t-${id}">${html}</div>`).join('')}`;
    const buttons = [...el.querySelectorAll('[role=tab]')], show = (b) => { buttons.forEach((x) => { const on = x === b; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; el.querySelector(`#${x.getAttribute('aria-controls')}`).hidden = !on; }); el.dataset.tab = b.id; if (b.id === 't-live') live(el); };
    buttons.forEach((b, i) => { b.addEventListener('click', () => { show(b); if (b.id === 't-needs' && el.dataset.stale) { delete el.dataset.stale; again(); } }); b.addEventListener('keydown', (ev) => { const by = { ArrowRight: 1, ArrowLeft: -1 }[ev.key]; if (by) { const n = buttons[(i + by + buttons.length) % buttons.length]; show(n); n.focus(); } }); });
    show(buttons.find((b) => b.id === el.dataset.tab) ?? buttons[0]);
    alertButtons(el);
    if (owner) updates(el.querySelector('[data-updates]'));
    el.querySelector('[data-topics]').addEventListener('submit', (ev) => { ev.preventDefault(); findTopics(el); });
    el.querySelector('[data-people]').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const x = await M.json(`/api/staff/find?members=${encodeURIComponent(ev.target.elements.q.value.trim())}`);
      el.querySelector('[data-found]').innerHTML = x.ok ? people(x.members, owner) : problem(x);
    });

    el.onclick = async (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      const li = b.closest('li'), d = b.dataset, msg = (b.closest('li, section') ?? el).querySelector('.desk-msg');
      const sure = (word) => { if (d.sure) return true; d.sure = '1'; b.textContent = word; return false; };
      const run = async (job) => { b.disabled = true; const x = await job(); if (x.ok) return x; b.disabled = false; if (msg) { msg.className = 'desk-msg warn'; msg.textContent = x.error || 'Try again'; } return null; };
      if (d.alert) { b.disabled = true; alertAct(el, d.alert); return; }
      if ('mailOld' in d) { const x = await M.json('/api/staff/mail?done=1'); if (x.ok) { b.remove(); el.querySelector('[data-letters]').insertAdjacentHTML('beforeend', `<h2>Finished</h2>${x.mail.length ? `<ul class="k-list">${x.mail.map((m) => letter(m, owner)).join('')}</ul>` : '<p class="placeholder">Nothing yet.</p>'}`); } return; }
      if (d.mailDo) {
        if (d.mailDo === 'delete' && !sure('Really delete it?')) return;
        if (await run(() => M.json('/api/staff/mail', { method: 'POST', body: JSON.stringify({ action: d.mailDo, id: Number(li.dataset.mail), text: li.querySelector('[data-answer]')?.value }) }))) again();
        return;
      }
      if (d.five) { if (sure(d.five === 'give' ? 'Really give it to them?' : 'Really take it back?') && await run(() => M.json('/api/staff/five', { method: 'POST', body: JSON.stringify({ action: d.five, handle: li.dataset.handle }) }))) again(); return; }
      if (d.sh) {
        const box = b.closest('[data-show]'), words = [...box.querySelectorAll('[data-story]')], about = { action: d.sh, week: Number(box.dataset.week), show: Number(box.dataset.show) }, send = (more) => run(() => M.json('/api/shows', { method: 'POST', body: JSON.stringify({ ...about, ...more }) }).catch(() => ({ error: 'No connection. Try again.' })));
        if (d.sh === 'post') { if (await send({ stories: words.map((w) => w.value) })) again(); return; }
        msg.className = 'desk-msg'; msg.textContent = 'Writing the story…';
        const x = await send({ spot: Number(li.dataset.spot) }); // only this story changes, so the words typed in the others stay
        if (x) { li.querySelector('[data-story]').value = x.story; msg.textContent = 'Here’s another one.'; b.disabled = false; }
        return;
      }
      if (d.tn) {
        if (d.tn === 'draw' && !sure('Really draw again?')) return;
        if (msg && (d.tn === 'run' || d.tn === 'write')) { msg.className = 'desk-msg'; msg.textContent = 'Writing the story…'; }
        if (await run(() => M.json('/api/tournament', { method: 'POST', body: JSON.stringify({ action: d.tn, round: Number(li?.dataset.r), spot: Number(li?.dataset.s), story: li?.querySelector('[data-story]')?.value }) }).catch(() => ({ error: 'No connection. Try again.' })))) again();
        return;
      }
      if (d.outlawDo) { if (await run(() => M.json('/api/outlaw', { method: 'POST', body: JSON.stringify({ action: d.outlawDo, id: Number(li.dataset.outlaw), note: li.querySelector('[data-why]').value }) }))) again(); return; }
      if (d.roomDo) {
        if (d.roomDo === 'add' || d.roomDo === 'edit') { window.WRRooms.form(rm, rm.rooms.find((x) => x.id === li?.dataset.room), again); return; }
        if ((d.roomDo === 'close' && !sure('Really close it?')) || (d.roomDo === 'no' && !sure('Really say no?'))) return;
        if (await run(() => api('/rooms', 'POST', { action: d.roomDo, id: li.dataset.room }))) again();
        return;
      }
      if (d.do === 'member') member(li.dataset.handle, again);
      else if (d.do === 'promote') { const f = el.querySelector('[data-add]'); f.elements.handle.value = li.dataset.handle; f.scrollIntoView({ block: 'center' }); f.elements.role.focus(); }
      else if (d.do === 'greet') { const go = li.querySelector('.f-about p a[href*="/forum/t/"]').href; if (await run(() => api(`/post/${li.dataset.post}`, 'PATCH', { state: 'ok' }))) location.href = go; }
      else if (d.set) { const t = await run(() => api(`/thread/${li.dataset.thread}`, 'PATCH', { [d.set]: d.to === 'true' })); if (t) findTopics(el); }
      else if (d.undo) { if (sure('Really undo it?') && await run(() => (d.undo === 'restore' ? api(`/post/${d.post}`, 'PATCH', { state: 'ok' }) : api('/mod', 'POST', { action: d.undo, handle: d.handle })))) again(); }
      else if (d.switch) {
        const on = b.getAttribute('aria-checked') !== 'true', note = li.querySelector('[data-note]');
        if (!on && d.ask && !d.sure) { d.sure = '1'; note.innerHTML = `<b>${d.ask}</b> Press it again to be sure.`; return; }
        if (await run(() => M.json('/api/staff/control', { method: 'POST', body: JSON.stringify({ action: 'switch', name: d.switch, on }) }))) again();
      }
      else if (d.do === 'hide') { if (await run(() => api(`/post/${li.dataset.post}`, 'PATCH', { state: 'hidden' }))) b.textContent = 'Removed'; }
      else if (d.do === 'restore') { if (await run(() => api(`/post/${li.dataset.post}`, 'PATCH', { state: 'ok' }))) again(); }
      else if (d.do === 'pictures') { if (await run(() => api('/mod', 'POST', { action: 'pictures', post: li.dataset.post }))) again(); }
      else if (d.do === 'resolve') { if ((b.textContent !== 'No' && !d.sure || sure('Really say no?')) && await run(() => api('/mod', 'POST', { action: 'resolve', report: li.dataset.id }))) again(); }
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
  }

  /* ---------- messages from the staff ---------- */
  function notices(me) {
    const page = document.querySelector('.b-page');
    if (!page || !me) return;
    const box = me.notices ?? [];
    if (!box.length && !me.muted_until) return;
    page.insertAdjacentHTML('afterbegin', `<section class="s-notices" aria-label="Messages from the staff">${me.muted_until ? `<p><b>You’re muted until ${day(me.muted_until)}.</b> You can read, but not post.</p>` : ''}
      ${box.map((n) => `<div data-notice="${n.id}">${n.kind === 'ref' ? '<img class="s-refface" src="/avatars/the-ref.webp" alt="" width="56" height="56">' : n.kind.startsWith('sal') ? '<img class="s-refface" src="/avatars/sal.webp" alt="" width="56" height="56">' : ''}<p><b>${{ warn: 'A warning from the staff', mute: 'The staff muted you', role: 'Welcome to the staff', belt: 'You won a title', mail: 'An answer to your message', ref: 'The Ref hid a post of yours', 'ref-back': 'Your post is back', first: 'Your first post is up', 'first-no': 'Your first post wasn’t approved', care: 'Are you OK?', tryout: 'News from the tryouts', outlaw: 'About your outlaw', sal: 'Sal Marchetti has news about your offers', 'sal-open': 'Sal Marchetti is taking offers', room: 'About the room you suggested' }[n.kind] ?? 'From the staff'}</b><br>${esc(n.text)}${n.kind === 'tryout' ? ` <a href="${me.role === 'admin' ? '/forum/mod/#tryouts' : '/join/'}">See it</a>` : n.kind.startsWith('sal') ? ' <a href="/outlaw/contracts/">See the contracts</a>' : ''}</p><button type="button" class="b-btn">I’ve read this</button></div>`).join('')}</section>`);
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
    if (me && 'unlocked' in me) links.forEach((a) => { a.hidden = false; a.textContent = !me.unlocked ? 'Staff login' : me.role === 'admin' ? 'Control page' : 'Staff desk'; });
    notices(me);
  });
  window.WRStaff = { login, member, desk };
})();
