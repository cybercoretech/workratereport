/* The Workrate Report: the forum.
 * [data-forum="front|room|thread|new|mod"] on forum pages, and
 * [data-match-thread="<match id>"] under every review.
 * Uses window.WRMember from member.js. Talks to /api/forum/*.
 */
(() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  /** Post text to safe HTML. Everything is escaped first; then links, > quotes and ||spoilers||. */
  function format(body) {
    const inline = (s) => esc(s)
      .replace(/https?:\/\/[^\s<>|]+/g, (u) => {
        const end = u.match(/(?:&quot;|&#39;|&gt;|[.,;:!?)\]])+$/)?.[0] ?? '', url = u.slice(0, u.length - end.length);
        return `<a href="${url}" target="_blank" rel="nofollow ugc noopener noreferrer">${url}</a>${end}`;
      })
      .replace(/\|\|(.+?)\|\|/g, '<span class="f-spoil"><button type="button" data-spoil>Show spoiler</button><span hidden>$1</span></span>');
    const out = [];
    let quote = [], para = [];
    const flush = () => {
      if (quote.length) out.push(`<blockquote>${quote.map(inline).join('<br>')}</blockquote>`);
      if (para.length) out.push(`<p>${para.map(inline).join('<br>')}</p>`);
      quote = []; para = [];
    };
    for (const row of String(body ?? '').split('\n')) {
      const q = row.match(/^>\s?(.*)$/);
      if (q) { if (para.length) flush(); quote.push(q[1]); }
      else if (!row.trim()) flush();
      else { if (quote.length) flush(); para.push(row); }
    }
    flush();
    return out.join('');
  }
  /** The text a Quote button puts in the reply box: no nested quotes, spoilers kept hidden. */
  const quoted = (name, body) => `> ${name} wrote:\n${body.split('\n').filter((l) => l.trim() && !l.startsWith('>')).slice(0, 8).map((l) => `> ${l}`).join('\n')}\n\n`;
  function ago(t, now = Date.now() / 1000) {
    const s = Math.max(0, now - t);
    for (const [size, word] of [[86400, 'day'], [3600, 'hour'], [60, 'minute']]) {
      const n = Math.floor(s / size);
      if (word === 'day' && n > 13) return new Date(t * 1000).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
      if (n) return `${n} ${word}${n === 1 ? '' : 's'} ago`;
    }
    return 'just now';
  }
  if (typeof module !== 'undefined') { module.exports = { format, quoted, ago }; return; }

  const M = window.WRMember, api = (path, method = 'GET', body) => M.json(`/api/forum${path}`, method === 'GET' ? {} : { method, body: JSON.stringify(body ?? {}) });
  const params = new URLSearchParams(location.search);
  const signIn = () => `/account/?return=${encodeURIComponent(location.pathname + location.search)}`;
  const when = (t) => `<time datetime="${new Date(t * 1000).toISOString()}" title="${esc(new Date(t * 1000).toLocaleString())}">${ago(t)}</time>`;
  const count = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
  const face = (a, size) => `<img class="f-face" src="${a ? M.avatar(a.avatar) : '/avatars/belt.webp'}" alt="" width="${size}" height="${size}" loading="lazy" decoding="async">`;
  const problem = (r) => `<p class="placeholder">${esc(r.error || 'The forum didn’t answer. Reload the page to try again.')}</p>`;
  const tag = (word) => `<span class="f-tag">${word}</span>`;
  const rooms = JSON.parse(document.getElementById('forumRooms')?.textContent || '[]');
  const roomName = (id) => rooms.find((r) => r.id === id)?.name ?? '';

  function row(t, showRoom) {
    const replies = Math.max(0, t.posts - 1);
    return `<li class="f-row${t.unread ? ' is-unread' : ''}">${face(t.author, 44)}<div>
      <h3><a href="/forum/t/${t.id}/">${esc(t.title)}</a></h3>
      <p>${t.pinned ? tag('Pinned') : ''}${t.locked ? tag('Locked') : ''}${t.spoiler ? tag('Spoilers') : ''}
        <span>${t.author ? `By ${esc(t.author.name)}` : 'Match thread'}${showRoom && roomName(t.room) && !t.match ? ` in ${esc(roomName(t.room))}` : ''}.</span>
        <span>${t.last_by ? `Last post by ${esc(t.last_by)}, ` : ''}${when(t.last_post)}</span></p></div>
      <p class="f-count">${t.unread ? `<b>${t.unread} new</b>` : t.match ? count(t.posts, 'post') : count(replies, 'reply', 'replies')}</p></li>`;
  }
  const list = (threads, showRoom, empty) => (threads.length ? `<ul class="f-list">${threads.map((t) => row(t, showRoom)).join('')}</ul>` : `<p class="placeholder">${empty}</p>`);
  function pager(page, pages) {
    if (pages < 2) return '';
    const link = (n, label) => { const q = new URLSearchParams(location.search); q.set('page', n); return `<a class="btn ghost" href="?${esc(q)}">${label}</a>`; };
    return `<nav class="f-pager" aria-label="Pages">${page > 1 ? link(page - 1, 'Previous') : '<span></span>'}<span>Page ${page} of ${pages}</span>${page < pages ? link(page + 1, 'Next') : '<span></span>'}</nav>`;
  }

  /* ---------- writing ---------- */
  const TOOLS = '<div class="f-tools"><button type="button" class="linkish" data-wrap>Hide selection as a spoiler</button><span>Links work. Start a line with &gt; to quote.</span></div>';
  const composer = (label, button) => `<form class="f-write" novalidate><label class="field">${label}<textarea name="body" rows="5" maxlength="5000" required></textarea></label>${TOOLS}
    <div class="f-send"><button class="btn" type="submit">${button}</button><p class="desk-msg" role="status" aria-live="polite"></p></div></form>`;
  const say = (form, text, bad = true) => { const p = form.querySelector('.desk-msg'); p.className = `desk-msg${bad ? ' warn' : ''}`; p.textContent = text; };
  /** Sends a form once at a time, and keeps unsent words if it fails. */
  function onSend(form, send) {
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const b = form.querySelector('[type=submit]');
      if (b.disabled) return;
      b.disabled = true; say(form, 'Posting…', false);
      const r = await send().catch(() => ({}));
      if (!r.ok) { say(form, r.error || 'That didn’t go through. Your words are still here, so try again.'); b.disabled = false; }
    });
  }
  document.addEventListener('click', (ev) => {
    const spoil = ev.target.closest('[data-spoil]');
    if (spoil) { spoil.nextElementSibling.hidden = false; spoil.remove(); return; }
    const wrap = ev.target.closest('[data-wrap]');
    if (wrap) {
      const a = wrap.closest('form').querySelector('textarea'), [from, to] = [a.selectionStart, a.selectionEnd], words = a.value.slice(from, to) || 'spoiler';
      a.setRangeText(`||${words}||`, from, to); a.focus(); a.setSelectionRange(from + 2, from + 2 + words.length);
    }
  });

  /* ---------- reporting ---------- */
  function report(what) {
    const d = document.createElement('dialog');
    d.className = 'f-dialog';
    d.setAttribute('aria-label', 'Report to the moderators');
    d.innerHTML = `<form class="f-write" novalidate><h2>Report to the moderators</h2><label class="field">What’s wrong with it?<textarea name="reason" rows="3" maxlength="300" required></textarea></label>
      <div class="f-send"><button class="btn" type="submit">Send report</button><button class="btn ghost" type="button" data-close>Cancel</button><p class="desk-msg" role="status" aria-live="polite"></p></div></form>`;
    document.body.append(d);
    d.addEventListener('close', () => d.remove());
    d.querySelector('[data-close]').addEventListener('click', () => d.close());
    const form = d.querySelector('form');
    onSend(form, async () => {
      const r = await api('/report', 'POST', { ...what, reason: form.elements.reason.value });
      if (r.ok) {
        d.innerHTML = '<h2>Report sent</h2><p>Thank you. A moderator will look at it.</p><button class="btn" type="button">Close</button>';
        d.querySelector('button').addEventListener('click', () => d.close());
        d.querySelector('button').focus();
      }
      return r;
    });
    d.showModal();
  }
  window.WRReport = report;

  /* ---------- posts ---------- */
  function postHtml(p, s) {
    if (p.state === 'deleted') return `<li class="f-post is-gone" id="p${p.id}"><p>This post was deleted by its writer.</p></li>`;
    if (p.state === 'hidden' && !s.mod) return `<li class="f-post is-gone" id="p${p.id}"><p>A moderator removed this post.</p></li>`;
    const name = p.author ? `<a href="/u/${encodeURIComponent(p.author.handle)}/">${esc(p.author.name)}</a>` : 'Former member';
    const act = [];
    if (s.signedIn && p.state === 'ok') {
      if (!s.closed) act.push(`<button type="button" class="linkish" data-act="quote">Quote</button>`);
      if (p.own) act.push('<button type="button" class="linkish" data-act="edit">Edit</button>', '<button type="button" class="linkish" data-act="delete">Delete</button>');
      else act.push('<button type="button" class="linkish" data-act="report">Report</button>');
    }
    if (s.mod) act.push(`<button type="button" class="linkish" data-act="${p.state === 'ok' ? 'hide' : 'restore'}">${p.state === 'ok' ? 'Remove' : 'Restore'}</button>`);
    const thanks = s.signedIn && !p.own && p.state === 'ok'
      ? `<button type="button" class="f-thanks" data-act="thanks" aria-pressed="${p.thanked}">Thanks${p.thanks ? ` <b>${p.thanks}</b>` : ''}</button>`
      : p.thanks ? `<span class="f-thanks">Thanks <b>${p.thanks}</b></span>` : '';
    return `<li class="f-post${p.state === 'hidden' ? ' is-hidden' : ''}" id="p${p.id}">${face(p.author, 64)}<article aria-label="Post by ${esc(p.author?.name ?? 'former member')}">
      <header><b>${name}</b>${p.staff ? tag('Staff') : ''}${p.state === 'hidden' ? tag('Removed') : ''}<a class="f-when" href="#p${p.id}">${when(p.created)}</a>${p.edited ? '<span class="f-when">edited</span>' : ''}</header>
      <div class="f-body">${format(p.body)}</div>
      <footer>${thanks}${act.join('')}</footer></article></li>`;
  }
  /** Fills `ol` with posts and wires their buttons. `reply` is the reply box, `reload` redraws. */
  function posts(ol, s, reload) {
    ol.innerHTML = s.posts.map((p) => postHtml(p, s)).join('');
    ol.onclick = async (ev) => {
      const b = ev.target.closest('[data-act]');
      if (!b) return;
      const li = b.closest('.f-post'), p = s.posts.find((x) => `p${x.id}` === li.id), act = b.dataset.act;
      if (act === 'report') return report({ post: p.id });
      if (act === 'quote') {
        const a = ol.parentElement.querySelector('.f-reply textarea');
        if (!a) return;
        a.value += (a.value.trim() ? '\n\n' : '') + quoted(p.author?.name ?? 'Former member', p.body);
        a.focus(); a.scrollIntoView({ block: 'center' });
        return;
      }
      if (act === 'edit') {
        const box = li.querySelector('.f-body');
        box.innerHTML = composer('Edit your post', 'Save changes');
        li.querySelector('footer').hidden = true;
        const form = box.querySelector('form');
        form.elements.body.value = p.body; form.elements.body.focus();
        const cancel = Object.assign(document.createElement('button'), { type: 'button', className: 'btn ghost', textContent: 'Cancel' });
        cancel.addEventListener('click', () => posts(ol, s, reload));
        form.querySelector('[type=submit]').after(cancel);
        onSend(form, async () => {
          const r = await api(`/post/${p.id}`, 'PATCH', { body: form.elements.body.value });
          if (r.ok) { p.body = r.body; p.edited = Date.now() / 1000; posts(ol, s, reload); }
          return r;
        });
        return;
      }
      // Deleting asks once more on the same button.
      if (act === 'delete' && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Really delete it?'; return; }
      b.disabled = true;
      let r;
      if (act === 'thanks') {
        r = await api(`/post/${p.id}`, 'PUT', { thanks: !p.thanked });
        if (r.ok) { p.thanks = r.thanks; p.thanked = r.thanked; const t = document.createElement('template'); t.innerHTML = postHtml(p, s); li.replaceWith(t.content); ol.querySelector(`#p${p.id} .f-thanks`)?.focus(); }
      } else {
        r = act === 'delete' ? await api(`/post/${p.id}`, 'DELETE') : await api(`/post/${p.id}`, 'PATCH', { state: act === 'hide' ? 'hidden' : 'ok' });
        if (r.ok && r.whole) location.href = '/forum/'; else if (r.ok) reload();
      }
      if (!r.ok) { b.disabled = false; b.textContent = r.error || 'Try again'; }
    };
  }
  function replyBox(el, s, url, label, button) {
    if (s.closed) { el.innerHTML = '<p class="placeholder">This thread is locked, so it takes no new replies.</p>'; return; }
    if (!s.signedIn) { el.innerHTML = `<p class="f-join"><a class="btn" href="${signIn()}">Sign in to join in</a> <span>It’s free, and your name stays private.</span></p>`; return; }
    el.innerHTML = composer(label, button);
    const form = el.querySelector('form');
    onSend(form, async () => {
      const r = await api(url, 'POST', { body: form.elements.body.value });
      if (r.ok) await s.done(r);
      return r;
    });
  }
  function toPost(id) { const li = document.getElementById(`p${id}`); if (li) { li.scrollIntoView({ block: 'center' }); li.classList.add('is-new'); } }

  /* ---------- pages ---------- */
  const pages = {
    async front(el) {
      const find = params.get('q')?.trim(), out = el.querySelector('[data-latest]');
      const [r, hits] = await Promise.all([api(''), find ? api(`/threads?q=${encodeURIComponent(find)}`) : null]);
      if (!r.ok) { out.innerHTML = problem(r); return; }
      for (const room of r.rooms) {
        const note = el.querySelector(`[data-room="${room.id}"]`);
        if (note) note.textContent = room.threads ? `${count(room.threads, 'thread')}, last post ${ago(room.last_post)}` : 'No threads yet';
      }
      if (find) {
        el.querySelector('input[name=q]').value = find;
        el.querySelector('[data-latest-title]').textContent = `Threads matching “${find}”`;
        out.innerHTML = hits.ok ? list(hits.threads, true, 'No thread titles match. Try one word, like a wrestler’s last name.') : problem(hits);
        out.closest('section').scrollIntoView();
      } else out.innerHTML = list(r.latest, true, 'Nobody has posted yet. <a href="/forum/new/">Start the first thread</a>.');
      if (r.following.length) { el.querySelector('[data-following]').innerHTML = list(r.following, true, ''); el.querySelector('[data-following-box]').hidden = false; }
      if (r.mod) { const a = el.querySelector('[data-mod-link]'); a.hidden = false; a.textContent = r.reports ? `Moderator desk (${count(r.reports, 'open report')})` : 'Moderator desk'; }
    },
    async room(el) {
      const r = await api(`/threads?room=${el.dataset.room}&page=${Number(params.get('page')) || 1}`), out = el.querySelector('[data-latest]');
      out.innerHTML = r.ok ? list(r.threads, false, el.dataset.empty) + pager(r.page, r.pages) : problem(r);
    },
    async new(el) {
      const me = await M.ready, form = el.querySelector('form');
      if (!me) { el.querySelector('[data-gate]').innerHTML = `<p class="f-join"><a class="btn" href="${signIn()}">Sign in to start a thread</a></p>`; return; }
      form.hidden = false; el.querySelector('[data-gate]').hidden = true;
      const want = params.get('room');
      if (want && [...form.elements.room.options].some((o) => o.value === want)) form.elements.room.value = want;
      onSend(form, async () => {
        const f = form.elements, r = await api('/threads', 'POST', { room: f.room.value, title: f.title.value, body: f.body.value, spoiler: f.spoiler.checked });
        if (r.ok) location.href = `/forum/t/${r.id}/`;
        return r;
      });
    },
    async thread(el) {
      const id = location.pathname.match(/^\/forum\/t\/(\d+)/)?.[1];
      const draw = async (page, jump) => {
        const r = id ? await api(`/thread/${id}?page=${page}`) : { error: 'No thread chosen.' };
        if (!r.ok) { el.innerHTML = `${problem(r)}<p><a class="btn ghost" href="/forum/">Back to the forum</a></p>`; return; }
        const t = r.thread;
        document.title = `${t.title} · The Workrate Report forum`;
        r.closed = t.locked && !r.mod;
        el.innerHTML = `<nav class="f-crumbs" aria-label="Forum"><a href="/forum/">Forum</a> <span aria-hidden="true">/</span> <a href="/forum/r/${t.room}/">${esc(roomName(t.room))}</a></nav>
          <div class="f-top"><h1>${esc(t.title)}</h1><p>${t.pinned ? tag('Pinned') : ''}${t.locked ? tag('Locked') : ''}${t.hidden ? tag('Removed') : ''}${t.spoiler ? tag('Spoilers') : ''}
            ${t.match ? `<a class="btn ghost" href="/matches/${esc(t.match)}/">Read the review</a>` : ''}
            ${r.signedIn ? `<button type="button" class="btn ghost" data-follow aria-pressed="${r.following}">${r.following ? 'Following' : 'Follow'}</button>` : ''}</p></div>
          ${r.mod ? `<div class="f-mod" role="group" aria-label="Moderator tools"><b>Moderator</b>${[['pinned', 'Pin', 'Unpin'], ['locked', 'Lock', 'Unlock'], ['spoiler', 'Mark spoilers', 'Clear spoilers'], ['hidden', 'Remove thread', 'Restore thread']].map(([k, on, off]) => `<button type="button" class="linkish" data-set="${k}">${t[k] ? off : on}</button>`).join('')}
            ${t.match ? '' : `<label>Move to <select data-move>${rooms.filter((x) => x.id !== 'matches').map((x) => `<option value="${x.id}"${x.id === t.room ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`}<span class="desk-msg" role="status"></span></div>` : ''}
          ${t.spoiler && !jump && sessionStorage.getItem(`wr-spoil-${id}`) !== '1' ? '<div class="f-cover"><p>This thread gives away results.</p><button type="button" class="btn" data-uncover>Show the thread</button></div>' : ''}
          <div class="f-thread"><ol class="f-posts"></ol>${pager(r.page, r.pages)}<div class="f-reply"></div></div>`;
        posts(el.querySelector('.f-posts'), r, () => draw(r.page, true));
        r.done = async (x) => { await draw(x.page, true); history.replaceState(null, '', `/forum/t/${id}/${x.page > 1 ? `?page=${x.page}` : ''}#p${x.post}`); toPost(x.post); };
        replyBox(el.querySelector('.f-reply'), r, `/thread/${id}`, 'Your reply', 'Post reply');
        const cover = el.querySelector('.f-cover');
        if (cover) {
          const body = el.querySelector('.f-thread'); body.hidden = true;
          cover.querySelector('button').addEventListener('click', () => { sessionStorage.setItem(`wr-spoil-${id}`, '1'); cover.remove(); body.hidden = false; });
        }
        el.querySelector('[data-follow]')?.addEventListener('click', async (ev) => {
          const x = await api(`/thread/${id}`, 'PUT', { follow: ev.target.getAttribute('aria-pressed') !== 'true' });
          if (x.ok) { ev.target.setAttribute('aria-pressed', x.following); ev.target.textContent = x.following ? 'Following' : 'Follow'; }
        });
        const change = async (set) => { const x = await api(`/thread/${id}`, 'PATCH', set); if (x.ok) draw(r.page, true); else el.querySelector('.f-mod .desk-msg').textContent = x.error || 'Try again'; };
        el.querySelectorAll('[data-set]').forEach((b) => b.addEventListener('click', () => change({ [b.dataset.set]: !t[b.dataset.set] })));
        el.querySelector('[data-move]')?.addEventListener('change', (ev) => change({ room: ev.target.value }));
      };
      await draw(Number(params.get('page')) || 1);
      const want = location.hash.match(/^#p(\d+)$/)?.[1];
      if (want) toPost(want);
    },
    async mod(el) {
      const r = await api('/mod');
      if (!r.ok) { el.innerHTML = problem(r); return; }
      const card = (x) => `<li class="panel f-report" data-id="${x.id}" data-handle="${esc(x.handle)}" data-post="${x.post ?? ''}">
        <p><b>${esc(x.reason)}</b></p><p class="muted">Reported by ${esc(x.reporter ?? 'a former member')}, ${when(x.created)}</p>
        <div class="f-about">${face({ avatar: x.avatar }, 56)}<div><p>${x.handle ? `<a href="/u/${encodeURIComponent(x.handle)}/">${esc(x.display_name || x.handle)}</a>` : 'Former member'}${x.banned ? tag('Suspended') : ''}${x.post ? ` in <a href="/forum/t/${x.thread}/#p${x.post}">${esc(x.title)}</a>` : ', profile or avatar'}</p>${x.body ? `<div class="f-body">${format(x.body)}</div>` : ''}</div></div>
        <div class="f-send">${x.post && x.state === 'ok' ? '<button type="button" class="btn" data-do="hide">Remove post</button>' : ''}
          ${x.handle ? `<button type="button" class="btn ghost" data-do="avatar">Reset avatar</button>${x.banned || x.role === 'admin' ? '' : '<button type="button" class="btn ghost" data-do="ban">Suspend and remove posts</button>'}` : ''}
          <button type="button" class="btn ghost" data-do="resolve">Close report</button><span class="desk-msg" role="status"></span></div></li>`;
      el.innerHTML = `<h2>Open reports</h2>${r.reports.length ? `<ul class="f-reports">${r.reports.map(card).join('')}</ul>` : '<p class="placeholder">No open reports.</p>'}
        <h2>Suspended members</h2>${r.banned.length ? `<ul class="f-banned">${r.banned.map((m) => `<li data-handle="${esc(m.handle)}"><span>${esc(m.display_name || m.handle)} (@${esc(m.handle)})</span><button type="button" class="linkish" data-do="unban">Lift suspension</button><span class="desk-msg" role="status"></span></li>`).join('')}</ul>` : '<p class="placeholder">Nobody is suspended.</p>'}`;
      el.onclick = async (ev) => {
        const b = ev.target.closest('[data-do]');
        if (!b) return;
        const li = b.closest('li'), act = b.dataset.do;
        if (act === 'ban' && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Really suspend them?'; return; }
        b.disabled = true;
        const x = act === 'hide' ? await api(`/post/${li.dataset.post}`, 'PATCH', { state: 'hidden' })
          : await api('/mod', 'POST', { action: act, report: li.dataset.id, handle: li.dataset.handle, posts: act === 'ban' });
        if (!x.ok) { b.disabled = false; li.querySelector('.desk-msg').textContent = x.error || 'Try again'; } else if (act === 'resolve' || act === 'unban') pages.mod(el); else b.textContent = 'Done';
      };
    },
  };

  /* ---------- under a review ---------- */
  async function matchThread(el) {
    const id = el.dataset.matchThread;
    const draw = async (page, jump) => {
      const r = await api(`/match/${id}?page=${page}`);
      if (!r.ok) { el.innerHTML = problem(r); return; }
      r.closed = r.closed || (r.thread?.locked && !r.mod);
      el.innerHTML = `${r.posts.length || r.closed ? '' : '<p class="f-first">Nobody has weighed in yet. How many stars, and why?</p>'}<ol class="f-posts"></ol>
        ${r.pages > 1 ? `<p><a class="btn ghost" href="/forum/t/${r.thread.id}/?page=${r.pages}">Read all ${r.thread.posts} posts in the forum</a></p>` : ''}<div class="f-reply"></div>`;
      posts(el.querySelector('.f-posts'), r, () => draw(page));
      r.done = async (x) => { if (x.page > 1) location.href = `/forum/t/${x.thread}/?page=${x.page}#p${x.post}`; else { await draw(1); toPost(x.post); } };
      replyBox(el.querySelector('.f-reply'), r, `/match/${id}`, 'Your take', 'Post it');
      if (jump) toPost(jump);
    };
    await draw(1, location.hash.match(/^#p(\d+)$/)?.[1]);
  }

  M.ready.then(() => {
    document.querySelectorAll('[data-forum]').forEach((el) => pages[el.dataset.forum](el));
    // Reviews are read far more than they're answered: load talk only when it's near.
    const near = new IntersectionObserver((seen) => seen.forEach((x) => { if (x.isIntersecting) { near.unobserve(x.target); matchThread(x.target); } }), { rootMargin: '600px' });
    document.querySelectorAll('[data-match-thread]').forEach((el) => near.observe(el));
  });
})();
