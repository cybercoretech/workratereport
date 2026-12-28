// The Tape Wall: pick a tape, it flies into the VCR, and the TV shows the match.
(() => {
  const wall = document.querySelector('[data-tapes]');
  if (!wall) return;
  const $ = (s) => wall.querySelector(s), $$ = (s) => [...wall.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || !document.documentElement.classList.contains('pyro');
  const pics = $('[data-tape-pics]'), snow = $('.tp-snow'), slot = $('.tp-slot'), tv = $('.tp-tv'), pen = snow.getContext('2d');
  let current = $('[data-tape][aria-pressed=true]'), busy = false, run = 0;

  const chip = (text, cls) => { const s = document.createElement('span'); s.textContent = text; if (cls) s.className = cls; return s; };
  // Darkstar's rating lives in the database, so it is always the latest one.
  async function rating(tape, m) {
    try {
      const r = await (await fetch(`/api/ratings/${m.id}`)).json();
      if (tape === current && typeof r.owner === 'number') $('[data-tape-stars]').prepend(chip(`Darkstar ${r.owner.toFixed(2)}★`, 'is-mine'));
    } catch {} // the card is fine without it
  }
  function show(tape) {
    const m = JSON.parse(tape.dataset.tape);
    pics.replaceChildren(...m.pics.map((src) => Object.assign(new Image(), { src, alt: '' })));
    $('[data-tape-title]').textContent = m.title; $('[data-tape-event]').textContent = `${m.event}, ${m.date}`; $('[data-tape-text]').textContent = m.text;
    $('[data-tape-stars]').replaceChildren(...(m.meltzer === null ? [] : [chip(`Meltzer ${m.meltzer}★`)]));
    $('[data-tape-link]').href = `/matches/${m.id}/`; $('[data-tape-date]').textContent = m.date; $('[data-tape-year]').textContent = m.date.slice(-4);
    tv.classList.remove('is-empty'); rating(tape, m);
  }
  function noise(ms) {
    const end = performance.now() + ms, me = ++run, { width, height } = snow; snow.classList.add('is-on');
    (function frame(t) {
      if (me !== run) return;
      const d = pen.createImageData(width, height);
      for (let k = 0; k < d.data.length; k += 4) { d.data[k] = d.data[k + 1] = d.data[k + 2] = Math.random() * 210; d.data[k + 3] = 255; }
      pen.putImageData(d, 0, 0);
      if (t < end) requestAnimationFrame(frame); else snow.classList.remove('is-on');
    })(performance.now());
  }
  const press = (tape) => { $$('[data-tape][aria-pressed=true]').forEach((t) => t.setAttribute('aria-pressed', 'false')); tape.setAttribute('aria-pressed', 'true'); current = tape; };

  function play(tape) {
    if (busy || tape === current) return;
    press(tape);
    if (calm) return show(tape);
    busy = true;
    const from = tape.getBoundingClientRect(), to = slot.getBoundingClientRect(), k = to.width / from.width, fly = Object.assign(new Image(), { src: '/tapes/bare.webp', alt: '', className: 'tp-fly' });
    fly.style.cssText = `left:${from.left}px;top:${from.top}px;width:${from.width}px;height:${from.height}px`;
    document.body.append(fly); tv.classList.add('is-empty'); noise(1250);
    const x = to.left - from.left + to.width / 2 - from.width / 2, y = to.top - from.top + to.height / 2 - from.height * 0.74;
    const done = () => { fly.remove(); setTimeout(() => { show(tape); busy = false; }, 420); };
    const a = fly.animate([
      { transform: 'none' }, { transform: `translate(${x * 0.4}px,${y * 0.4 - 70}px) scale(${(1 + k) / 2}) rotate(-4deg)`, offset: 0.5 },
      { transform: `translate(${x}px,${y}px) scale(${k})`, offset: 0.88 }, { transform: `translate(${x}px,${y}px) scale(${k * 0.94})`, opacity: 0 },
    ], { duration: 760, easing: 'cubic-bezier(.4,.1,.3,1)' });
    a.onfinish = done; a.oncancel = done;
  }
  wall.addEventListener('click', (e) => { const t = e.target.closest('[data-tape]'); if (t) play(t); });

  const eras = $$('[data-era]'), shelves = $$('[data-shelf]');
  eras.forEach((b, i) => b.addEventListener('click', () => {
    if (busy || b.getAttribute('aria-pressed') === 'true') return;
    eras.forEach((x) => x.setAttribute('aria-pressed', x === b)); shelves.forEach((s, k) => { s.hidden = k !== i; });
    const tapes = [...shelves[i].querySelectorAll('[data-tape]')];
    if (!calm) { noise(450); tapes.forEach((t, k) => t.animate([{ transform: 'translateY(-60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, delay: (5 - k) * 55, easing: 'cubic-bezier(.3,1.4,.5,1)', fill: 'backwards' })); }
    press(tapes[0]); show(tapes[0]);
  }));
  // The first tape's rating waits until somebody can see the wall.
  const eye = new IntersectionObserver(([x]) => { if (x.isIntersecting) { eye.disconnect(); rating(current, JSON.parse(current.dataset.tape)); } });
  eye.observe(wall);
})();
