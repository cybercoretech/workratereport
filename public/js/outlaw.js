// Outlaw Territory belts: the leather and color each visitor picks, kept in their browser.
(() => {
  const all = (q) => [...document.querySelectorAll(q)], leathers = all('[data-otw-leather]'), colors = all('[data-otw-color]');
  let leather = 'black', color = 'blue';
  const show = () => {
    leathers.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.otwLeather === leather)));
    colors.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.otwColor === color)));
    all('[data-otw-belt]').forEach((i) => { i.src = `/outlaw/belts/${i.dataset.otwBelt}-${leather}-${color}${'otwSmall' in i.dataset ? '-small' : ''}.webp`; });
  };
  const pick = (l, c) => { leather = l; color = c; show(); try { localStorage.setItem('wr-otw', `${l}-${c}`); } catch {} };
  leathers.forEach((b) => b.addEventListener('click', () => pick(b.dataset.otwLeather, color)));
  colors.forEach((b) => b.addEventListener('click', () => pick(leather, b.dataset.otwColor)));
  let saved = ''; try { saved = localStorage.getItem('wr-otw') || ''; } catch {}
  const [l, c] = saved.split('-');
  if (leathers.some((b) => b.dataset.otwLeather === l) && colors.some((b) => b.dataset.otwColor === c)) { leather = l; color = c; show(); }
})();
