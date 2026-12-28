/* The Workrate Report: the light show over the site's background.
 * In the stadium: beams through fog, dust and camera flashes. Over WRW Towers: light rain. Runs near the top of a page only,
 * about 12 times a second, and never with effects off or on tribute pages. */
(() => {
  const cv = document.querySelector('.stage-lights'), root = document.documentElement;
  if (!cv || 'quiet' in root.dataset) return;
  const x = cv.getContext('2d'), Q = 0.5, city = root.dataset.scene === 'towers';
  const COLORS = ['150,90,255', '215,195,255', '255,60,85', '150,90,255', '90,135,255'], LAMPS = [-0.02, 0.1, 0.23, 0.36, 0.64, 0.77, 0.9, 1.02];
  let w, h, dust = [], flashes = [], pan = 0.5, aim = 0.5, last = 0, going = false;

  function cone(X, angle, len, half, color, strength) {
    x.save(); x.translate(X, -6); x.rotate(angle);
    const g = x.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, `rgba(${color},${strength})`); g.addColorStop(0.25, `rgba(${color},${strength / 2})`); g.addColorStop(1, `rgba(${color},0)`);
    x.fillStyle = g; x.beginPath(); x.moveTo(-3, 0); x.lineTo(3, 0); x.lineTo(half, len); x.lineTo(-half, len); x.fill(); x.restore();
  }
  function glow(X, Y, r, stops) {
    const g = x.createRadialGradient(X, Y, 0, X, Y, r);
    for (const [at, c] of stops) g.addColorStop(at, c);
    x.fillStyle = g; x.fillRect(X - r, Y - r, r * 2, r * 2);
  }
  function rain(t) {
    x.clearRect(0, 0, w, h); x.lineWidth = 1;
    for (const d of dust) {
      const len = 9 + d.r * 9, Y = (d.y + t * (0.35 + d.r * 0.2)) % (h + len), X = d.x * 1.12 - Y * 0.12;
      x.strokeStyle = `rgba(205,190,255,${0.1 + d.r * 0.1})`; x.beginPath(); x.moveTo(X, Y - len); x.lineTo(X - len * 0.12, Y); x.stroke();
    }
  }
  function draw(t) {
    if (city) return rain(t);
    x.clearRect(0, 0, w, h); x.globalCompositeOperation = 'lighter';
    const len = h * 1.05;
    LAMPS.forEach((p, i) => {
      const X = p * w, c = COLORS[i % 5], a = Math.sin(t / (3600 + i * 310) + i * 1.9) * 0.42 + (p < 0.5 ? -0.12 : 0.12) - (pan - p) * 0.35, b = 0.8 + 0.2 * Math.sin(t / 700 + i);
      for (const [s, o] of [[0.17, 0.05], [0.1, 0.075], [0.045, 0.13]]) cone(X, a, len, len * s, c, o * b);
      glow(X, 0, 46, [[0, `rgba(255,255,255,${0.85 * b})`], [0.2, `rgba(${c},.5)`], [1, `rgba(${c},0)`]]);
    });
    for (const d of dust) { x.fillStyle = `rgba(225,210,255,${0.1 + 0.22 * Math.sin(t / 1100 + d.s) ** 2})`; x.beginPath(); x.arc(d.x + Math.sin(t / 2600 + d.s) * 12, (d.y + t / 90) % h, d.r, 0, 7); x.fill(); }
    flashes = flashes.filter((f) => (f.t += 0.12) < 1);
    for (const f of flashes) glow(f.x, f.y, 60 * (1 - f.t), [[0, `rgba(255,255,255,${0.95 * (1 - f.t)})`], [1, 'rgba(200,190,255,0)']]);
    x.globalCompositeOperation = 'source-over';
  }
  function fit() {
    w = innerWidth; h = innerHeight; cv.width = w * Q; cv.height = h * Q; x.setTransform(Q, 0, 0, Q, 0, 0);
    dust = Array.from({ length: Math.min(90, w / 16) | 0 }, () => ({ x: Math.random() * w, y: Math.random() * h, r: 0.5 + Math.random() * 1.1, s: Math.random() * 6.3 }));
    draw(last || 3000);
  }
  const wanted = () => root.classList.contains('pyro') && !document.hidden && scrollY < innerHeight;
  function loop(t) {
    if (!wanted()) { going = false; return; }
    requestAnimationFrame(loop);
    if (t - last < 85) return;
    last = t; pan += (aim - pan) * 0.08;
    if (!city && Math.random() < 0.1 && flashes.length < 4) flashes.push({ x: Math.random() * w, y: h * (0.86 + Math.random() * 0.12), t: 0 });
    draw(t);
  }
  const wake = () => { if (!going && wanted()) { going = true; requestAnimationFrame(loop); } };
  fit(); wake();
  addEventListener('resize', fit);
  addEventListener('scroll', wake, { passive: true });
  addEventListener('pointermove', (e) => { aim = e.clientX / innerWidth; }, { passive: true });
  document.addEventListener('visibilitychange', wake);
  new MutationObserver(wake).observe(root, { attributes: true, attributeFilter: ['class'] });
})();
