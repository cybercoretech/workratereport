// Takes shows down the day after their last day, and shows the next big one.
(() => {
  const now = new Date(), today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const past = (el) => el.dataset.until < today;
  document.querySelectorAll('li[data-until]').forEach((el) => { el.hidden = past(el); });
  const big = [...document.querySelectorAll('[data-next]')], first = big.find((el) => !past(el));
  big.forEach((el) => { el.hidden = el !== first; });
  const empty = document.querySelector('[data-soon-empty]');
  if (empty) empty.hidden = Boolean(document.querySelector('li[data-until]:not([hidden])'));
})();
