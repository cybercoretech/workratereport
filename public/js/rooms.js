/* The Workrate Report: adding and running forum rooms.
 * - "Add a room" at the bottom of the New topic list, for those whose rank allows it
 * - The form that opens, suggests or changes a room
 * - The control page's suggestions and Rooms tab
 * Uses window.WRForum. Talks to /api/forum/rooms; the server decides who may do what.
 */
(() => {
  const { api, esc, onSend, say, when } = window.WRForum;
  const starts = (min, ranks) => { const r = ranks?.find((x) => x.posts === min); return min ? `${r ? `${r.name}, ` : ''}${min.toLocaleString()} posts` : 'Everyone'; };

  /** The room form. `room` is the one being changed; without it, this makes a new one. */
  function form(r, room, done) {
    const ask = r.may === 'ask', d = document.createElement('dialog'), title = room ? 'Change this room' : ask ? 'Suggest a room' : 'Add a room';
    d.className = 'f-dialog'; d.setAttribute('aria-label', title);
    const opt = (v, words, on) => `<option value="${esc(v)}"${on ? ' selected' : ''}>${esc(words)}</option>`;
    d.innerHTML = `<form class="f-write" novalidate><h2>${title}</h2>${ask ? '<p>Darkstar or the SuperMod reads every suggestion. You’ll get a message when there’s an answer.</p>' : ''}
      <label class="field">Name<input name="name" maxlength="40" required autocomplete="off" value="${esc(room?.name ?? '')}"></label>
      <label class="field">What’s it for?<input name="note" maxlength="90" required autocomplete="off" placeholder="One short line" value="${esc(room?.note ?? '')}"></label>
      <label class="field">Part of the forum<select name="group">${r.groups.map((g) => opt(g, g, g === room?.group)).join('')}</select></label>
      ${ask ? '' : `<label class="field">Who can start topics<select name="min">${r.ranks.map((x) => opt(x.posts, x.posts ? `${x.name} and up (${x.posts.toLocaleString()} posts)` : 'Everyone', x.posts === (room?.min ?? 0))).join('')}</select></label>`}
      <fieldset class="r-icons"><legend>Picture</legend>${r.icons.map((i, n) => `<label><input type="radio" name="icon" value="${i}"${(room ? i === room.icon : !n) ? ' checked' : ''}><img src="/avatars/${i}.webp" alt="${i === 'otw' ? 'OTW' : i}" width="52" height="52" loading="lazy"></label>`).join('')}</fieldset>
      <div class="f-send"><button class="btn" type="submit">${room ? 'Save' : ask ? 'Send suggestion' : 'Open the room'}</button><button class="btn ghost" type="button" data-close>Cancel</button><p class="desk-msg" role="status" aria-live="polite"></p></div></form>`;
    document.body.append(d);
    d.addEventListener('close', () => d.remove());
    d.addEventListener('click', (ev) => { if (ev.target.closest('[data-close]')) d.close(); });
    const f = d.querySelector('form'), e = f.elements;
    onSend(f, async () => {
      const x = await api('/rooms', 'POST', { action: room ? 'edit' : 'add', id: room?.id, name: e.name.value, note: e.note.value, group: e.group.value, icon: e.icon.value, min: Number(e.min?.value ?? 0) });
      if (!x.ok) return x;
      if (x.room?.state === 'asked') {
        d.innerHTML = `<h2>Suggestion sent</h2><p>Thanks. We’ll send you a message about “${esc(x.room.name)}” either way.</p><button class="btn" type="button" data-close>Close</button>`;
        d.querySelector('button').focus();
      } else d.close();
      done?.(x.room);
      return x;
    }, 'Saving…');
    d.showModal(); e.name.focus();
  }

  /** Fills the New topic list with today's rooms, and "Add a room" for those who may. */
  async function choose(select, want) {
    const r = await api('/rooms');
    if (!r.ok) { if (want && [...select.options].some((o) => o.value === want)) select.value = want; return; }
    const ADD = '+', draw = (pick) => {
      select.innerHTML = r.rooms.filter((x) => x.id !== 'matches').map((x) => `<option value="${esc(x.id)}">${esc(x.name)}${x.min ? ` (${x.min.toLocaleString()} posts to start a topic)` : ''}</option>`).join('')
        + (r.may ? `<option value="${ADD}">${r.may === 'ask' ? 'Suggest a room…' : 'Add a room…'}</option>` : '');
      if (pick && pick !== ADD && [...select.options].some((o) => o.value === pick)) select.value = pick;
    };
    draw(want);
    let last = select.value;
    select.addEventListener('change', () => {
      if (select.value !== ADD) { last = select.value; return; }
      select.value = last;
      if (r.may === 'locked') { window.WRStaff.login(); return; }
      form(r, null, (room) => { if (room.state === 'open') { r.rooms.push(room); draw(room.id); last = room.id; say(select.form, `${room.name} is open. This will be its first topic.`, false); } });
    });
  }

  /* ---------- the control page ---------- */
  const pic = (x) => `<img class="f-face" src="/avatars/${esc(x.icon)}.webp" alt="" width="44" height="44">`;
  const b = (act, words, ghost = true) => `<button type="button" class="btn${ghost ? ' ghost' : ''}" data-room-do="${act}">${words}</button>`;
  const asked = (r) => (r.asked ?? []).map((x) => `<li class="panel f-report" data-room="${esc(x.id)}"><p><span class="k-kind">New room</span><b>${esc(x.name)}</b></p><div class="f-about">${pic(x)}<div><p>${esc(x.note)}. In ${esc(x.group)}.</p>
    <p class="muted">${x.by ? `Suggested by <a href="/u/${encodeURIComponent(x.by.handle)}/">${esc(x.by.name)}</a>` : 'Suggested by a former member'}, ${when(x.created)}</p></div></div><div class="f-send">${b('yes', 'Open it', false)}${b('no', 'No')}<span class="desk-msg" role="status"></span></div></li>`).join('');
  function panel(r) {
    const row = (x, i, list) => `<li data-room="${esc(x.id)}">${pic(x)}<div><b><a href="/forum/r/${esc(x.id)}/">${esc(x.name)}</a></b><p>${esc(x.note)}. Topics by: ${starts(x.min, r.ranks)}.</p></div>${r.owner ? `<div class="f-send">${i ? b('up', 'Up') : ''}${i < list.length - 1 ? b('down', 'Down') : ''}${b('edit', 'Change')}${r.fixed.includes(x.id) ? '' : b('close', 'Close')}<span class="desk-msg" role="status"></span></div>` : ''}</li>`;
    return `<p class="f-send">${b('add', 'Add a room', false)}</p>${r.groups.map((g) => { const list = r.rooms.filter((x) => x.group === g); return `<h2>${esc(g)}</h2><ul class="k-list">${list.map(row).join('')}</ul>`; }).join('')}
      ${r.closed.length ? `<h2>Closed</h2><ul class="k-list">${r.closed.map((x) => `<li data-room="${esc(x.id)}">${pic(x)}<div><b><a href="/forum/r/${esc(x.id)}/">${esc(x.name)}</a></b><p>Off the lists. Its topics are still there.</p></div>${r.owner ? `<div class="f-send">${b('open', 'Reopen')}<span class="desk-msg" role="status"></span></div>` : ''}</li>`).join('')}</ul>` : ''}`;
  }
  window.WRRooms = { form, choose, asked, panel };
})();
