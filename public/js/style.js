/* The style page: the real value beside each color, and the phone view. */
(() => {
  const chips = document.querySelectorAll('[data-swatch]');
  if (!chips.length) return;
  const dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const hex = (color) => { dot.clearRect(0, 0, 1, 1); dot.fillStyle = color; dot.fillRect(0, 0, 1, 1); return `#${[...dot.getImageData(0, 0, 1, 1).data].slice(0, 3).map((n) => n.toString(16).padStart(2, '0')).join('')}`; };
  const read = () => chips.forEach((el) => {
    const s = getComputedStyle(el.closest('li').querySelector('.sp-chip'));
    el.textContent = `${el.dataset.swatch} ${s.backgroundImage === 'none' ? hex(s.backgroundColor) : 'a blend'}`;
  });
  read();
  // Both the style switch and the theme button change the page's own settings.
  new MutationObserver(() => requestAnimationFrame(read)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-board', 'data-theme', 'style'] });

  const form = document.querySelector('[data-phone]'), screen = document.querySelector('[data-screen]');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const [page, size] = form.querySelectorAll('select'), frame = document.createElement('iframe');
    frame.title = `${page.selectedOptions[0].text}, ${size.selectedOptions[0].text.toLowerCase()}`;
    frame.width = Number(size.value) + 20; frame.src = page.value;
    screen.replaceChildren(frame); screen.hidden = false;
  });
})();
