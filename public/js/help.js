/* The Manager: asks /api/help which written answer fits, and shows it from the page.
 * If the model is down or busy, a plain word match does the job instead.
 */
(() => {
  const LITTLE = new Set('a an and am any are at be been by can cant come could did do does dont for from get got had has have help how i if im in is isnt it its ive just me my need no not of on or please so some that the their them there they this to up us use want was we what whats when where which who why will with won wont would you your'.split(' '));
  const SAME = { pic: 'picture', photo: 'picture', image: 'picture', thread: 'topic', login: 'sign', log: 'sign', username: 'name', nickname: 'name', pfp: 'avatar', remove: 'delete', erase: 'delete', championship: 'belt', champion: 'belt', title: 'belt', clip: 'video', youtube: 'video', color: 'theme', colour: 'theme', donation: 'donate' };
  const words = (s) => [...new Set(s.toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/).filter((w) => w && !LITTLE.has(w)).map((w) => (w.length > 3 ? w.replace(/(?<!s)s$/, '') : w)).map((w) => SAME[w] || w))];
  /** Shared words, rare ones counting more. Needs at least half of what was asked to fit. */
  const match = (q, items) => {
    const asked = words(q), lines = items.map((x) => [x.q, ...x.ask].map(words));
    if (!asked.length) return { answer: null, near: [] };
    const rare = (w) => 1 / (1 + lines.filter((l) => l.some((t) => t.includes(w))).length), all = asked.reduce((s, w) => s + rare(w), 0);
    const found = items.map((x, i) => ({ id: x.id, n: Math.max(...lines[i].map((t) => { const hit = asked.filter((w) => t.includes(w)); return hit.reduce((s, w) => s + rare(w), 0) / all + (hit.length / (t.length || 1)) * 0.2; })) }))
      .filter((x) => x.n >= 0.4).sort((a, b) => b.n - a.n);
    const sure = found[0]?.n >= 0.5;
    return { answer: sure ? found[0].id : null, near: found.slice(sure ? 1 : 0, 3).map((x) => x.id) };
  };
  window.WRHelp = { match };

  const desk = document.getElementById('manager');
  if (!desk) return;
  const items = JSON.parse(document.getElementById('helpItems').textContent), by = Object.fromEntries(items.map((x) => [x.id, x]));
  const talk = desk.querySelector('[data-talk]'), pick = desk.querySelector('[data-pick]'), form = desk.querySelector('form'), input = form.elements.q;
  const OPEN = ['I’m on it.', 'Easy one, champ.', 'Consider it handled.', 'I know a guy. It’s me.'];
  let turn = 0, busy = false;
  const add = (who, ...parts) => {
    const box = document.createElement('div'); box.className = who; box.append(...parts); talk.append(box);
    talk.scrollTo({ top: box.offsetTop - talk.offsetTop - 8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    return box;
  };
  const p = (text) => Object.assign(document.createElement('p'), { textContent: text });
  const chips = (ids) => {
    pick.replaceChildren(...ids.map((id) => {
      const li = document.createElement('li'), b = Object.assign(document.createElement('button'), { type: 'button', className: 'b-btn', textContent: by[id].q });
      b.onclick = () => { if (busy) return; add('h-you', p(by[id].q)); reply({ answer: id, near: items.filter((x) => x.id !== id && x.group === by[id].group).slice(0, 2).map((x) => x.id) }); input.focus({ preventScroll: true }); };
      li.append(b); return li;
    }));
    pick.hidden = !ids.length;
  };
  const start = () => [...pick.querySelectorAll('[data-id]')].map((b) => b.dataset.id);
  const first = start();
  const reply = ({ answer, near }) => {
    if (answer && by[answer]) {
      add('h-say', p(OPEN[turn++ % OPEN.length]), ...document.getElementById(answer).querySelector('.h-a').cloneNode(true).childNodes);
      chips(near.filter((id) => by[id]));
    } else if (near.length) {
      add('h-say', ...document.getElementById('helpMaybe').content.cloneNode(true).childNodes); chips(near.filter((id) => by[id]));
    } else {
      add('h-say', ...document.getElementById('helpNone').content.cloneNode(true).childNodes); chips(first);
    }
  };
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const q = input.value.trim();
    if (busy || q.length < 2) { input.focus(); return; }
    busy = true; input.value = ''; pick.hidden = true;
    add('h-you', p(q));
    const wait = add('h-say h-wait', p('Making a call…'));
    let r = null;
    try {
      const res = await fetch('/api/help', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ q }), signal: AbortSignal.timeout(6000) });
      if (res.ok) r = await res.json();
    } catch { /* the word match below takes over */ }
    wait.remove(); busy = false;
    reply(r?.ok ? r : match(q, items));
  });
  chips(first);
  form.hidden = false;
  /** Links such as /help/#delete-account open that answer. */
  const jump = () => { const d = by[location.hash.slice(1)] && document.getElementById(location.hash.slice(1)); if (d) { d.open = true; d.scrollIntoView(); } };
  addEventListener('hashchange', jump); jump();
})();
