/* The "Type a name" box: shows only the rows whose name has every word you typed, in any order.
 * Accents and quotes don't matter. Folded groups open while you search and fold again after. */
(() => {
  const form = document.querySelector('.b-find');
  if (!form) return;
  const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f"'’“”.]/g, '').toLowerCase();
  const input = form.querySelector('input'), out = form.querySelector('[data-find-count]');
  const rows = [...document.querySelectorAll('[data-find]')].map((el) => ({ el, name: plain(el.dataset.find) }));
  const groups = [...document.querySelectorAll('[data-find-group]')];
  const jump = document.querySelector('.p-jump');
  const find = () => {
    const words = plain(input.value).split(/\s+/).filter(Boolean);
    let n = 0;
    for (const { el, name } of rows) { const on = words.every((w) => name.includes(w)); el.hidden = !on; n += on; }
    for (const g of groups) {
      const any = Boolean(g.querySelector('[data-find]:not([hidden])'));
      g.hidden = !any;
      if (g.tagName === 'DETAILS') g.open = words.length > 0 && any;
    }
    // A box of credits with nothing left in it goes too.
    document.querySelectorAll('.p-block:has([data-find])').forEach((b) => { b.hidden = !b.querySelector('[data-find]:not([hidden])'); });
    if (jump) jump.hidden = words.length > 0;
    out.textContent = !words.length ? '' : n ? `${n} found` : 'Nobody by that name here. Check the spelling, or try just a last name.';
  };
  form.addEventListener('submit', (e) => e.preventDefault());
  input.addEventListener('input', find);
  form.hidden = false;
  if (input.value) find();
})();
