/* The Workrate Report: Author's Desk (owner only).
 * Talks to /api/desk/* (Cloudflare Pages Functions). Publishing commits a
 * Markdown file to GitHub; Cloudflare rebuilds the site in about a minute.
 * Unsaved work is kept in this browser (localStorage) until it's published.
 */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const api = async (path, opts = {}) => {
    const res = await fetch(`/api/desk/${path}`, {
      credentials: 'same-origin',
      ...opts,
      headers: { 'content-type': 'application/json', ...(opts.headers || {}) },
    });
    let body = {};
    try { body = await res.json(); } catch {}
    return { status: res.status, ...body };
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const stars = (r) => {
    if (r === null) return '<span class="unrated">Not rated yet</span>';
    if (r === 'dud') return '<span class="stamp is-in">DUD</span>';
    if (r < 0) return `<span class="stamp is-in">MINUS ${-r}★</span>`;
    return `<span class="stars lg is-in" style="--r:${Math.min(5, r) / 5}"><span class="stars-row"><i></i></span>${r > 5 ? `<span class="star-purple" style="--p:${r - 5}"><i></i></span>` : ''}<span class="stars-text">${Number(r).toFixed(2)} / ${r > 5 ? 6 : 5}</span></span>`;
  };

  const login = $('#deskLogin'), app = $('#deskApp'), form = $('#matchForm');
  let catalog = { promotions: [], wrestlers: [], dna: [], matches: [] };
  let current = null;          // match id being edited, or null for new
  let chosen = [];             // wrestler ids
  let my = { mode: 'none', value: 0 };

  /* ---------- session ---------- */
  async function boot() {
    const s = await api('session');
    if (s.status === 503) { login.hidden = false; $('#loginMsg').textContent = s.error; $('#loginForm button').disabled = true; return; }
    if (!s.ok) { login.hidden = false; $('input[name=password]', login).focus(); return; }
    if (!s.publishing) { $('#configMsg').hidden = false; $('#configMsg').textContent = 'Publishing is not set up yet: the GitHub token (DESK_GITHUB_TOKEN) is missing. You can write, and drafts are kept in this browser.'; }
    login.hidden = true; app.hidden = false;
    await loadCatalog();
    openMatch(null);
    loadLog();
  }

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#loginMsg');
    msg.textContent = 'Checking…';
    const r = await api('login', { method: 'POST', body: JSON.stringify({ password: e.target.elements.password.value }) });
    e.target.elements.password.value = '';
    if (r.ok) { msg.textContent = ''; boot(); return; }
    msg.textContent = r.status === 429 ? r.error : `${r.error || 'Sign-in failed'}${r.attemptsLeft !== undefined ? ` (${r.attemptsLeft} tries left)` : ''}`;
  });
  $('#logout').addEventListener('click', async () => { await api('logout', { method: 'POST', body: '{}' }); location.reload(); });

  /* ---------- catalog + lists ---------- */
  async function loadCatalog() {
    catalog = await (await fetch('/data/catalog.json', { cache: 'no-store' })).json();
    try {
      // Matches/wrestlers published since the last deploy live here until the rebuild lands.
      const extra = JSON.parse(localStorage.getItem('wr-desk-recent') || '{}');
      for (const w of extra.wrestlers || []) if (!catalog.wrestlers.some((x) => x.id === w.id)) catalog.wrestlers.push(w);
      for (const m of extra.matches || []) {
        const i = catalog.matches.findIndex((x) => x.id === m.id);
        if (i === -1) catalog.matches.unshift(m); else if (m.at > Date.parse(catalog.built)) catalog.matches[i] = m;
      }
    } catch {}
    $('#promotionSelect').innerHTML = catalog.promotions.map((p) => `<option value="${esc(p.id)}">${esc(p.short)} · ${esc(p.name)}</option>`).join('');
    $('#addWrestlerPromos').innerHTML = catalog.promotions.map((p) => `<label class="check"><input type="checkbox" name="promo" value="${esc(p.id)}" /> ${esc(p.short)}</label>`).join('');
    $('#wrestlerOptions').innerHTML = catalog.wrestlers.map((w) => `<option value="${esc(w.name)}"></option>`).join('');
    $('#dnaBoxes').innerHTML = catalog.dna.map((d) => `<label class="check"><input type="checkbox" name="dna" value="${esc(d.id)}" /> ${esc(d.title)}</label>`).join('') || '<span class="desk-hint">No pairings yet.</span>';
    renderList();
  }
  function remember(kind, item) {
    try {
      const extra = JSON.parse(localStorage.getItem('wr-desk-recent') || '{}');
      extra[kind] = [item, ...(extra[kind] || []).filter((x) => x.id !== item.id)].slice(0, 50);
      localStorage.setItem('wr-desk-recent', JSON.stringify(extra));
    } catch {}
  }

  function renderList() {
    const q = $('#matchSearch').value.toLowerCase().trim();
    const list = catalog.matches.filter((m) => !q || `${m.data.title} ${m.data.event} ${m.data.date}`.toLowerCase().includes(q));
    $('#matchList').innerHTML = list.map((m) => `
      <li><button type="button" data-open="${esc(m.id)}" aria-current="${m.id === current}">
        <b>${esc(m.data.title)}</b><span>${esc(m.data.event)} · ${esc(m.data.date)}</span>
        <em>${m.data.my_rating === null ? 'Not rated' : m.data.my_rating === 'dud' ? 'DUD' : `${Number(m.data.my_rating).toFixed(2)}★`}${m.body ? ' · reviewed' : ''}</em>
      </button></li>`).join('') || '<li class="desk-hint">No matches found.</li>';
  }
  $('#matchSearch').addEventListener('input', renderList);
  $('#matchList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-open]');
    if (b) openMatch(b.dataset.open);
  });
  $('#newMatch').addEventListener('click', () => openMatch(null));

  async function loadLog() {
    const r = await api('log');
    $('#publishLog').innerHTML = (r.entries || []).map((x) => `<li>${esc(new Date(x.at * 1000).toLocaleString())}: ${esc(x.title)}</li>`).join('') || '<li class="desk-hint">Nothing yet.</li>';
  }

  /* ---------- form ---------- */
  const lines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);
  let kept = {};
  const draftKey = () => `wr-desk-draft:${current || 'new'}`;

  function fill(d, body) {
    for (const k of ['title', 'date', 'event', 'venue', 'duration', 'title_match', 'result', 'summary']) form.elements[k].value = d[k] ?? '';
    form.elements.promotion.value = d.promotion || catalog.promotions[0]?.id || '';
    form.elements.era.value = d.era || 'modern';
    form.elements.type.value = [...form.elements.type.options].some((o) => o.value === d.type) ? d.type : (d.type ? 'other' : 'singles');
    form.elements.meltzer_rating.value = d.meltzer_rating ?? '';
    $$('[data-site]').forEach((i) => { const o = (d.other_ratings || []).find((x) => x.site === i.dataset.site); i.value = o?.score ?? ''; $(`[data-site-url="${i.dataset.site}"]`).value = o?.url ?? ''; });
    // The form has no boxes for these, so they ride along and publishing keeps them.
    kept = { picked_by: d.picked_by || [], also: d.also || [], video_note: d.video_note };
    form.elements.youtube.value = d.youtube ?? '';
    form.elements.where_to_watch.value = (d.where_to_watch || []).join('\n');
    form.elements.tags.value = (d.tags || []).join(', ');
    form.elements.verify.value = (d.verify || []).join('\n');
    form.elements.featured.checked = Boolean(d.featured);
    $$('input[name=dna]').forEach((c) => { c.checked = (d.dna || []).includes(c.value); });
    form.elements.body.value = body ?? '';
    chosen = [...(d.wrestlers || [])];
    const r = d.my_rating ?? null;
    my = r === null ? { mode: 'none', value: 0 } : r === 'dud' ? { mode: 'dud', value: 0 } : r < 0 ? { mode: 'negative', value: -r } : { mode: 'stars', value: r };
    renderChips(); renderRating(); renderYt(); renderPreview();
  }

  function openMatch(id) {
    current = id;
    const m = id && catalog.matches.find((x) => x.id === id);
    $('#formMode').textContent = m ? `Editing · ${m.id}` : 'New match';
    fill(m ? m.data : {}, m ? m.body : '');
    $('#saveMsg').textContent = '';
    let draft = null;
    try { draft = JSON.parse(localStorage.getItem(draftKey()) || 'null'); } catch {}
    if (draft) {
      fill(draft.data, draft.body);
      $('#draftNote').innerHTML = 'Restored your unpublished draft. <button type="button" class="linkish" id="discardDraft">Discard it</button>';
      $('#discardDraft').addEventListener('click', () => { try { localStorage.removeItem(draftKey()); } catch {} openMatch(current); });
    } else $('#draftNote').textContent = '';
    renderList();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function collect() {
    const melt = form.elements.meltzer_rating.value.trim().toLowerCase();
    return {
      title: form.elements.title.value, date: form.elements.date.value, promotion: form.elements.promotion.value, event: form.elements.event.value,
      venue: form.elements.venue.value, wrestlers: chosen, era: form.elements.era.value, type: form.elements.type.value,
      title_match: form.elements.title_match.value, duration: form.elements.duration.value, result: form.elements.result.value,
      my_rating: my.mode === 'none' ? null : my.mode === 'dud' ? 'dud' : my.mode === 'negative' ? -Math.abs(Number($('#negValue').value)) : my.value,
      meltzer_rating: melt === '' ? null : melt === 'dud' ? 'dud' : Number(melt),
      other_ratings: $$('[data-site]').map((i) => ({ site: i.dataset.site, score: i.value.trim(), url: $(`[data-site-url="${i.dataset.site}"]`).value.trim() })).filter((x) => x.score || x.url), ...kept,
      youtube: form.elements.youtube.value.trim() || null, where_to_watch: lines(form.elements.where_to_watch.value),
      dna: $$('input[name=dna]:checked').map((c) => c.value),
      tags: form.elements.tags.value.split(',').map((t) => t.trim()).filter(Boolean),
      featured: form.elements.featured.checked, summary: form.elements.summary.value, verify: lines(form.elements.verify.value),
    };
  }

  let draftTimer = 0;
  form.addEventListener('input', () => {
    renderPreview(); renderYt();
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      try { localStorage.setItem(draftKey(), JSON.stringify({ data: collect(), body: form.elements.body.value, at: Date.now() })); } catch {}
      $('#draftNote').textContent = 'Draft saved in this browser.';
    }, 600);
  });

  /* ---------- wrestlers ---------- */
  function renderChips() {
    $('#wrestlerChips').innerHTML = chosen.map((id) => {
      const w = catalog.wrestlers.find((x) => x.id === id);
      return `<li><span class="chip">${esc(w ? w.name : id)} <button type="button" data-drop="${esc(id)}" aria-label="Remove ${esc(w ? w.name : id)}">×</button></span></li>`;
    }).join('');
  }
  $('#wrestlerChips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-drop]');
    if (!b) return;
    chosen = chosen.filter((x) => x !== b.dataset.drop);
    renderChips(); form.dispatchEvent(new Event('input'));
  });
  // Turn whatever is typed in the Wrestlers box into chips. Accepts several
  // names separated by commas. Known names are added; the first unknown one
  // opens "Add a wrestler" when `ask` is true, and is reported otherwise.
  function takeTyped({ ask }) {
    const input = $('#wrestlerInput');
    const names = input.value.split(',').map((x) => x.trim()).filter(Boolean);
    if (!names.length) return { unknown: [] };
    const unknown = [];
    for (const v of names) {
      const w = catalog.wrestlers.find((x) => x.name.replace(/"/g, '').toLowerCase() === v.replace(/"/g, '').toLowerCase() || x.id === v.toLowerCase());
      if (w) { if (!chosen.includes(w.id)) chosen.push(w.id); } else unknown.push(v);
    }
    input.value = unknown.join(', ');
    renderChips(); form.dispatchEvent(new Event('input'));
    if (unknown.length && ask) {
      $('#addWrestlerForm').elements.name.value = unknown[0];
      $('#addWrestlerMsg').textContent = '';
      $$('#addWrestlerForm input[type=checkbox]').forEach((c) => { c.checked = c.value === form.elements.era.value || c.value === form.elements.promotion.value; });
      $('#addWrestler').showModal();
    }
    return { unknown };
  }
  $('#wrestlerInput').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    takeTyped({ ask: true });
  });
  // Picking from the suggestions list, or leaving the box, adds known names too.
  $('#wrestlerInput').addEventListener('change', () => takeTyped({ ask: false }));

  $('#addWrestlerForm').addEventListener('submit', async (e) => {
    if (e.submitter?.value !== 'add') return;
    e.preventDefault();
    const f = e.target;
    $('#addWrestlerMsg').textContent = 'Adding…';
    const r = await api('wrestler', { method: 'POST', body: JSON.stringify({
      name: f.elements.name.value, eras: $$('input[name=era]:checked', f).map((c) => c.value), promotions: $$('input[name=promo]:checked', f).map((c) => c.value),
    }) });
    if (!r.ok) { $('#addWrestlerMsg').textContent = r.error || 'Could not add'; return; }
    const w = { id: r.id, name: f.elements.name.value.trim(), eras: [] };
    if (!catalog.wrestlers.some((x) => x.id === w.id)) { catalog.wrestlers.push(w); remember('wrestlers', w); }
    if (!chosen.includes(w.id)) chosen.push(w.id);
    $('#wrestlerInput').value = '';
    $('#addWrestler').close();
    renderChips(); form.dispatchEvent(new Event('input'));
  });

  /* ---------- rating control ---------- */
  function renderRating() {
    $$('[data-my]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.my === my.mode)));
    const starsMode = my.mode === 'stars';
    $('#myRange').disabled = !starsMode;
    $('#myExact').disabled = !starsMode;
    $$('[data-nudge]').forEach((b) => { b.disabled = !starsMode; });
    $('#myRange').value = String(my.value);
    if (document.activeElement !== $('#myExact')) $('#myExact').value = my.value.toFixed(2);
    $('#negField').hidden = my.mode !== 'negative';
    if (my.mode === 'negative') $('#negValue').value = String(my.value || 1);
    const r = my.mode === 'none' ? null : my.mode === 'dud' ? 'dud' : my.mode === 'negative' ? -Math.abs(Number($('#negValue').value)) : my.value;
    $('#myPreview').innerHTML = stars(r);
  }
  $$('[data-my]').forEach((b) => b.addEventListener('click', () => {
    my.mode = b.dataset.my;
    if (my.mode === 'stars' && !my.value) my.value = 3;
    renderRating(); form.dispatchEvent(new Event('input'));
  }));
  // 0.01 precision: slider for feel, exact box for typing, nudges for fine-tuning.
  const setMy = (v) => {
    my.value = Math.min(6, Math.max(0, Math.round(Number(v) * 100) / 100 || 0));
    renderRating(); form.dispatchEvent(new Event('input'));
  };
  $('#myRange').addEventListener('input', (e) => setMy(e.target.value));
  $('#myExact').addEventListener('input', (e) => { if (e.target.value !== '') setMy(e.target.value); });
  $('#myExact').addEventListener('blur', () => renderRating());
  $$('[data-nudge]').forEach((b) => b.addEventListener('click', () => setMy(my.value + Number(b.dataset.nudge))));
  $('#negValue').addEventListener('input', (e) => { my.value = Number(e.target.value); renderRating(); });

  /* ---------- previews ---------- */
  function ytId(s) {
    s = s.trim();
    if (/^[\w-]{11}$/.test(s)) return s;
    const m = s.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/);
    return m ? m[1] : null;
  }
  function renderYt() {
    const v = form.elements.youtube.value, id = ytId(v), box = $('#ytPreview');
    box.hidden = !v.trim();
    box.innerHTML = id ? `<img src="https://i.ytimg.com/vi/${id}/mqdefault.jpg" alt="" width="240" height="135" /><span>Video ID <code>${id}</code></span>` : '<span class="desk-msg warn">That doesn\'t look like a YouTube link.</span>';
  }
  function inline(s) {
    return esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');
  }
  function renderPreview() {
    const text = form.elements.body.value.trim();
    $('#reviewPreview').innerHTML = text ? text.split(/\n\s*\n/).map((p) => `<p>${inline(p).replace(/\n/g, '<br />')}</p>`).join('') : '<p class="muted">Your review will appear here.</p>';
    const words = text ? text.split(/\s+/).length : 0;
    $('#wordCount').textContent = `${words} ${words === 1 ? 'word' : 'words'}`;
  }

  /* ---------- wait for the rebuild ---------- */
  // Cloudflare needs about a minute to rebuild after a publish. Watch the
  // site's build time (catalog.json "built") so links only appear once the
  // new version is actually live, for new pages and edits alike.
  function whenLive(msgEl, pageUrl, commitUrl, label) {
    const started = Date.now();
    const link = `<a href="${esc(pageUrl)}" target="_blank" rel="noopener">view ${label}</a> · <a href="${esc(commitUrl)}" target="_blank" rel="noopener">commit</a>`;
    msgEl.className = 'desk-msg ok';
    msgEl.innerHTML = `✅ Published. Building the site… <span class="muted">(usually about a minute)</span>`;
    const tick = async () => {
      try {
        const c = await (await fetch('/data/catalog.json', { cache: 'no-store' })).json();
        if (Date.parse(c.built) >= started - 5000) { msgEl.innerHTML = `✅ Live now: ${link}`; return; }
      } catch {}
      if (Date.now() - started > 5 * 60 * 1000) { msgEl.className = 'desk-msg warn'; msgEl.innerHTML = `Published, but the site hasn't rebuilt after 5 minutes. Check the Cloudflare dashboard. ${link}`; return; }
      setTimeout(tick, 8000);
    };
    setTimeout(tick, 20000);
  }

  /* ---------- publish ---------- */
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#saveMsg'), btn = $('#publishBtn');
    // A name typed but not yet turned into a chip still counts.
    const { unknown } = takeTyped({ ask: false });
    if (unknown.length) {
      msg.className = 'desk-msg warn';
      msg.textContent = `"${unknown[0]}" isn't on the site yet. Press Enter in the Wrestlers box to add them, then publish.`;
      $('#wrestlerInput').focus();
      return;
    }
    btn.disabled = true; msg.className = 'desk-msg'; msg.textContent = 'Publishing…';
    const data = collect();
    const r = await api('match', { method: 'PUT', body: JSON.stringify({ id: current, create: !current, data, body: form.elements.body.value }) });
    btn.disabled = false;
    if (r.status === 401) { msg.textContent = 'Your session ended. Sign in again; your draft is safe in this browser.'; app.hidden = true; login.hidden = false; return; }
    if (!r.ok) {
      msg.className = 'desk-msg warn';
      msg.innerHTML = `${esc(r.error || 'Publishing failed')}${r.errors ? `<ul>${r.errors.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`;
      return;
    }
    try { localStorage.removeItem(draftKey()); } catch {}
    const entry = { id: r.id, data, body: form.elements.body.value.trim(), at: Date.now() };
    const i = catalog.matches.findIndex((x) => x.id === r.id);
    if (i === -1) catalog.matches.unshift(entry); else catalog.matches[i] = entry;
    remember('matches', entry);
    current = r.id;
    $('#formMode').textContent = `Editing · ${r.id}`;
    $('#draftNote').textContent = '';
    if (r.unchanged) { msg.className = 'desk-msg ok'; msg.textContent = 'No changes to publish.'; }
    else whenLive(msg, r.pageUrl, r.commitUrl, 'the page');
    renderList(); loadLog();
  });

  /* ---------- columns tab ---------- */
  const cform = $('#columnForm');
  let currentColumn = null;
  const setTab = (tab) => {
    $$('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    $('#matchPane').hidden = tab !== 'matches';
    $('#columnPane').hidden = tab !== 'columns';
    $('#newMatch').hidden = tab !== 'matches';
    $('#newColumn').hidden = tab !== 'columns';
    $('#deskTitle').textContent = tab === 'columns' ? 'Write a column' : 'Write a review';
    if (tab === 'columns') { renderColumns(); if (!currentColumn) openColumn(null); }
  };
  $$('[data-tab]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
  $('#newColumn').addEventListener('click', () => openColumn(null));

  function renderColumns() {
    const list = catalog.columns || [];
    $('#columnList').innerHTML = list.map((c) => `<li><button type="button" data-col="${esc(c.id)}" aria-current="${c.id === currentColumn}"><b>${esc(c.data.title)}</b><span>${esc(c.data.series === 'analysis' ? 'Analysis' : 'I Was There')} · ${esc(c.data.date)}</span></button></li>`).join('') || '<li class="desk-hint">No columns yet. Write the first one.</li>';
  }
  $('#columnList').addEventListener('click', (e) => { const b = e.target.closest('[data-col]'); if (b) openColumn(b.dataset.col); });

  function openColumn(id) {
    currentColumn = id;
    const c = id && (catalog.columns || []).find((x) => x.id === id);
    const d = c ? c.data : { date: new Date().toISOString().slice(0, 10), series: 'i-was-there' };
    for (const k of ['title', 'date', 'summary']) cform.elements[k].value = d[k] ?? '';
    cform.elements.series.value = d.series || 'i-was-there';
    cform.elements.matches.value = (d.matches || []).join('\n');
    cform.elements.wrestlers.value = (d.wrestlers || []).join('\n');
    cform.elements.featured.checked = Boolean(d.featured);
    cform.elements.body.value = c ? c.body : '';
    let draft = null;
    try { draft = JSON.parse(localStorage.getItem(`wr-desk-col:${id || 'new'}`) || 'null'); } catch {}
    if (draft) { for (const [k, v] of Object.entries(draft)) if (cform.elements[k]) { if (cform.elements[k].type === 'checkbox') cform.elements[k].checked = v; else cform.elements[k].value = v; } }
    $('#columnMode').textContent = c ? `Editing · ${c.id}` : 'New column';
    $('#columnMsg').textContent = draft ? 'Restored your unpublished draft.' : '';
    renderColumnPreview(); renderColumns();
  }
  function renderColumnPreview() {
    const text = cform.elements.body.value.trim();
    $('#columnPreview').innerHTML = text ? text.split(/\n\s*\n/).map((p) => `<p>${inline(p).replace(/\n/g, '<br />')}</p>`).join('') : '<p class="muted">Your column will appear here.</p>';
    const words = text ? text.split(/\s+/).length : 0;
    $('#columnWords').textContent = `${words} ${words === 1 ? 'word' : 'words'}`;
  }
  let colTimer = 0;
  cform.addEventListener('input', () => {
    renderColumnPreview();
    clearTimeout(colTimer);
    colTimer = setTimeout(() => {
      const d = {}; for (const el of cform.elements) if (el.name) d[el.name] = el.type === 'checkbox' ? el.checked : el.value;
      try { localStorage.setItem(`wr-desk-col:${currentColumn || 'new'}`, JSON.stringify(d)); } catch {}
    }, 600);
  });
  cform.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#columnMsg'), btn = $('#columnPublish');
    btn.disabled = true; msg.className = 'desk-msg'; msg.textContent = 'Publishing…';
    const data = {
      title: cform.elements.title.value, date: cform.elements.date.value, series: cform.elements.series.value,
      summary: cform.elements.summary.value, matches: lines(cform.elements.matches.value), wrestlers: lines(cform.elements.wrestlers.value),
      featured: cform.elements.featured.checked,
    };
    const r = await api('column', { method: 'PUT', body: JSON.stringify({ id: currentColumn, create: !currentColumn, data, body: cform.elements.body.value }) });
    btn.disabled = false;
    if (r.status === 401) { msg.textContent = 'Your session ended. Sign in again; your draft is safe in this browser.'; app.hidden = true; login.hidden = false; return; }
    if (!r.ok) { msg.className = 'desk-msg warn'; msg.innerHTML = `${esc(r.error || 'Publishing failed')}${r.errors ? `<ul>${r.errors.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`; return; }
    try { localStorage.removeItem(`wr-desk-col:${currentColumn || 'new'}`); } catch {}
    catalog.columns = catalog.columns || [];
    const entry = { id: r.id, data, body: cform.elements.body.value.trim() };
    const i = catalog.columns.findIndex((x) => x.id === r.id);
    if (i === -1) catalog.columns.unshift(entry); else catalog.columns[i] = entry;
    currentColumn = r.id;
    $('#columnMode').textContent = `Editing · ${r.id}`;
    if (r.unchanged) { msg.className = 'desk-msg ok'; msg.textContent = 'No changes to publish.'; }
    else whenLive(msg, r.pageUrl, r.commitUrl, 'the column');
    renderColumns(); loadLog();
  });

  boot();
})();
