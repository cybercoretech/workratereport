/* The Tryout on /join/ ([data-tryout]) and the team page ([data-crew]).
 * Talks to /api/tryout and /api/team. The server keeps the answers and the score.
 */
(() => {
  const M = window.WRMember, { json, esc, avatar } = M;
  const crew = document.querySelector('[data-crew]');
  const day = (t) => new Date(t * 1000).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  if (crew) json('/api/team').then((r) => {
    crew.innerHTML = r.ok ? r.team.map((m) => `<li><img src="${avatar(m.avatar)}" alt="" width="72" height="72"><div><b><a href="/u/${encodeURIComponent(m.handle)}/">${esc(m.name)}</a></b>${esc(m.roles.join(', '))}${m.since ? `<br>Since ${day(m.since)}` : ''}</div></li>`).join('') : '<li class="placeholder">The team list didn’t load. Reload the page to try again.</li>';
  });

  const desk = document.querySelector('[data-tryout]');
  if (!desk) return;
  const side = desk.querySelector('[data-side]'), block = desk.parentElement, ROLES = JSON.parse(document.getElementById('tryoutRoles').textContent);
  const HOURS = [['little', 'Less than an hour'], ['few', 'An hour or two'], ['more', 'Three hours or more'], ['varies', 'It changes']];
  const say = (...lines) => lines.map((l) => `<div class="h-say"><p>${l}</p></div>`).join('');
  const bar = (n, of) => `<div class="t-bar" aria-hidden="true">${Array.from({ length: of }, (_, i) => `<i${i < n ? ' class="is-on"' : ''}></i>`).join('')}</div>`;
  const MSG = '<p class="t-msg warn" role="alert"></p>', row = (html) => `<div class="t-row">${html}${MSG}</div>`;
  const options = (type, name, list, on = []) => `<div class="t-opts">${list.map(([v, w]) => `<label><input type="${type}" name="${name}" value="${esc(v)}"${on.includes(String(v)) ? ' checked' : ''}><span>${esc(w)}</span></label>`).join('')}</div>`;
  const send = (body) => json('/api/tryout', { method: 'POST', body: JSON.stringify(body) }).catch(() => ({ error: 'No connection. Try again.' }));
  let first = true;
  const wrong = (box, text) => { box.querySelector('.t-msg').textContent = text; };
  /** Sends, then draws what comes next. */
  async function go(button, body) {
    button.disabled = true;
    const r = await send(body);
    if (r.ok) return draw(r);
    button.disabled = false;
    wrong(button.closest('.t-row'), r.error || 'That didn’t work. Try again.');
  }
  function put(html) {
    side.innerHTML = html;
    if (!first) { side.focus({ preventScroll: true }); if (side.getBoundingClientRect().top < 0) side.scrollIntoView({ block: 'start' }); }
    first = false;
  }

  function begin(act) {
    act.innerHTML = `<label class="t-check"><input type="checkbox"> I’m 18 or older</label><button type="button" class="btn">Ring the bell</button>${MSG}`;
    act.querySelector('button').addEventListener('click', (ev) => (act.querySelector('input').checked ? go(ev.target, { action: 'start', adult: true }) : wrong(act, 'Tick the box first: the team is 18 or older.')));
  }
  function quiz(r) {
    put(`<div><p class="t-step">Question ${r.n} of ${r.of}</p>${bar(r.n, r.of)}</div><form class="t-set" novalidate><fieldset class="t-set"><legend class="t-q">${esc(r.question)}</legend>${options('radio', 'pick', r.choices.map((c, i) => [i, c]))}</fieldset>${row(`<button type="submit" class="btn">${r.n === r.of ? 'Finish' : 'Next question'}</button>`)}</form><p class="h-note">No going back once you answer. You’ll see your score at the end.</p>`);
    const form = side.querySelector('form');
    form.addEventListener('submit', (ev) => { ev.preventDefault(); const v = form.elements.pick.value; if (v === '') wrong(form, 'Pick one of the answers.'); else go(form.querySelector('button'), { action: 'answer', n: r.n, pick: Number(v) }); });
  }
  const score = (r, word, note) => `<div class="t-score"><b>${r.score}/${r.of}</b><p><strong>${word}</strong>${note}</p></div>${bar(r.score, r.of)}`;
  function passed(r) {
    put(`${score(r, 'You passed', `${r.pass} or more gets you through`)}${say(r.score === r.of ? 'Perfect score. I don’t see many of those.' : 'Clean match. You know your stuff.', 'Now tell me about yourself. Four quick ones, and none of them are graded.')}${row('<button type="button" class="linkish" data-leave>Withdraw</button><button type="button" class="btn">Keep going</button>')}`);
    leaving(side);
    side.querySelector('.btn').addEventListener('click', () => about(0));
  }
  const mine = { roles: [], about: '', link: '', hours: '' };
  const STEPS = [
    ['What do you want to do? Pick as many as you like.', () => options('checkbox', 'roles', ROLES.map((x) => [x.id, x.name]), mine.roles), (f) => { mine.roles = [...f.querySelectorAll('[name=roles]:checked')].map((x) => x.value); return mine.roles.length ? '' : 'Pick at least one.'; }],
    ['What have you done, or what would you like to do for us?', () => `<textarea class="t-area" name="about" maxlength="1000" aria-label="Your answer">${esc(mine.about)}</textarea>`, (f) => { mine.about = f.elements.about.value; return mine.about.trim().length >= 10 ? '' : 'Give us a sentence or two.'; }],
    ['Got anything to show me? A link is plenty, and you can leave it empty.', () => `<input class="t-area" name="link" type="url" maxlength="300" placeholder="https://" aria-label="Link, optional" value="${esc(mine.link)}">`, (f) => { mine.link = f.elements.link.value.trim(); return !mine.link || /^https?:\/\/[^\s/]+\.\S+$/i.test(mine.link) ? '' : 'Links start with https://'; }],
    ['How much time do you have in a week?', () => options('radio', 'hours', HOURS, [mine.hours]), (f) => { mine.hours = f.elements.hours.value; return mine.hours ? '' : 'Pick one.'; }],
  ];
  function about(i) {
    const [ask, field, read] = STEPS[i], last = i === STEPS.length - 1;
    put(`<div><p class="t-step">About you, ${i + 1} of ${STEPS.length}</p>${bar(i + 1, STEPS.length)}</div>${say(ask)}<form class="t-set" novalidate>${field()}${row(`${i ? '<button type="button" class="btn ghost" data-back>Back</button>' : ''}<button type="submit" class="btn">${last ? 'Send it to Darkstar' : 'Next'}</button>`)}</form><p class="h-note">Only Darkstar sees your answers. If you’re turned down, we delete them.</p>`);
    const form = side.querySelector('form');
    form.querySelector('[data-back]')?.addEventListener('click', () => { read(form); about(i - 1); });
    form.addEventListener('submit', (ev) => { ev.preventDefault(); const no = read(form); if (no) wrong(form, no); else if (last) go(form.querySelector('[type=submit]'), { action: 'apply', ...mine }); else about(i + 1); });
  }
  /** A button that asks once more before it sends "leave". */
  function leaving(box) {
    const b = box.querySelector('[data-leave]');
    b.addEventListener('click', () => { if (b.dataset.sure) go(b, { action: 'leave' }); else { b.dataset.sure = '1'; b.textContent = 'Really? This deletes your tryout.'; } });
  }
  function contract(r) {
    const name = esc(M.me?.display_name || M.me?.handle || ''), done = r.state === 'signed', jobs = r.roles.map((x) => `<b>${esc(x)}</b>`), list = jobs.length > 1 ? `${jobs.slice(0, -1).join(', ')} and ${jobs.at(-1)}` : jobs[0];
    block.innerHTML = `<div class="t-contract"><div class="t-paper"><img src="/brand/wrw-logo.webp?v=purple" alt=""><h3 tabindex="-1">Welcome to the team</h3><p>This makes it official between <b>The Workrate Report</b> and <b>${name}</b>, signing on as ${list}.</p>
      <ul><li>I’ll check my facts and name my sources.</li><li>I’ll only share work that’s mine to share.</li><li>I’ll follow the house rules, in the ring and out.</li><li>I’m a volunteer, and I can leave any time.</li><li>My name and what I do go on the Team page.</li></ul>
      <div class="t-sign"><p><span>${done ? name : ''}</span>${done ? `Signed ${day(r.since)}` : 'Your name goes here'}</p><p><span>Darkstar</span>WRW Champion</p></div></div>
      <div class="t-under">${row(`<button type="button" class="linkish" data-leave>${done ? 'Leave the team' : 'No thanks'}</button>${done ? '<a class="btn" href="/team/">Meet the team</a>' : '<button type="button" class="btn" data-sign>Sign it</button>'}`)}</div></div>`;
    leaving(block);
    block.querySelector('[data-sign]')?.addEventListener('click', (ev) => go(ev.target, { action: 'sign' }));
    if (done && !first) block.querySelector('h3').focus();
    first = false;
  }

  function draw(r) {
    if (r.state === 'quiz') return quiz(r);
    if (r.state === 'passed') return passed(r);
    if (r.state === 'offered' || r.state === 'signed') return contract(r);
    if (r.state === 'applied') { put(`${score(r, 'You’re in the back', 'Your tryout is with Darkstar')}${say('Nice work. Darkstar has your tryout now. You’ll get a message here on the site either way.')}${row('<button type="button" class="linkish" data-leave>Withdraw</button>')}`); return leaving(side); }
    if (r.state === 'failed' || r.state === 'declined') {
      const when = r.ready ? 'You can go again now.' : `You can try again on ${day(r.again)}.`;
      put(`${r.state === 'failed' ? score(r, 'Not this time', `You need ${r.pass} to get through`) : ''}${say(r.state === 'failed' ? `Close the book on this one, not on the team. ${when}` : `Thanks for trying out. It wasn’t a match this time. ${when}`)}<div class="t-row" data-act></div>`);
      if (r.ready) begin(side.querySelector('[data-act]'));
      return;
    }
    const act = side.querySelector('[data-act]');
    if (!act || !side.isConnected) return location.reload(); // the contract took the desk’s place
    first = false;
    if (r.state === 'closed') act.innerHTML = '<p class="t-msg">Tryouts aren’t open yet. Check back soon.</p>';
    else if (!r.signedIn) act.innerHTML = '<a class="btn" href="/account/?return=%2Fjoin%2F">Sign in to try out</a>';
    else begin(act);
  }
  Promise.all([json('/api/tryout'), M.ready]).then(([r]) => { if (r.ok) draw(r); else throw r; }).catch(() => { const act = side.querySelector('[data-act]'); if (act) act.innerHTML = '<p class="t-msg">The tryout didn’t load. Reload the page to try again.</p>'; });
})();
