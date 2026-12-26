/* The Workrate Report: the owner's switch, loaded by member.js for the owner only.
 * Post as a WRW character, or see the site as a visitor, member or moderator.
 * The server decides everything: this only shows where the switch is and moves it (/api/staff/switch).
 */
(() => {
  const M = window.WRMember, s = M.switch;
  if (!s) return;
  const { esc, avatar } = M, VIEW = { visitor: 'a visitor', member: 'a member', moderator: 'a moderator' };
  const played = s.characters.find((c) => c.handle === s.now), viewing = VIEW[s.now];
  const face = (a) => `<img src="${avatar(a)}" alt="" width="28" height="28">`;
  const pick = (as, label, pic = '') => `<button type="button" data-as="${esc(as)}" aria-pressed="${as === s.now}">${pic}${esc(label)}</button>`;
  const el = document.createElement('aside');
  el.className = `o-switch${s.now === 'self' ? '' : ' is-on'}`; el.setAttribute('aria-label', 'Owner’s switch');
  el.innerHTML = `<details><summary>${face((played ?? s.self).avatar)}<span>${viewing ? `Viewing as ${viewing}` : played ? `Posting as ${esc(played.name)}` : 'Switch'}</span></summary>
    <div class="o-menu"><p>Post as</p><div>${pick('self', s.self.name, face(s.self.avatar))}${s.characters.map((c) => pick(c.handle, c.name, face(c.avatar))).join('')}</div>
      <p>View as</p><div>${pick('visitor', 'Visitor')}${pick('member', 'Member')}${pick('moderator', 'Moderator')}</div>
      <p class="o-msg" role="status" aria-live="polite">${s.unlocked ? '' : 'Unlock your staff tools to switch. <a href="/forum/mod/">Staff login</a>'}</p></div></details>
    ${s.now === 'self' ? '' : `<button type="button" class="o-back" data-as="self">Back to ${esc(s.self.name)}</button>`}`;
  el.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-as]');
    if (!b || b.dataset.as === s.now) return;
    b.disabled = true;
    const r = await M.json('/api/staff/switch', { method: 'POST', body: JSON.stringify({ as: b.dataset.as }) }).catch(() => ({}));
    if (r.ok) { location.reload(); return; }
    b.disabled = false; el.querySelector('details').open = true;
    el.querySelector('.o-msg').innerHTML = r.locked ? 'Unlock your staff tools first. <a href="/forum/mod/">Staff login</a>' : esc(r.error || 'That didn’t work. Try again.');
  });
  addEventListener('keydown', (ev) => { const d = el.querySelector('details'); if (ev.key === 'Escape' && d.open) { d.open = false; d.querySelector('summary').focus(); } });
  document.body.append(el);
})();
