/* The Workrate Report: the light show over the site's background.
 * In the stadium: beams through fog, dust and camera flashes. Over WRW Towers: light rain.
 * In the warehouse: two hanging lamps, and one flickers now and then.
 * In the bingo hall: a tracking line rolls up the old tape now and then. Runs near the top of a page only,
 * about 12 times a second, and never with effects off or on tribute pages. */
(() => {
  const cv = document.querySelector('.stage-lights'), root = document.documentElement;
  if (!cv || 'quiet' in root.dataset) return;
  const x = cv.getContext('2d'), Q = 0.5, scene = root.dataset.scene, city = scene === 'towers', shed = scene === 'warehouse', tape = scene === 'hall';
  const COLORS = ['150,90,255', '215,195,255', '255,60,85', '150,90,255', '90,135,255'], LAMPS = [-0.02, 0.1, 0.23, 0.36, 0.64, 0.77, 0.9, 1.02];
  let w, h, dust = [], flashes = [], pan = 0.5, aim = 0.5, last = 0, going = false;

  function cone(X, angle, len, half, color, strength, Y = -6) {
    x.save(); x.translate(X, Y); x.rotate(angle);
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
  /** The lamp cuts out twice every 14 seconds. Keep it slow: fast flashing can hurt people. */
  const flicker = (t) => { const p = t % 14000; return p < 110 || (p > 300 && p < 410) ? 0.12 : 0.9 + 0.1 * Math.sin(t / 900); };
  function lamps(t) {
    x.globalAlpha = 1; x.clearRect(0, 0, w, h);
    const s = Math.max(w / 1920, h / 874), at = (X, Y) => [(w - 1920 * s) / 2 + X * s, h - 874 * s + Y * s]; // follows the picture, which fills the screen from the bottom
    for (const [lamp, k] of [[at(1735, 15), flicker(t)], [at(253, -20), 0.75]]) {
      const [X, Y] = lamp;
      if (k < 0.5) glow(X, Y + 220 * s, 520 * s, [[0, 'rgba(10,6,20,.75)'], [1, 'rgba(10,6,20,0)']]);
      x.globalAlpha = k; cone(X, 0, 760 * s, 330 * s, '255,224,184', 0.2, Y); glow(X, Y, 90 * s, [[0, 'rgba(255,240,214,.8)'], [1, 'rgba(255,214,160,0)']]); x.globalAlpha = 1;
    }
    for (const d of dust) { x.fillStyle = `rgba(255,236,210,${0.06 + 0.14 * Math.sin(t / 1300 + d.s) ** 2})`; x.beginPath(); x.arc(d.x + Math.sin(t / 3000 + d.s) * 14, (d.y + t / 140) % h, d.r, 0, 7); x.fill(); }
  }
  /** A worn tape: a faint band of tracking noise climbs the screen for 5 seconds out of every 16. */
  function tracking(t) {
    x.clearRect(0, 0, w, h);
    const p = (t % 16000) / 5000;
    if (p > 1) return;
    const Y = h - p * (h + 34);
    for (let row = 0; row < 11; row++) for (let i = 0; i < w / 90; i++) {
      x.fillStyle = `rgba(232,222,255,${(0.05 + Math.random() * 0.2) * Math.sin(((row + 1) / 12) * Math.PI)})`;
      x.fillRect(Math.random() * w, Y + row * 3, 12 + Math.random() * 90, 2);
    }
  }
  function draw(t) {
    if (city) return rain(t);
    if (shed) return lamps(t);
    if (tape) return tracking(t);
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
    if (!city && !shed && !tape && Math.random() < 0.1 && flashes.length < 4) flashes.push({ x: Math.random() * w, y: h * (0.86 + Math.random() * 0.12), t: 0 });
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
