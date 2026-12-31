/* The Grand Opening: New Year's Eve 2026 through January 7, 2027, Pacific time, main page only.
 * Counts down to midnight, then sets off the pyro for everybody who's there.
 * Shows the party on time and takes it down again by itself. ?party=1 shows it early.
 * The pyro follows the "Pyro effects" switch and reduced motion; the bell only rings on a press.
 */
(() => {
  const START = Date.parse('2026-12-31T00:00:00-08:00'), MIDNIGHT = Date.parse('2027-01-01T00:00:00-08:00'), END = Date.parse('2027-01-08T00:00:00-08:00');
  const isParty = (t) => t >= START && t < END;
  const two = (n) => String(n).padStart(2, '0');
  function dayLine(t) {
    if (t >= MIDNIGHT) return t < MIDNIGHT + 864e5 ? 'New Year’s Day, 2027' : 'Opening week';
    const s = Math.ceil((MIDNIGHT - t) / 1000);
    return `New Year’s Eve. 2027 starts in ${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
  }
  globalThis.WROpening = { isParty, dayLine };
  if (typeof document === 'undefined') return;
  const box = document.querySelector('[data-opening]');
  if (!box) return;
  const early = new URLSearchParams(location.search).get('party') === '1';
  const on = () => document.documentElement.classList.contains('pyro');

  /* One show, about six seconds: ramp fountains on both sides, shells above them, confetti over everything. */
  let live = null;
  function show() {
    if (!on() || document.hidden || live) return;
    const c = live = document.createElement('canvas');
    c.className = 'go-canvas';
    c.setAttribute('aria-hidden', 'true');
    document.body.append(c);
    const W = innerWidth, H = innerHeight, small = W < 700, dpr = Math.min(devicePixelRatio || 1, 1.5);
    c.width = W * dpr; c.height = H * dpr;
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    const hot = ['#fff3c4', '#ffd46b', '#ff9d2e', '#ff5a1f'], paper = ['#d4a537', '#c8102e', '#f6f1e6', '#2f6fe0', '#e2b84a'];
    const rnd = (a, b) => a + Math.random() * (b - a), pickOne = (a) => a[Math.floor(Math.random() * a.length)];
    let sparks = [];
    const spark = (x, y, a, s, life) => sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life, color: pickOne(hot), w: rnd(1, 2.4) });
    const flakes = Array.from({ length: small ? 50 : 130 }, () => ({ x: rnd(0, W), y: rnd(-H, -10), vy: rnd(110, 210), sway: rnd(20, 60), turn: rnd(0, 6), w: rnd(6, 11), h: rnd(8, 15), color: pickOne(paper) }));
    const shells = (small ? [0.9, 2.4] : [0.8, 1.5, 2.2, 3]).map((at, i) => ({ at, x: W * (i % 2 ? rnd(0.62, 0.85) : rnd(0.15, 0.38)), y: H * rnd(0.18, 0.4) }));
    const T0 = performance.now();
    let last = T0;
    const frame = (now) => {
      const t = (now - T0) / 1000, dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (document.hidden || !on() || t > 7.5) { c.remove(); live = null; return; }
      g.clearRect(0, 0, W, H);
      if (t < 3.4) for (const side of [0.06, 0.94]) for (let i = 0; i < (small ? 2 : 5); i++) spark(W * side + rnd(-5, 5), H, -Math.PI / 2 + rnd(-0.16, 0.16), rnd(H * 0.75, H * 1.15), rnd(0.7, 1.3));
      while (shells.length && t >= shells[0].at) { const s = shells.shift(); for (let i = 0; i < (small ? 40 : 90); i++) spark(s.x, s.y, rnd(0, Math.PI * 2), rnd(60, 380), rnd(0.8, 1.6)); }
      g.lineCap = 'round';
      sparks = sparks.filter((p) => (p.life -= dt) > 0);
      for (const p of sparks) {
        p.vy += 620 * dt; p.vx *= 1 - 0.9 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        g.globalAlpha = p.life / p.max; g.strokeStyle = p.color; g.lineWidth = p.w;
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.028, p.y - p.vy * 0.028); g.stroke();
      }
      g.globalAlpha = Math.max(0, Math.min(1, (7.5 - t) / 1.2));
      for (const f of flakes) {
        f.y += f.vy * dt; f.turn += 4 * dt;
        g.fillStyle = f.color;
        g.save(); g.translate(f.x + Math.sin(f.turn * 0.6) * f.sway, f.y); g.rotate(f.turn * 0.5); g.scale(1, Math.cos(f.turn)); g.fillRect(-f.w / 2, -f.h / 2, f.w, f.h); g.restore();
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  const pyro = box.querySelector('[data-opening-pyro]');
  pyro.addEventListener('click', show);
  box.querySelector('[data-opening-bell]').addEventListener('click', () => window.WRBell?.(true));

  const day = box.querySelector('[data-opening-day]');
  let first = true, before = Date.now() < MIDNIGHT;
  function check() {
    const now = early || isParty(Date.now());
    pyro.hidden = !on();
    day.textContent = dayLine(Date.now());
    if (before && Date.now() >= MIDNIGHT) { before = false; if (now) show(); }
    if (now === !box.hidden) return;
    box.hidden = !now;
    if (!now || !first) return;
    first = false;
    let seen = false;
    try { seen = sessionStorage.getItem('wr-opening') === '1'; sessionStorage.setItem('wr-opening', '1'); } catch {}
    if (!seen || early) setTimeout(show, 700);
  }
  check();
  setInterval(check, 1000);
})();
