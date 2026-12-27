/* The Workrate Report: header menus and the Ctrl K jump list.
 * Menu behaviour follows the diagprint site: drop-down panels, a glow that
 * follows the pointer, and sparks. Panels are plain links in the page, so
 * without JS they still open on hover and focus (global.css).
 * Sparks and glow only run under html.pyro (never with reduced motion).
 */
(() => {
  const fold = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f"'’.]/g, '').toLowerCase();

  /** Entries containing every typed word, best match first. */
  function match(items, query, limit = 12) {
    const q = fold(query).trim();
    if (!q) return [];
    const words = q.split(/\s+/);
    const scored = [];
    items.forEach((item, i) => {
      const name = fold(item.n), alias = fold(item.a), all = `${name} ${alias}`;
      if (!words.every((w) => all.includes(w))) return;
      const score = name === q || alias === q ? 0 : name.startsWith(q) ? 1 : ` ${all}`.includes(` ${q}`) ? 2 : 3;
      scored.push({ item, score, i });
    });
    return scored.sort((a, b) => a.score - b.score || a.i - b.i).slice(0, limit).map((s) => s.item);
  }
  if (typeof module === 'object' && module) { module.exports = { match }; return; }

  const root = document.documentElement;
  const pyro = () => root.classList.contains('pyro');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');

  /* ---------- sparks ---------- */
  function sparks(x, y, n) {
    if (!pyro() || !document.body.animate) return;
    const colors = ['--hot', '--red', '--canvas', '--blue'];
    for (let i = 0; i < n; i++) {
      const s = document.createElement('i');
      s.className = 'spark';
      s.setAttribute('aria-hidden', 'true');
      s.style.cssText = `left:${x}px;top:${y}px;background:var(${colors[i % 4]})`;
      document.body.append(s);
      const a = Math.random() * Math.PI * 2, d = 40 + Math.random() * 100;
      s.animate([
        { transform: 'none', opacity: 1 },
        { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d + 50}px) rotate(200deg) scale(0)`, opacity: 0 },
      ], { duration: 750, easing: 'cubic-bezier(.2,.8,.2,1)' }).onfinish = () => s.remove();
    }
  }

  /* ---------- forum rooms ---------- */
  // Rooms can be added from the forum, so the menus ask for today's list the first time they're opened.
  let asked = false;
  async function freshRooms() {
    if (asked) return;
    asked = true;
    const r = await fetch('/api/forum/rooms').then((x) => x.json(), () => null);
    if (!r?.ok) { asked = false; return; }
    const ROOM = 'a[href^="/forum/r/"]';
    for (const ul of new Set([...document.querySelectorAll(`#menu-forum ${ROOM}, #siteDrawer ${ROOM}`)].map((a) => a.closest('ul')))) {
      const old = [...ul.querySelectorAll(ROOM)].map((a) => a.closest('li')), had = document.activeElement, after = document.createComment('');
      old[0].before(after);
      const made = r.rooms.map((room, i) => {
        const li = old.find((x) => x.querySelector('a').getAttribute('href') === `/forum/r/${room.id}/`) ?? old[0].cloneNode(true), a = li.querySelector('a'), b = a.querySelector('b');
        a.href = `/forum/r/${room.id}/`;
        if (location.pathname === `/forum/r/${room.id}/`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
        if (b) { b.textContent = room.name; a.querySelector('.mega-note').textContent = room.note; li.style.setProperty('--n', i + 2); } else a.textContent = room.name;
        return li;
      });
      if (made.length !== old.length || made.some((li, i) => li !== old[i])) { old.forEach((li) => li.remove()); after.after(...made); if (made.some((li) => li.contains(had))) had.focus(); }
      after.remove();
    }
    menus.forEach((m) => { m.links = [...m.el.querySelectorAll('.mega a')]; });
  }
  document.querySelector('.menu-toggle')?.addEventListener('click', freshRooms);

  /* ---------- drop-down panels ---------- */
  const menus = [...document.querySelectorAll('.inline-nav .mi')].map((el) => ({
    el, button: el.querySelector('button'), links: [...el.querySelectorAll('.mega a')], pinned: false, timer: 0,
  }));
  function setOpen(m, open) {
    clearTimeout(m.timer);
    if (!open) m.pinned = false;
    if (m.el.classList.contains('open') === open) return;
    if (open) menus.forEach((other) => { if (other !== m) setOpen(other, false); });
    m.el.classList.toggle('open', open);
    m.button.setAttribute('aria-expanded', String(open));
    if (open && m.button.getAttribute('aria-controls') === 'menu-forum') freshRooms();
    if (open) { const r = m.button.getBoundingClientRect(); sparks(r.left + r.width / 2, r.bottom, 10); }
  }
  const closeAll = () => menus.forEach((m) => setOpen(m, false));

  menus.forEach((m, i) => {
    m.el.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      clearTimeout(m.timer);
      m.timer = setTimeout(() => setOpen(m, true), 60);
    });
    m.el.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse') return;
      clearTimeout(m.timer);
      if (!m.pinned) m.timer = setTimeout(() => setOpen(m, false), 180);
    });
    // Hover has usually opened the panel by the time a mouse clicks, so the
    // first click keeps it open and the next one closes it.
    m.button.addEventListener('click', () => {
      const open = m.el.classList.contains('open');
      if (open && m.pinned) setOpen(m, false);
      else { setOpen(m, true); m.pinned = true; }
    });
    m.el.addEventListener('focusout', (e) => { if (e.relatedTarget && !m.el.contains(e.relatedTarget)) setOpen(m, false); });
    m.el.addEventListener('keydown', (e) => {
      const at = m.links.indexOf(document.activeElement);
      const go = (el) => { e.preventDefault(); el?.focus(); };
      if (e.key === 'Escape' && m.el.classList.contains('open')) { setOpen(m, false); go(m.button); }
      else if (e.key === 'ArrowDown') { setOpen(m, true); m.pinned = true; go(m.links[Math.min(at + 1, m.links.length - 1)]); }
      else if (e.key === 'ArrowUp' && at >= 0) go(at ? m.links[at - 1] : m.button);
      else if (at < 0 && e.key === 'ArrowRight') go(menus[(i + 1) % menus.length].button);
      else if (at < 0 && e.key === 'ArrowLeft') go(menus.at(i - 1).button);
    });
  });
  // A panel opened by hover can be closed from the keyboard wherever focus is.
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.inline-nav .mi')) closeAll(); });
  addEventListener('pageshow', (e) => { if (e.persisted) closeAll(); });

  document.querySelector('.inline-nav')?.addEventListener('click', (e) => {
    if (e.target.closest('.mega a') && e.detail) sparks(e.clientX, e.clientY, 24);
  });

  /* ---------- pointer glow ---------- */
  let raf = 0;
  document.addEventListener('pointermove', (e) => {
    const el = e.target.closest?.('.mega a');
    if (!el || !pyro() || !fine.matches) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  }, { passive: true });

  /* ---------- Ctrl K jump list ---------- */
  const dialog = document.querySelector('#jump');
  const opener = document.querySelector('[data-jump]');
  if (!dialog?.showModal || !opener) return; // the button stays a link to /search/
  const input = dialog.querySelector('input');
  const list = dialog.querySelector('[role="listbox"]');
  const status = dialog.querySelector('[role="status"]');
  let items = [], loading = null, active = 0;

  const load = () => loading ??= fetch('/data/jump.json')
    .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
    .then((d) => { items = d; })
    .catch(() => { loading = null; }); // try again next time; site search still works

  function option(item, i) {
    const a = document.createElement('a');
    a.href = item.u; a.id = `jump-${i}`; a.className = 'jump-option'; a.tabIndex = -1;
    a.setAttribute('role', 'option');
    const name = document.createElement('b'), kind = document.createElement('small');
    name.textContent = item.n; kind.textContent = item.g;
    a.append(name, kind);
    return a;
  }
  function select(i) {
    const all = [...list.children];
    if (!all.length) { input.removeAttribute('aria-activedescendant'); return; }
    active = (i + all.length) % all.length;
    all.forEach((el, n) => el.setAttribute('aria-selected', String(n === active)));
    input.setAttribute('aria-activedescendant', all[active].id);
    all[active].scrollIntoView({ block: 'nearest' });
  }
  function draw() {
    const q = input.value.trim();
    const found = q ? match(items, q) : items.filter((i) => i.top);
    const rows = q ? [...found, { n: `Search the whole site for “${q}”`, g: 'Search', u: `/search/?q=${encodeURIComponent(q)}` }] : found;
    list.replaceChildren(...rows.map(option));
    status.textContent = q ? `${found.length} ${found.length === 1 ? 'match' : 'matches'}` : '';
    select(0);
  }
  function open() {
    closeAll();
    input.value = '';
    draw();
    dialog.showModal();
    load().then(() => { if (dialog.open) draw(); });
  }
  opener.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; // new tab still works
    e.preventDefault();
    open();
  });
  input.addEventListener('input', draw);
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); select(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); select(active - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); list.children[active]?.click(); }
  });
  list.addEventListener('pointermove', (e) => {
    const i = [...list.children].indexOf(e.target.closest('.jump-option'));
    if (i >= 0 && i !== active) select(i);
  });
  dialog.addEventListener('click', (e) => { if (e.target === dialog || e.target.closest('a')) dialog.close(); });
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'k') return;
    // Leave other open dialogs and the open drawer alone.
    if (!dialog.open && (document.querySelector('dialog[open]') || root.classList.contains('drawer-open'))) return;
    e.preventDefault();
    if (dialog.open) dialog.close(); else open();
  });
  if (/Mac|iPhone|iPad/.test(navigator.platform)) opener.querySelector('kbd').textContent = '⌘ K';
})();
