/* The Workrate Report: the forum.
 * [data-forum="front|room|thread|new|mod"] on forum pages, and
 * [data-match-thread="<match id>"] under every review.
 * Rooms, topics and posts are drawn like a classic 2000s board (src/components/Board.astro).
 * Uses window.WRMember from member.js. Talks to /api/forum/*.
 */
(() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  /** The same list as functions/_lib/board.json; each is a picture in /board/smilies/. */
  const SMILIES = ['smile', 'markout', 'holy', 'heat', 'work', 'cool', 'mask', 'bump', 'resthold', 'heartbreak', 'juice', 'ref', 'five', 'dud'];
  const smile = (code) => `<img class="f-smile" src="/board/smilies/${code}.svg" alt=":${code}:" title=":${code}:" width="24" height="24">`;
  const smilies = (html) => html.replace(/:([a-z]+):/g, (all, code) => (SMILIES.includes(code) ? smile(code) : all));
  /** A signature: plain text and smilies, never links. */
  const signature = (s) => smilies(esc(s));

  /** Post text to safe HTML. Everything is escaped first; then links, smilies, > quotes and ||spoilers||. */
  function format(body) {
    const inline = (s) => esc(s)
      .replace(/https?:\/\/[^\s<>|]+|:[a-z]+:/g, (u) => {
        if (u[0] === ':') return smilies(u);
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
  if (typeof module !== 'undefined') { module.exports = { format, quoted, ago, signature, SMILIES }; return; }

  const M = window.WRMember, api = async (path, method = 'GET', body) => {
    const r = await M.json(`/api/forum${path}`, method === 'GET' ? {} : { method, body: JSON.stringify(body ?? {}) });
    if (r.locked) window.WRStaff?.login(); // the staff tools timed out
    return r;
  };
  const params = new URLSearchParams(location.search);
  const signIn = () => `/account/?return=${encodeURIComponent(location.pathname + location.search)}`;
  const when = (t) => `<time datetime="${new Date(t * 1000).toISOString()}" title="${esc(new Date(t * 1000).toLocaleString())}">${ago(t)}</time>`;
  const count = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
  const face = (a, size) => `<img class="f-face" src="${a ? M.avatar(a.avatar) : '/avatars/belt.webp'}" alt="" width="${size}" height="${size}" loading="lazy" decoding="async">`;
  const problem = (r) => `<p class="placeholder">${esc(r.error || 'The forum didn’t answer. Reload the page to try again.')}</p>`;
  const tag = (word) => `<span class="f-tag">${word}</span>`;
  const rooms = JSON.parse(document.getElementById('forumRooms')?.textContent || '[]');
  const roomName = (id) => rooms.find((r) => r.id === id)?.name ?? '';

  /** What this browser has already read: { t<topic>: posts seen, r<room>: newest post seen }. */
  const read = {
    all() { try { return JSON.parse(localStorage.getItem('wr-read')) || {}; } catch { return {}; } },
    mark(key, value) {
      const all = { ...this.all() }; delete all[key]; all[key] = value; // newest last, so the oldest drop off
      try { localStorage.setItem('wr-read', JSON.stringify(Object.fromEntries(Object.entries(all).slice(-600)))); } catch {}
    },
  };
  const person = (a) => (a ? `<a href="/u/${encodeURIComponent(a.handle)}/">${esc(a.name)}</a>` : 'Former member');

  function row(t, showRoom, seen) {
    const fresh = t.unread === undefined ? t.posts > (seen[`t${t.id}`] ?? 0) : t.unread > 0;
    const state = `${t.locked ? 'Locked' : fresh ? 'New posts' : 'No new posts'}`;
    return `<tr class="${fresh ? 'is-unread' : ''}"><td class="b-icon"><span class="b-dot${t.locked ? ' is-locked' : fresh ? ' is-new' : ''}">${face(t.author, 44)}<span class="visually-hidden">${state}</span></span></td>
      <td class="b-main"><h3>${t.pinned ? '<b class="b-kind">Sticky:</b> ' : ''}<a href="/forum/t/${t.id}/">${esc(t.title)}</a></h3>
        <p>${t.locked ? tag('Locked') : ''}${t.spoiler ? tag('Spoilers') : ''}${t.unread ? tag(`${t.unread} new`) : ''}${t.author ? `By ${person(t.author)}` : 'Review topic'}${showRoom && roomName(t.room) ? ` in <a href="/forum/r/${t.room}/">${esc(roomName(t.room))}</a>` : ''}
        <span class="b-small">${count(t.match ? t.posts : Math.max(0, t.posts - 1), 'reply', 'replies')}, last post ${when(t.last_post)}</span></p></td>
      <td class="b-num">${(t.match ? t.posts : Math.max(0, t.posts - 1)).toLocaleString()}</td><td class="b-num b-views">${(t.views ?? 0).toLocaleString()}</td>
      <td class="b-last">${when(t.last_post)}${t.last_by ? `<br>by ${esc(t.last_by)}` : ''}</td></tr>`;
  }
  function list(threads, showRoom, empty) {
    if (!threads.length) return `<p class="placeholder">${empty}</p>`;
    const seen = read.all();
    return `<table class="b-table"><thead><tr><th scope="col" colspan="2">Topics</th><th scope="col" class="b-num">Replies</th><th scope="col" class="b-num b-views">Views</th><th scope="col" class="b-last">Last post</th></tr></thead>
      <tbody>${threads.map((t) => row(t, showRoom, seen)).join('')}</tbody></table>`;
  }
  function pager(page, pages) {
    if (pages < 2) return '';
    const link = (n, label) => { const q = new URLSearchParams(location.search); q.set('page', n); return `<a class="btn ghost" href="?${esc(q)}">${label}</a>`; };
    return `<nav class="f-pager" aria-label="Pages">${page > 1 ? link(page - 1, 'Previous') : '<span></span>'}<span>Page ${page} of ${pages}</span>${page < pages ? link(page + 1, 'Next') : '<span></span>'}</nav>`;
  }

  /* ---------- writing ---------- */
  const PICKER = `<div class="f-smilies" role="group" aria-label="Smilies">${SMILIES.map((c) => `<button type="button" data-smile="${c}" aria-label="Add :${c}:" title=":${c}:"><img src="/board/smilies/${c}.svg" alt="" width="26" height="26" loading="lazy"></button>`).join('')}</div>`;
  const TOOLS = `${PICKER}<div class="f-tools"><button type="button" class="linkish" data-wrap>Hide selection as a spoiler</button><span>Links work. Start a line with &gt; to quote.</span></div>`;
  const composer = (label, button) => `<form class="f-write" novalidate><label class="field">${label}<textarea name="body" rows="5" maxlength="5000" required></textarea></label>${TOOLS}
    <div class="f-send"><button class="btn" type="submit">${button}</button><p class="desk-msg" role="status" aria-live="polite"></p></div></form>`;
  const say = (form, text, bad = true) => { const p = form.querySelector('.desk-msg'); p.className = `desk-msg${bad ? ' warn' : ''}`; p.textContent = text; };
  /** Sends a form once at a time, and keeps unsent words if it fails. */
  function onSend(form, send, wait = 'Posting…') {
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const b = form.querySelector('[type=submit]');
      if (b.disabled) return;
      b.disabled = true; say(form, wait, false);
      const r = await send().catch(() => ({}));
      if (r.held) { say(form, r.held); b.disabled = false; return; }
      if (!r.ok) { say(form, r.error || 'That didn’t go through. Your words are still here, so try again.'); b.disabled = false; }
    });
  }
  document.addEventListener('click', (ev) => {
    const spoil = ev.target.closest('[data-spoil]');
    if (spoil) { spoil.nextElementSibling.hidden = false; spoil.remove(); return; }
    const face = ev.target.closest('[data-smile]');
    if (face) {
      const a = face.closest('form').querySelector('textarea'), at = a.selectionStart, gap = at && !/\s/.test(a.value[at - 1]) ? ' ' : '';
      a.setRangeText(`${gap}:${face.dataset.smile}: `, at, a.selectionEnd, 'end'); a.focus();
      return;
    }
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
  window.WRForum = { api, esc, format, face, when, tag, onSend, say, problem };

  /* ---------- posts ---------- */
  function postHtml(p, s) {
    if (p.state === 'deleted') return `<li class="f-post is-gone" id="p${p.id}"><p>This post was deleted by its writer.</p></li>`;
    if (p.state === 'hidden' && !s.mod) return `<li class="f-post is-gone" id="p${p.id}"><p>This post was removed.</p></li>`;
    const btn = (act, word) => `<button type="button" class="b-btn" data-act="${act}">${word}</button>`, act = [], mod = [];
    if (s.signedIn && p.state === 'ok') {
      if (!s.closed) act.push(btn('quote', 'Quote'));
      if (p.own) act.push(...(p.moderated && !s.mod ? [] : [btn('edit', 'Edit')]), btn('delete', 'Delete'));
      else act.push(btn('report', 'Report'));
    }
    if (p.manage) {
      if (p.state === 'ok' && !p.own) mod.push(btn('edit', 'Edit'));
      mod.push(p.state === 'ok' ? btn('hide', 'Remove') : btn('restore', 'Restore'));
      if (!p.own) mod.push(btn('member', 'Member tools'));
    }
    const thanks = s.signedIn && !p.own && p.state === 'ok'
      ? `<button type="button" class="b-btn f-thanks" data-act="thanks" aria-pressed="${p.thanked}">Thanks${p.thanks ? ` <b>${p.thanks}</b>` : ''}</button>`
      : p.thanks ? `<span class="f-thanked">Thanks: <b>${p.thanks}</b></span>` : '';
    const score = p.ratings ? `<b>${p.rating.toFixed(1)}★</b> from ${count(p.ratings, 'rating')}` : 'Not rated yet';
    const rate = p.state !== 'ok' ? '' : s.signedIn && !p.own
      ? `<span class="f-rate" role="group" aria-label="Rate this post">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-act="rate" data-n="${n}" class="${n <= p.my_stars ? 'is-on' : ''}" aria-pressed="${n === p.my_stars}" aria-label="${count(n, 'star')}" title="${n === p.my_stars ? 'Take your rating back' : count(n, 'star')}">★</button>`).join('')}</span><span class="f-score" role="status">${score}</span>`
      : p.ratings ? `<span class="f-score">${score}</span>` : '';
    const r = p.rank, role = { Founder: 'is-founder', SuperMod: 'is-super', Moderator: 'is-mod' }[r?.role] ?? '';
    return `<li class="f-post${p.state === 'hidden' ? ' is-hidden' : ''}" id="p${p.id}">
      <div class="f-who"><b class="f-name ${role}">${person(p.author)}</b>${face(p.author, 112)}
        ${r ? `<div class="f-rank"><span>${esc(r.name)}</span>${r.belt ? `<a href="/forum/titles/"><img class="f-belt" src="/board/belts/${esc(r.belt)}-small.webp" alt="${esc(r.name)} belt" width="380" height="178" loading="lazy" decoding="async"></a>` : ''}
          ${r.also ? `<span>Also ${esc(r.also.join(' and '))}</span>` : ''}${r.stars ? `<span class="f-stars" role="img" aria-label="Rank ${r.stars} of 7">${'★'.repeat(r.stars)}</span>` : ''}${r.role && r.role !== r.name ? `<span>${r.role}</span>` : ''}<span class="f-total">Posts: ${r.posts.toLocaleString()}</span></div>` : ''}</div>
      <article aria-label="Post by ${esc(p.author?.name ?? 'former member')}">
        <header><span>Posted: ${when(p.created)}${p.moderated ? ', edited by the staff' : p.edited ? ', edited' : ''}${p.state === 'hidden' ? ` ${tag('Removed')}` : ''}</span><a class="f-when" href="#p${p.id}">Link</a></header>
        <div class="f-body">${format(p.body)}</div>
        ${p.signature ? `<p class="f-sig">${signature(p.signature)}</p>` : ''}
        ${rate || thanks || act.length ? `<footer>${rate}${thanks}${act.join('')}</footer>` : ''}${mod.length ? `<footer class="f-staff"><b>Staff</b>${mod.join('')}</footer>` : ''}</article></li>`;
  }
  /** Fills `ol` with posts and wires their buttons. `reply` is the reply box, `reload` redraws. */
  function posts(ol, s, reload) {
    ol.innerHTML = s.posts.map((p) => postHtml(p, s)).join('');
    const redraw = (li, p) => { const t = document.createElement('template'); t.innerHTML = postHtml(p, s); li.replaceWith(t.content); };
    ol.onclick = async (ev) => {
      const b = ev.target.closest('[data-act]');
      if (!b) return;
      const li = b.closest('.f-post'), p = s.posts.find((x) => `p${x.id}` === li.id), act = b.dataset.act;
      if (act === 'report') return report({ post: p.id });
      if (act === 'member') return window.WRStaff.member(p.author.handle, reload);
      if (act === 'quote') {
        const a = ol.parentElement.querySelector('.f-reply textarea');
        if (!a) return;
        a.value += (a.value.trim() ? '\n\n' : '') + quoted(p.author?.name ?? 'Former member', p.body);
        a.focus(); a.scrollIntoView({ block: 'center' });
        return;
      }
      if (act === 'edit') {
        const box = li.querySelector('.f-body');
        box.innerHTML = composer(p.own ? 'Edit your post' : `Edit ${esc(p.author?.name ?? 'this')}’s post`, 'Save changes');
        li.querySelectorAll('footer, .f-sig').forEach((x) => { x.hidden = true; });
        const form = box.querySelector('form');
        form.elements.body.value = p.body; form.elements.body.focus();
        const cancel = Object.assign(document.createElement('button'), { type: 'button', className: 'btn ghost', textContent: 'Cancel' });
        cancel.addEventListener('click', () => posts(ol, s, reload));
        form.querySelector('[type=submit]').after(cancel);
        onSend(form, async () => {
          const r = await api(`/post/${p.id}`, 'PATCH', { body: form.elements.body.value });
          if (r.held) { p.state = 'hidden'; p.body = r.body = ''; posts(ol, s, reload); } else if (r.ok) { p.body = r.body; p.moderated = r.moderated; p.edited = Date.now() / 1000; posts(ol, s, reload); }
          return r;
        });
        return;
      }
      if (act === 'rate') {
        const n = Number(b.dataset.n), r = await api(`/post/${p.id}`, 'PUT', { stars: n === p.my_stars ? 0 : n });
        if (!r.ok) { li.querySelector('.f-score').textContent = r.error || 'That didn’t go through. Try again.'; return; }
        Object.assign(p, { rating: r.rating, ratings: r.ratings, my_stars: r.my_stars });
        redraw(li, p); ol.querySelector(`#p${p.id} [data-n="${n}"]`)?.focus();
        return;
      }
      // Deleting asks once more on the same button.
      if (act === 'delete' && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Really delete it?'; return; }
      b.disabled = true;
      let r;
      if (act === 'thanks') {
        r = await api(`/post/${p.id}`, 'PUT', { thanks: !p.thanked });
        if (r.ok) { p.thanks = r.thanks; p.thanked = r.thanked; redraw(li, p); ol.querySelector(`#p${p.id} .f-thanks`)?.focus(); }
      } else {
        r = act === 'delete' ? await api(`/post/${p.id}`, 'DELETE') : await api(`/post/${p.id}`, 'PATCH', { state: act === 'hide' ? 'hidden' : 'ok' });
        if (r.ok && r.whole) location.href = '/forum/'; else if (r.ok) reload();
      }
      if (!r.ok) { b.disabled = false; b.textContent = r.error || 'Try again'; }
    };
  }
  function replyBox(el, s, url, label, button) {
    if (s.closed) { el.innerHTML = '<p class="placeholder">This topic is locked, so it takes no new replies.</p>'; return; }
    if (!s.signedIn) { el.innerHTML = `<p class="f-join"><a class="btn" href="${signIn()}">Sign in to join in</a> <span>It’s free, and your name stays private.</span></p>`; return; }
    el.innerHTML = composer(label, button);
    const form = el.querySelector('form');
    onSend(form, async () => {
      const r = await api(url, 'POST', { body: form.elements.body.value });
      if (r.ok && !r.held) await s.done(r);
      return r;
    });
  }
  function toPost(id) { const li = document.getElementById(`p${id}`); if (li) { li.scrollIntoView({ block: 'center' }); li.classList.add('is-new'); } }

  /* ---------- pages ---------- */
  const pages = {
    async front(el) {
      const find = params.get('q')?.trim(), view = ['latest', 'unanswered'].includes(params.get('view')) ? params.get('view') : null;
      const [r, hits] = await Promise.all([api(''), find ? api(`/threads?q=${encodeURIComponent(find)}`) : view ? api(`/threads?view=${view}`) : null]);
      const feet = el.querySelector('[data-stats]');
      if (!r.ok) { feet.innerHTML = problem(r); return; }
      const seen = read.all();
      for (const room of r.rooms) {
        const tr = el.querySelector(`[data-room="${room.id}"]`), t = room.last;
        if (!tr) continue;
        const fresh = Boolean(room.threads) && room.last_post > (seen[`r${room.id}`] ?? 0);
        tr.querySelector('.b-dot').classList.toggle('is-new', fresh);
        tr.querySelector('[data-state]').textContent = fresh ? 'New posts' : 'No new posts';
        tr.querySelector('[data-topics]').textContent = room.threads.toLocaleString();
        tr.querySelector('[data-posts]').textContent = room.posts.toLocaleString();
        tr.querySelector('.b-last').innerHTML = t ? `<a href="/forum/t/${t.id}/">${esc(t.title)}</a><br>${t.last_by ? `by ${esc(t.last_by)}, ` : ''}${when(t.last_post)}` : 'No posts yet';
      }
      const box = el.querySelector('[data-found]'); // the main page has no search box
      if (hits && box) {
        if (find) el.querySelector('input[name=q]').value = find;
        box.querySelector('h2').textContent = find ? `Topics matching “${find}”` : view === 'latest' ? 'Latest topics' : 'Topics waiting for a reply';
        box.querySelector('div').innerHTML = hits.ok ? list(hits.threads, true, find ? 'No topic titles match. Try one word, like a wrestler’s last name.' : view === 'latest' ? 'Nobody has posted yet. <a href="/forum/new/">Start the first topic</a>.' : 'Every topic has a reply.') : problem(hits);
        box.hidden = false;
      }
      if (r.following.length) { el.querySelector('[data-following]').innerHTML = list(r.following, true, ''); el.querySelector('[data-following-box]').hidden = false; }
      const n = r.stats, others = n.online - n.names.length, role = { admin: 'is-founder', supermod: 'is-super', moderator: 'is-mod' };
      feet.innerHTML = `<p>${count(n.posts, 'post')} in ${count(n.topics, 'topic')}. ${count(n.members, 'member')} signed up.${n.newest ? ` Newest member: <b>${person(n.newest)}</b>.` : ''}</p>
        <p>${count(n.online, 'member')} online in the last 15 minutes${n.names.length ? `: ${n.names.map((m) => `<span class="${role[m.role] ?? ''}">${person(m)}</span>`).join(', ')}${others > 0 ? ` and ${others} more` : ''}` : ''}.</p>
        <p class="b-key">Key: <span class="is-founder">Founder</span>, <span class="is-super">SuperMod</span>, <span class="is-mod">Moderator</span></p>`;
      if (r.reports) document.querySelectorAll('.b-bar [data-staff-link]').forEach((a) => { a.textContent = `Staff desk (${r.reports})`; });
    },
    async titles(el) {
      const r = await api('/titles');
      const date = (t) => new Date(t * 1000).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
      const nth = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'}`;
      const d = new Date(), first = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toLocaleDateString(undefined, { month: 'long', day: 'numeric', timeZone: 'UTC' });
      el.querySelectorAll('[data-belt]').forEach((li) => {
        const champ = li.querySelector('[data-champ]'), all = r.belts?.[li.dataset.belt] ?? [], now = all.find((x) => !x.lost), fan = li.dataset.kind === 'fan';
        if (!r.ok) { champ.innerHTML = problem(r); return; }
        const how = (x) => (!x.votes ? '' : x.score === null ? count(x.votes, 'thank-you', 'thanks') : `${x.score.toFixed(2)}★ from ${count(x.votes, 'rating')}`);
        champ.innerHTML = now
          ? `${face(now.who, 64)}<p><b>${person(now.who)}</b><br>${now.no > 1 ? `${nth(now.no)} reign, since` : 'Champion since'} ${date(now.won)} (${count(now.days, 'day')})${now.defenses ? `<br>${count(now.defenses, 'title defense')}` : ''}${how(now) ? `<br>Won with ${how(now)}` : ''}</p>`
          : `<p><b>Vacant</b><br>${fan ? `The next champion is crowned on ${first}.` : 'Nobody carries it right now.'}</p>`;
        if (!all.length) return;
        const best = Math.max(...all.map((x) => x.days)), long = best > 0 && all.length > 1 ? all.find((x) => x.days === best) : null;
        li.querySelector('[data-history]').innerHTML = `<details><summary>Title history (${count(all.length, 'reign')})</summary>
          ${long ? `<p>Longest reign: ${person(long.who)}, ${count(long.days, 'day')}.</p>` : ''}
          <table class="b-table"><thead><tr><th scope="col">Champion</th><th scope="col">Won</th><th scope="col">Days</th></tr></thead>
          <tbody>${all.slice().reverse().map((x) => `<tr><td>${person(x.who)}${x.no > 1 ? ` (${x.no})` : ''}${how(x) ? `<br><small>${how(x)}</small>` : ''}</td><td>${date(x.won)}</td><td>${x.days.toLocaleString()}${x.lost ? '' : '+'}${x.defenses ? `<br><small>${count(x.defenses, 'defense')}</small>` : ''}</td></tr>`).join('')}</tbody></table></details>`;
      });
    },
    async room(el) {
      const r = await api(`/threads?room=${el.dataset.room}&page=${Number(params.get('page')) || 1}`), out = el.querySelector('[data-latest]');
      out.innerHTML = r.ok ? list(r.threads, false, el.dataset.empty) + pager(r.page, r.pages) : problem(r);
      if (r.ok && r.threads.length) read.mark(`r${el.dataset.room}`, Math.max(read.all()[`r${el.dataset.room}`] ?? 0, ...r.threads.map((t) => t.last_post)));
    },
    async new(el) {
      const me = await M.ready, form = el.querySelector('form');
      if (!me) { el.querySelector('[data-gate]').innerHTML = `<p class="f-join"><a class="btn" href="${signIn()}">Sign in to start a topic</a></p>`; return; }
      form.hidden = false; el.querySelector('[data-gate]').hidden = true;
      form.querySelector('.f-tools').insertAdjacentHTML('beforebegin', PICKER);
      const want = params.get('room');
      if (want && [...form.elements.room.options].some((o) => o.value === want)) form.elements.room.value = want;
      onSend(form, async () => {
        const f = form.elements, r = await api('/threads', 'POST', { room: f.room.value, title: f.title.value, body: f.body.value, spoiler: f.spoiler.checked });
        if (r.ok && !r.held) location.href = `/forum/t/${r.id}/`;
        return r;
      });
    },
    async thread(el) {
      const id = location.pathname.match(/^\/forum\/t\/(\d+)/)?.[1];
      const draw = async (page, jump) => {
        const r = id ? await api(`/thread/${id}?page=${page}`) : { error: 'No topic chosen.' };
        if (!r.ok) { el.innerHTML = `${problem(r)}<p><a class="btn ghost" href="/forum/">Back to the forum</a></p>`; return; }
        const t = r.thread;
        document.title = `${t.title} · The Workrate Report forum`;
        r.closed = t.locked && !r.mod;
        read.mark(`t${id}`, Math.max(read.all()[`t${id}`] ?? 0, Math.min(t.posts, r.page * 25)));
        el.innerHTML = `<nav class="f-crumbs" aria-label="Forum"><a href="/forum/">Forum index</a> <span aria-hidden="true">»</span> <a href="/forum/r/${t.room}/">${esc(roomName(t.room))}</a></nav>
          <div class="f-top"><h1>${esc(t.title)}</h1><p>${t.pinned ? tag('Pinned') : ''}${t.locked ? tag('Locked') : ''}${t.hidden ? tag('Removed') : ''}${t.spoiler ? tag('Spoilers') : ''}
            ${t.match ? `<a class="btn ghost" href="/matches/${esc(t.match)}/">Read the review</a>` : ''}
            ${r.signedIn ? `<button type="button" class="btn ghost" data-follow aria-pressed="${r.following}">${r.following ? 'Following' : 'Follow'}</button>` : ''}</p></div>
          ${r.mod ? `<div class="f-mod" role="group" aria-label="Moderator tools"><b>Moderator</b>${[['pinned', 'Pin', 'Unpin'], ['locked', 'Lock', 'Unlock'], ['spoiler', 'Mark spoilers', 'Clear spoilers'], ['hidden', 'Remove topic', 'Restore topic']].map(([k, on, off]) => `<button type="button" class="linkish" data-set="${k}">${t[k] ? off : on}</button>`).join('')}
            ${t.match ? '' : `<label>Move to <select data-move>${rooms.filter((x) => x.id !== 'matches').map((x) => `<option value="${x.id}"${x.id === t.room ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`}<span class="desk-msg" role="status"></span></div>` : ''}
          ${t.spoiler && !jump && sessionStorage.getItem(`wr-spoil-${id}`) !== '1' ? '<div class="f-cover"><p>This topic gives away results.</p><button type="button" class="btn" data-uncover>Show the topic</button></div>' : ''}
          <div class="f-thread"><p class="f-heads" aria-hidden="true"><span>Author</span><span>Message</span></p><ol class="f-posts"></ol>${pager(r.page, r.pages)}<div class="f-reply"></div></div>`;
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
    mod: (el) => window.WRStaff.desk(el),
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

  document.querySelectorAll('[data-board-style]').forEach((b) => b.addEventListener('click', () => {
    document.documentElement.dataset.board = b.dataset.boardStyle;
    try { localStorage.setItem('wr-board', b.dataset.boardStyle); } catch {}
    pressed();
  }));
  const pressed = () => document.querySelectorAll('[data-board-style]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.boardStyle === (document.documentElement.dataset.board || 'night')));
  pressed();

  // staff.js loads after this file, so wait for the page's scripts as well as the member.
  const scripts = new Promise((go) => { if (document.readyState === 'complete') go(); else document.addEventListener('DOMContentLoaded', go); });
  Promise.all([M.ready, scripts]).then(() => {
    document.querySelectorAll('[data-forum]').forEach((el) => pages[el.dataset.forum](el));
    // Reviews are read far more than they're answered: load talk only when it's near.
    const near = new IntersectionObserver((seen) => seen.forEach((x) => { if (x.isIntersecting) { near.unobserve(x.target); matchThread(x.target); } }), { rootMargin: '600px' });
    document.querySelectorAll('[data-match-thread]').forEach((el) => near.observe(el));
  });
})();
