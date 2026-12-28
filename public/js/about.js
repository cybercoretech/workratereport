/* The About page's tabs. A link to anything inside a tab, like /about/#eras, opens that tab. */
(() => {
  const root = document.querySelector('[data-tabs]'); if (!root) return;
  const bar = root.querySelector('nav'), tabs = [...root.querySelectorAll('[data-tab]')], panels = tabs.map((t) => root.querySelector(t.hash));
  const show = (n) => tabs.forEach((t, i) => { const on = i === n; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; panels[i].hidden = !on; });
  const find = (hash) => { const el = hash.length > 1 && document.getElementById(hash.slice(1)); return [el, el ? panels.findIndex((p) => p.contains(el)) : -1]; };
  const go = () => { const [el, n] = find(location.hash); if (n < 0) return; show(n); if (el !== panels[n]) el.scrollIntoView(); };
  bar.setAttribute('role', 'tablist');
  tabs.forEach((t, i) => {
    const p = panels[i]; t.id = `tab-${p.id}`; t.setAttribute('role', 'tab'); t.setAttribute('aria-controls', p.id); p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', t.id);
    t.addEventListener('click', (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); show(i); history.replaceState(null, '', t.hash); });
    t.addEventListener('keydown', (e) => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1, ' ': i }[e.key]; if (to === undefined) return;
      e.preventDefault(); const n = (to + tabs.length) % tabs.length; show(n); tabs[n].focus(); history.replaceState(null, '', tabs[n].hash);
    });
  });
  show(Math.max(0, find(location.hash)[1]));
  addEventListener('hashchange', go); addEventListener('load', go);
})();
