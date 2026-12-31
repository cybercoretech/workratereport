/* /account/: sign-in screen or profile editor (uses window.WRMember from member.js). */
(() => {
  const $ = (s) => document.querySelector(s);
  const params = new URLSearchParams(location.search);
  const ret = params.get('return');
  if (ret && /^\/(?!\/)/.test(ret)) $('#googleBtn').href = `/api/auth/google?return=${encodeURIComponent(ret)}`;
  window.WRMember.ready.then(async (me) => {
    if (!me) {
      $('#signedOut').hidden = false;
      const r = await WRMember.json('/api/me');
      if (!r.google) {
        $('#googleBtn').hidden = true; $('#googleOff').hidden = false;
      }
      return;
    }
    $('#signedIn').hidden = false;
    if (params.get('welcome')) $('#welcome').hidden = false;
    const f = $('#profileForm');
    const fill = (m) => {
      for (const k of ['handle', 'display_name', 'bio', 'favorite_era', 'favorite_promotion', 'favorite_wrestler', 'signature']) f.elements[k].value = m[k] ?? '';
      f.elements.watching_since.value = m.watching_since ?? '';
      [...f.querySelectorAll('input[name=avatar]')].forEach((r) => { r.checked = `preset:${r.value}` === m.avatar; });
      [...f.querySelectorAll('input[name=visibility]')].forEach((r) => { r.checked = r.value === (m.visibility || 'public'); });
      const own = $('#ownAvatar'), mine = /^upload:/.test(m.avatar);
      own.hidden = !mine;
      if (mine) { own.querySelector('input').value = m.avatar; own.querySelector('img').src = WRMember.avatar(m.avatar); own.querySelector('input').checked = true; }
      $('#acctName').textContent = m.display_name;
      $('#viewProfile').href = `/u/${encodeURIComponent(m.handle)}/`;
    };
    fill(me);
    $('#beltAvatar').hidden = me.role !== 'admin'; // the belt says Darkstar on it
    if (me.front) { for (const i of document.querySelectorAll('#frontPick input')) i.disabled = false; $('#frontNote').textContent = me.week ? 'Free for everyone this week, through January 7:' : 'From your Front Row seat:'; }
    const headerFace = (m) => {
      const slot = document.querySelector('[data-account] .account-btn');
      if (slot) slot.innerHTML = `<img src="${WRMember.avatar(m.avatar)}" alt="" width="30" height="30" /><span>${WRMember.esc(m.display_name)}</span>`;
    };

    /* Your own picture: cropped to 256 × 256 here, so the original never leaves the device. */
    const canvas = $('#avatarCrop canvas'), pos = $('#avatarPos'), note = (t, c = '') => { $('#avatarMsg').className = `desk-msg ${c}`; $('#avatarMsg').textContent = t; };
    let pic = null;
    const draw = () => {
      const side = Math.min(pic.width, pic.height), k = pos.value / 100, g = canvas.getContext('2d');
      g.fillStyle = '#17151b'; g.fillRect(0, 0, 256, 256);
      g.imageSmoothingQuality = 'high';
      g.drawImage(pic, (pic.width - side) * k, (pic.height - side) * k, side, side, 0, 0, 256, 256);
    };
    $('#avatarFile').addEventListener('change', async (ev) => {
      const file = ev.target.files[0];
      ev.target.value = '';
      if (!file) return;
      note('');
      if (file.size > 20e6) { note('That file is over 20 MB. Pick a smaller one.', 'warn'); return; }
      try { pic = await createImageBitmap(file); } catch { note('Your browser can’t open that picture. Try a JPEG or PNG.', 'warn'); return; }
      pos.value = pic.height > pic.width ? 25 : 50;
      $('#avatarPosLabel').hidden = Math.abs(pic.width - pic.height) < 4;
      draw(); $('#avatarCrop').hidden = false;
    });
    pos.addEventListener('input', draw);
    $('#avatarSave').addEventListener('click', async (ev) => {
      ev.target.disabled = true; note('Saving…');
      const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.86));
      const r = await WRMember.json('/api/avatar', { method: 'PUT', body: blob, headers: { 'content-type': 'image/jpeg' } }).catch(() => ({}));
      ev.target.disabled = false;
      if (!r.ok) { note(r.error || 'That didn’t go through. Try again.', 'warn'); return; }
      const own = $('#ownAvatar'); own.hidden = false;
      own.querySelector('input').value = r.avatar; own.querySelector('input').checked = true; own.querySelector('img').src = WRMember.avatar(r.avatar);
      headerFace({ display_name: $('#acctName').textContent, avatar: r.avatar });
      $('#avatarCrop').hidden = true; note('Your new avatar is live.', 'ok');
    });
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const msg = $('#profileMsg');
      msg.className = 'desk-msg'; msg.textContent = 'Saving…';
      const body = {
        handle: f.elements.handle.value, display_name: f.elements.display_name.value, signature: f.elements.signature.value, bio: f.elements.bio.value,
        favorite_era: f.elements.favorite_era.value, favorite_promotion: f.elements.favorite_promotion.value, favorite_wrestler: f.elements.favorite_wrestler.value,
        watching_since: f.elements.watching_since.value, avatar: f.querySelector('input[name=avatar]:checked')?.value,
        visibility: f.querySelector('input[name=visibility]:checked')?.value,
      };
      const r = await WRMember.json('/api/me', { method: 'PATCH', body: JSON.stringify(body) });
      if (!r.ok) { msg.className = 'desk-msg warn'; msg.innerHTML = `${WRMember.esc(r.error || 'Could not save')}${r.errors ? `<ul>${r.errors.map((x) => `<li>${WRMember.esc(x)}</li>`).join('')}</ul>` : ''}`; return; }
      fill({ ...r.member });
      msg.className = 'desk-msg ok'; msg.textContent = 'Saved.';
      headerFace(r.member);
      $('#welcome').hidden = true;
    });
    $('#signOut').addEventListener('click', async () => {
      await WRMember.json('/api/auth/logout', { method: 'POST', body: '{}' });
      location.href = '/';
    });
  });
})();
