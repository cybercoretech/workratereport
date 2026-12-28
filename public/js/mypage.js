/* /account/: the editor for your own page (banner, top five, Mount Rushmore, pinned post). Talks to /api/profile. */
(() => {
  const { json, esc, ready } = window.WRMember, $ = (s) => document.querySelector(s), f = $('#pageForm');
  if (!f) return;
  const from = { front: 'Front Row seat', belt: 'Belt holders' };
  ready.then(async (me) => {
    if (!me) return;
    const [r, shelf] = await Promise.all([json('/api/profile'), fetch('/data/profile.json').then((x) => x.json()).catch(() => null)]);
    if (!r.ok || !shelf) return;
    f.hidden = false;
    $('#banners').innerHTML = r.banners.map((b) => `<label${b.open ? '' : ' class="is-shut"'}><input type="radio" name="banner" value="${esc(b.id)}"${b.open ? '' : ' disabled'}${b.id === r.page.banner && b.open ? ' checked' : ''}><img src="${esc(b.art)}" alt="" width="1400" height="500" loading="lazy"><span>${esc(b.name)}</span>${b.open ? '' : `<small>${b.needs ? from[b.needs] : `${b.posts} posts`}</small>`}</label>`).join('');
    if (!f.querySelector('[name=banner]:checked')) f.querySelector('[name=banner]:not(:disabled)').checked = true;

    // People type or pick a name; each name leads back to its id.
    const lists = { top: new Map(), faces: new Map() };
    for (const [id, m] of Object.entries(shelf.matches)) { const n = `${m.title}, ${m.event}`; lists.top.set(lists.top.has(n) ? `${n} (${m.year})` : n, id); }
    for (const [id, n] of Object.entries(shelf.faces)) lists.faces.set(n, id);
    const named = (k, id) => [...lists[k]].find(([, x]) => x === id)?.[0] ?? '';
    const fill = (el, list) => { el.innerHTML = [...list.keys()].map((n) => `<option value="${esc(n)}"></option>`).join(''); };
    fill($('#matchList'), lists.top); fill($('#faceList'), lists.faces);
    const slots = (k, n, what, list, off) => Array.from({ length: n }, (_, i) => `<label><b>${i + 1}</b><input name="${k}" list="${list}" value="${esc(named(k, r.page[k][i]))}" autocomplete="off" aria-label="${what} ${i + 1}" placeholder="Start typing a name"${off ? ' disabled' : ''}></label>`).join('');
    $('#topFive').innerHTML = slots('top', 5, 'Match', 'matchList');
    $('#fourFaces').innerHTML = slots('faces', 4, 'Face', 'faceList', !r.can.faces);
    const need = (n) => `Opens at ${n} posts. You have ${r.count.toLocaleString()}.`;
    if (!r.can.faces) $('#facesHint').textContent = need(r.needs.faces);
    const pin = f.elements.pinned;
    pin.innerHTML += r.posts.map((p) => `<option value="${p.id}">${esc(p.title)}: ${esc(p.text.slice(0, 60))}</option>`).join('');
    if (r.can.pin) pin.value = r.posts.some((p) => p.id === r.page.pinned) ? r.page.pinned : ''; else { pin.disabled = true; $('#pinHint').textContent = need(r.needs.pin); }
    if (location.hash === '#page') $('#page').scrollIntoView();

    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const msg = $('#pageMsg'), say = (t, c = '') => { msg.className = `desk-msg ${c}`; msg.textContent = t; };
      const read = (k) => [...f.querySelectorAll(`[name=${k}]:not(:disabled)`)].filter((i) => i.value.trim()).map((i) => ({ i, id: lists[k].get(i.value.trim()) }));
      const top = read('top'), faces = read('faces'), lost = [...top, ...faces].find((x) => !x.id);
      if (lost) { say(`“${lost.i.value.trim()}” isn’t on the site. Pick a name from the list.`, 'warn'); lost.i.focus(); return; }
      say('Saving…');
      const x = await json('/api/profile', { method: 'PUT', body: JSON.stringify({ banner: f.querySelector('[name=banner]:checked').value, top: top.map((y) => y.id), faces: faces.map((y) => y.id), pinned: r.can.pin && pin.value ? Number(pin.value) : null }) }).catch(() => ({}));
      if (x.ok) say('Saved. Your page is up to date.', 'ok'); else say(x.errors?.join('. ') || x.error || 'That didn’t go through. Try again.', 'warn');
    });
  });
})();
