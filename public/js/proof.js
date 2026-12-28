/* Privacy page: how this visitor is connected, as Cloudflare sees it. Nothing is saved, and the network address it also sends is ignored. */
(async () => {
  const box = document.querySelector('[data-proof]'); if (!box) return;
  try {
    const res = await fetch('/cdn-cgi/trace', { cache: 'no-store' }); if (!res.ok) return;
    const t = Object.fromEntries((await res.text()).trim().split('\n').map((l) => l.split(/=(.*)/s)));
    if (!/^TLSv/.test(t.tls || '')) return;
    const say = { scheme: location.protocol === 'https:' ? 'HTTPS, locked' : 'Not locked', tls: t.tls.replace('TLSv', 'TLS '), http: (t.http || '').toUpperCase() };
    for (const [k, v] of Object.entries(say)) box.querySelector(`[data-p="${k}"]`).textContent = v;
    box.hidden = false;
  } catch { /* offline, or a copy of the site somewhere else: the table still stands */ }
})();
