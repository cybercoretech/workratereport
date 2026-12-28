/* The Workrate Report: the Titantron. Draws each champion's photo one pixel per
 * lamp and wipes to the next. Moves only with html.pyro on (reduced motion turns
 * that off), while on screen, and until someone pauses it.
 */
(() => {
  const tron = document.querySelector('.tron');
  if (!tron) return;
  const $ = (s) => tron.querySelector(s);
  const faces = [...tron.querySelectorAll('[data-tron]')];
  const led = $('.tron-led'), beams = $('.tron-beams'), pause = $('[data-tron-pause]'), flash = $('.tron-flash');
  const lx = led.getContext('2d'), buf = document.createElement('canvas'), bx = buf.getContext('2d');
  const moving = () => document.documentElement.classList.contains('pyro');
  let cur = 0, run = 0, seen = true, paused = false, elapsed = 0, last = 0;

  function compose(face) {
    const im = face.querySelector('img'), small = innerWidth <= 800, W = small ? 160 : 320, H = small ? 128 : 130, c = face.dataset.color;
    if (led.width !== W || led.height !== H) { led.width = W; led.height = H; }
    buf.width = W; buf.height = H;
    bx.fillStyle = c; bx.fillRect(0, 0, W, H);
    bx.fillStyle = 'rgba(255,255,255,.14)'; bx.font = '400 40px Anton, Impact, sans-serif';
    for (let r = 0; r < 4; r++) bx.fillText(`${face.dataset.short} `.repeat(14), -r * 23, 36 + r * 40);
    const slice = (x, w, zoom, tint) => {
      const s = Math.max(w / im.naturalWidth, H / im.naturalHeight) * zoom, sw = w / s, sh = H / s;
      bx.save(); bx.beginPath(); bx.moveTo(x + 14, 0); bx.lineTo(x + w, 0); bx.lineTo(x + w - 14, H); bx.lineTo(x, H); bx.clip();
      bx.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) * .14, sw, sh, x, 0, w, H);
      if (tint) { bx.globalAlpha = .85; bx.globalCompositeOperation = 'multiply'; bx.fillStyle = c; bx.fillRect(x, 0, w, H); }
      bx.restore();
    };
    if (!small) slice(W * .4, W * .17, 1.25, true);
    slice(W * (small ? .3 : .55), W * (small ? .68 : .41), 1, false);
  }

  async function show(i, instant) {
    const face = faces[i], im = face.querySelector('img'), mine = ++run;
    try { await im.decode(); } catch { return; }
    if (mine !== run) return;
    cur = i; elapsed = 0;
    compose(face);
    tron.style.setProperty('--c', face.dataset.color);
    const name = $('.tron-name'), logo = $('.tron-logo');
    name.textContent = face.dataset.name; name.href = `/wrestlers/${face.dataset.slug}/`;
    $('.tron-title').textContent = face.dataset.title;
    logo.hidden = !face.dataset.logo; logo.classList.toggle('on-dark', 'dark' in face.dataset);
    if (face.dataset.logo) logo.firstElementChild.src = face.dataset.logo;
    faces.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
    tron.classList.add('is-lit');
    if (instant || !moving()) { lx.drawImage(buf, 0, 0); return; }
    flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
    const t0 = performance.now(), W = led.width, H = led.height, n = 32;
    const step = (t) => {
      if (mine !== run) return;
      const p = Math.max(0, (t - t0) / 700);
      for (let q = 0; q < n; q++) {
        const x = Math.round(q * W / n), w = Math.ceil(W / n), h = Math.round(H * Math.min(1, Math.max(0, p * 2 - q / n))), y = q % 2 ? H - h : 0;
        if (h) lx.drawImage(buf, x, y, w, h, x, y, w, h);
      }
      if (p < 1.05) requestAnimationFrame(step); else lx.drawImage(buf, 0, 0);
    };
    requestAnimationFrame(step);
  }

  /* Arena lights in the theme's own colours */
  const bc = beams.getContext('2d');
  function lights(t) {
    const w = beams.clientWidth, h = beams.clientHeight, css = getComputedStyle(tron), cols = ['--red', '--accent', '--blue'].map((k) => css.getPropertyValue(k).trim());
    if (beams.width !== w || beams.height !== h) { beams.width = w; beams.height = h; }
    bc.clearRect(0, 0, w, h); bc.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 9; i++) {
      const x = w * (i + .5) / 9, a = Math.sin(t / 1900 + i * 1.3) * .5, L = h * 1.3, g = bc.createLinearGradient(x, h, x + Math.sin(a) * L, h - L);
      g.addColorStop(0, `color-mix(in srgb, ${cols[i % 3]} 26%, transparent)`); g.addColorStop(.7, 'transparent');
      bc.fillStyle = g; bc.beginPath(); bc.moveTo(x, h);
      bc.lineTo(x + Math.sin(a - .07) * L, h - Math.cos(a - .07) * L); bc.lineTo(x + Math.sin(a + .07) * L, h - Math.cos(a + .07) * L); bc.fill();
    }
  }

  function tick(t) {
    const dt = Math.min(100, t - last); last = t;
    const go = moving();
    pause.hidden = !go;
    if (go && seen && !document.hidden) {
      if (!paused) {
        lights(t);
        if (!tron.matches(':hover, :focus-within')) elapsed += dt;
        if (elapsed > 6500) show((cur + 1) % faces.length);
      }
    }
    if (seen) requestAnimationFrame(tick);
  }
  new IntersectionObserver(([e]) => { const was = seen; seen = e.isIntersecting; if (seen && !was) { last = performance.now(); requestAnimationFrame(tick); } }).observe(tron);
  faces.forEach((b, i) => b.addEventListener('click', () => show(i)));
  pause.addEventListener('click', () => { paused = !paused; pause.setAttribute('aria-pressed', String(paused)); tron.classList.toggle('is-paused', paused); });
  let wide = innerWidth > 800;
  addEventListener('resize', () => { if ((innerWidth > 800) !== wide) { wide = !wide; show(cur, true); } });
  document.fonts.load('400 40px Anton').catch(() => {}).then(() => show(0));
  requestAnimationFrame(tick);
})();
