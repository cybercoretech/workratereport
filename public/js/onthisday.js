/* On this day: picks today's matches in the visitor's own time zone from
 * /data/on-this-day.json. Fills [data-otd] blocks; data-otd="small" is a short list of links.
 * With nothing on today's date, it shows the next date that has matches.
 */
(() => {
  const blocks = document.querySelectorAll('[data-otd]');
  if (!blocks.length) return;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const key = (d) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const label = (k) => { const [m, d] = k.split('-').map(Number); return `${MONTHS[m - 1]} ${d}`; };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  fetch('/data/on-this-day.json').then((r) => r.json()).then((data) => {
    const today = new Date();
    let k = key(today), exact = true;
    if (!data[k]) {
      exact = false;
      for (let i = 1; i <= 366 && !data[k]; i++) k = key(new Date(today.getFullYear(), today.getMonth(), today.getDate() + i));
    }
    const list = data[k] || [];
    const years = (y) => today.getFullYear() - y;
    const row = (m) => `<tr><td class="b-main"><h3><a href="/matches/${esc(m.id)}/">${esc(m.title)}</a></h3><p>${esc(m.event)}<span class="p-small">${esc(m.promo)}, ${m.year}</span></p></td><td class="b-num">${esc(m.promo)}</td><td class="b-num"><div data-mine="${esc(m.id)}">${m.mine != null ? `${esc(m.mine)}<br /><small>Darkstar</small>` : m.meltzer != null ? '' : '<small>Not rated</small>'}</div>${m.meltzer != null ? `<div>${esc(m.meltzer)}<br /><small>Meltzer</small></div>` : ''}</td><td class="b-last">${m.year}<br />${years(m.year) < 1 ? 'This year' : years(m.year) === 1 ? '1 year ago' : `${years(m.year)} years ago`}</td></tr>`;
    const html = list.length
      ? `<table class="b-table p-links"><thead><tr><th scope="col"><h2>${exact ? 'Today' : 'Coming up'}: ${label(k)}</h2></th><th scope="col" class="b-num">Promotion</th><th scope="col" class="b-num">Rating</th><th scope="col" class="b-last">Year</th></tr></thead><tbody>${list.map(row).join('')}</tbody></table><p class="p-more"><a href="/on-this-day/${k}/">All of ${label(k)}</a></p>`
      : '<p class="placeholder">No dated matches on the site yet.</p>';
    const small = list.length ? `<p>${exact ? 'Today' : 'Next up'}, ${label(k)}:</p><ul class="m-list">${list.slice(0, 4).map((m) => `<li><a href="/matches/${esc(m.id)}/">${esc(m.title)}</a> (${m.year})</li>`).join('')}</ul><p><a href="/on-this-day/">More days</a></p>` : html;
    blocks.forEach((b) => { b.innerHTML = b.dataset.otd === 'small' ? small : html; });
    globalThis.WRMember?.fillMine(); // Darkstar's ratings; when member.js loads later, it does this itself
    const h = document.querySelector('[data-otd-heading]');
    if (h) h.textContent = `${exact ? 'Today' : 'Next up'}: ${label(k)}`;
  }).catch(() => blocks.forEach((b) => { b.innerHTML = '<p class="placeholder">Couldn\'t load today\'s matches.</p>'; }));
})();
