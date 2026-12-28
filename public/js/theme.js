/* The Workrate Report: the theme chooser.
 * Our own look is src/look.json; the other themes are src/themes.json (served as /js/themes.js).
 * Everything ships with the site, so nothing is loaded from anywhere else.
 */
(() => {
  const root = document.documentElement;
  const STORE = 'wr-theme';
  const CACHE = 'wr-theme-colors';
  // Our own look comes from src/look.json, by way of the page.
  const LOOK = window.WRLook;
  const DEFAULT = LOOK.id;
  const { groups, themes } = window.WRThemes || { groups: {}, themes: [] };
  const ALL = [{ id: LOOK.id, label: LOOK.label, note: 'Our own colors', palette: LOOK.palette }, ...themes];
  const find = (id) => ALL.find((t) => t.id === id);
  // Palette slot → site variable
  const VARS = LOOK.vars;

  function paint(name, raw) {
    // Readability first: nudge any too-faint text colour (see /js/contrast.js).
    const p = window.WRContrast ? window.WRContrast.guard(raw).palette : raw;
    const vars = {};
    Object.entries(VARS).forEach(([k, v]) => { if (p[k]) vars[v] = `#${p[k]}`; });
    Object.entries(vars).forEach(([v, c]) => root.style.setProperty(v, c));
    root.dataset.theme = name;
    try { localStorage.setItem(CACHE, JSON.stringify(vars)); } catch {}
    document.querySelectorAll('[data-active-theme]').forEach((el) => { el.textContent = find(name).label; });
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', vars['--ink']));
    syncMenus(name);
  }

  function apply(name, { persist = true } = {}) {
    paint(name, find(name).palette);
    if (!persist) return;
    try { localStorage.setItem(STORE, name); } catch {}
    const url = new URL(location.href);
    if (name === DEFAULT) url.searchParams.delete('theme'); else url.searchParams.set('theme', name);
    history.replaceState(null, '', url);
  }

  /* ---------- the menus (header + drawer) ---------- */
  const pickers = [...document.querySelectorAll('[data-theme-picker]')];
  const el = (tag, cls, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });

  function build() {
    document.querySelectorAll('[data-theme-count]').forEach((n) => { n.textContent = `${ALL.length} themes`; });
    for (const picker of pickers) {
      const menu = picker.querySelector('[role="listbox"]');
      menu.textContent = '';
      for (const [group, label] of [[undefined, 'Our look'], ...Object.entries(groups)]) {
        const list = ALL.filter((t) => t.group === group);
        if (list.length) menu.append(el('div', 'theme-group-label', label));
        for (const t of list) {
          const b = el('button', 'theme-option'), chip = el('span', 'theme-chip'), words = el('span', 'theme-words');
          b.type = 'button'; b.setAttribute('role', 'option'); b.dataset.value = t.id;
          // The theme's own background with its three main colors on it.
          chip.setAttribute('aria-hidden', 'true'); chip.style.background = `#${t.palette.bg}`;
          for (const k of ['orange', 'red', 'cyan']) chip.append(Object.assign(document.createElement('i'), { style: `background:#${t.palette[k]}` }));
          words.append(el('b', '', t.label), el('small', '', t.note)); b.append(chip, words);
          b.addEventListener('click', () => { apply(t.id); close(picker); });
          menu.append(b);
        }
      }
    }
    syncMenus(root.dataset.theme || DEFAULT);
  }

  function syncMenus(name) {
    for (const picker of pickers) {
      picker.querySelectorAll('.theme-option').forEach((o) => o.setAttribute('aria-selected', String(o.dataset.value === name)));
    }
  }

  function open(picker) {
    pickers.forEach((p) => p !== picker && close(p));
    const btn = picker.querySelector('[aria-haspopup]');
    const menu = picker.querySelector('[role="listbox"]');
    menu.hidden = false; btn.setAttribute('aria-expanded', 'true');
    // Inside the drawer the page can't scroll, so bring the open menu into view.
    if (picker.closest('.drawer')) picker.scrollIntoView({ block: 'nearest' });
    const sel = menu.querySelector('[aria-selected="true"]');
    // Scroll only the menu; scrollIntoView would move the page too.
    if (sel) menu.scrollTop = sel.offsetTop - menu.clientHeight / 2;
    (sel || menu.querySelector('.theme-option'))?.focus({ preventScroll: true });
  }
  function close(picker, { restore = false } = {}) {
    const btn = picker.querySelector('[aria-haspopup]');
    const menu = picker.querySelector('[role="listbox"]');
    if (menu.hidden) return;
    menu.hidden = true; btn.setAttribute('aria-expanded', 'false');
    if (restore) btn.focus();
  }
  for (const picker of pickers) {
    const btn = picker.querySelector('[aria-haspopup]');
    const menu = picker.querySelector('[role="listbox"]');
    btn.addEventListener('click', () => (menu.hidden ? open(picker) : close(picker)));
    menu.addEventListener('keydown', (e) => {
      const opts = [...menu.querySelectorAll('.theme-option')];
      const i = opts.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); opts[Math.min(i + 1, opts.length - 1)]?.focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); opts[Math.max(i - 1, 0)]?.focus(); }
      else if (e.key === 'Home') { e.preventDefault(); opts[0]?.focus(); }
      else if (e.key === 'End') { e.preventDefault(); opts.at(-1)?.focus(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(picker, { restore: true }); }
    });
  }
  document.addEventListener('pointerdown', (e) => {
    pickers.forEach((p) => { if (!p.contains(e.target)) close(p); });
  });

  /* ---------- boot ---------- */
  build();
  const requested = new URLSearchParams(location.search).get('theme');
  let saved = null; try { saved = localStorage.getItem(STORE); } catch {}
  if (find(requested)) apply(requested);
  else if (find(saved)) apply(saved, { persist: false });
  else { // a theme we no longer have
    try { localStorage.removeItem(STORE); } catch {}
    apply(DEFAULT, { persist: false });
  }
})();
