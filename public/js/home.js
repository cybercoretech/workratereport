// The main page's big screen: four slides that take turns, until somebody picks one, points at it or presses Pause.
(() => {
  const screen = document.querySelector('[data-screen]');
  if (!screen) return;
  const TURN = 8000, calm = matchMedia('(prefers-reduced-motion: reduce)').matches || !document.documentElement.classList.contains('pyro');
  const tabs = [...screen.querySelectorAll('[role=tab]')], slides = [...screen.querySelectorAll('[role=tabpanel]')], bar = screen.querySelector('.hm-tabs'), hold = screen.querySelector('[data-hold]');
  let now = 0, timer, held = calm, over = false, seen = true;

  // Once picks lock, the pick'em slide stops asking for them.
  const picks = screen.querySelector('[data-closes]');
  if (picks && Date.parse(picks.dataset.closes) <= Date.now()) { picks.querySelector('.hm-kick').textContent = 'Picks are locked'; picks.querySelector('.btn').textContent = 'See the picks'; }

  const wait = () => {
    clearTimeout(timer); bar.classList.remove('is-running');
    if (held || over || !seen || document.hidden) return;
    void bar.offsetWidth; // starts the progress line again from the left
    bar.classList.add('is-running'); timer = setTimeout(() => show(now + 1), TURN);
  };
  const show = (n) => {
    now = (n + slides.length) % slides.length;
    tabs.forEach((t, i) => { t.setAttribute('aria-selected', i === now); t.tabIndex = i === now ? 0 : -1; });
    slides.forEach((s, i) => s.classList.toggle('is-on', i === now));
    wait();
  };
  const stop = (on) => { held = on; hold.textContent = on ? 'Play' : 'Pause'; wait(); };

  tabs.forEach((t, i) => {
    t.addEventListener('click', () => { show(i); stop(true); });
    t.addEventListener('keydown', (e) => {
      const to = { ArrowRight: now + 1, ArrowLeft: now - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault(); show(to); stop(true); tabs[now].focus();
    });
  });
  hold.addEventListener('click', () => stop(!held));
  const resting = (on) => { over = on; wait(); };
  screen.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') resting(true); });
  screen.addEventListener('pointerleave', () => resting(false));
  screen.addEventListener('focusin', () => resting(true));
  screen.addEventListener('focusout', () => resting(false));
  document.addEventListener('visibilitychange', wait);
  new IntersectionObserver(([x]) => { if (seen !== x.isIntersecting) { seen = x.isIntersecting; wait(); } }).observe(screen);
  screen.classList.add('is-live'); bar.hidden = false; stop(calm);

  // The soft light that follows the mouse over a card.
  document.addEventListener('pointermove', (e) => {
    const card = e.target.closest?.('.lit');
    if (!card) return;
    const r = card.getBoundingClientRect(); card.style.setProperty('--mx', `${e.clientX - r.left}px`); card.style.setProperty('--my', `${e.clientY - r.top}px`);
  }, { passive: true });
})();
