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

  const REL = 'target="_blank" rel="nofollow ugc noopener noreferrer"';
  /** One line of post text to safe HTML. Finished pieces are set aside as numbered tokens, so
   * nothing inside a link or `code` is formatted again and tags always close in order. */
  function inline(line) {
    const done = [], keep = (html) => `\u0001${done.push(html) - 1}\u0001`;
    const anchor = (url, inner) => `<a href="${esc(url)}" ${REL}>${inner}</a>`;
    const emph = (t) => t
      .replace(/\|\|(.+?)\|\|/g, (_, x) => keep(`<span class="f-spoil"><button type="button" data-spoil>Show spoiler</button><span hidden>${emph(x)}</span></span>`))
      // A run of stars is a rating (***1/2) unless it hugs words on both sides.
      .replace(/(^|[^*\w])\*\*\*(?=[^\s*])(.*?[^\s*])\*\*\*(?![*\w])/g, (_, a, x) => a + keep(`<strong><em>${emph(x)}</em></strong>`))
      .replace(/(^|[^*\w])\*\*(?=[^\s*])(.*?[^\s*])\*\*(?![*\w])/g, (_, a, x) => a + keep(`<strong>${emph(x)}</strong>`))
      .replace(/(^|[^*\w])\*(?=[^\s*])(.*?[^\s*])\*(?![*\w])/g, (_, a, x) => a + keep(`<em>${emph(x)}</em>`))
      .replace(/(^|[^\w])_(?=[^\s_])(.*?[^\s_])_(?!\w)/g, (_, a, x) => a + keep(`<em>${emph(x)}</em>`))
      .replace(/~~(?=[^\s~])(.*?[^\s~])~~/g, (_, x) => keep(`<s>${emph(x)}</s>`));
    let t = String(line).replace(/\u0001/g, '')
      .replace(/`([^`]+)`/g, (_, x) => keep(`<code>${esc(x)}</code>`))
      .replace(/!\[([^[\]]*)\]\(pic:([\w-]{24})\)/g, (_, alt, id) => keep(`<img class="f-pic" src="/media/pic/${id}" alt="${esc(alt === ALT ? '' : alt) || 'Picture without a description'}" loading="lazy" decoding="async">`))
      .replace(/\\([\\`*_~|[\]()#>-])/g, (_, c) => keep(esc(c)))
      // A label that looks like an address could lie, so the real address is shown instead.
      .replace(/\[([^[\]]+)\]\((https?:\/\/(?:[^\s()<>"]|\([^\s()<>"]*\))+)\)/g, (_, words, url) => (/https?:|\w\.[a-z]{2,}(?:\/|$|\s)/i.test(words)
        ? keep(anchor(url, esc(url))) : keep(`<a href="${esc(url)}" ${REL}>`) + words + keep('</a>')))
      .replace(/https?:\/\/[^\s<>|\u0001]+|:[a-z]+:/g, (u) => {
        if (u[0] === ':') return SMILIES.includes(u.slice(1, -1)) ? keep(smilies(u)) : u;
        const end = u.match(/["'>.,;:!?)\]*_~]+$/)?.[0] ?? '', url = u.slice(0, u.length - end.length);
        return keep(anchor(url, esc(url))) + end;
      });
    t = emph(esc(t));
    while (/\u0001/.test(t)) t = t.replace(/\u0001(\d+)\u0001/g, (_, n) => done[n]);
    return t;
  }
  const ALT = 'Describe the picture';
  /** A YouTube link alone on its line becomes a player that loads when it's pressed. */
  const VIDEO = /^\s*https?:\/\/(?:(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:[^\s#]*&)?v=|shorts\/|live\/)|youtu\.be\/)([\w-]{11})(?:[?&#/]\S*)?\s*$/;
  const video = (id) => `<div class="video f-video" data-yt="${id}"><button type="button" style="--thumb:url(https://i.ytimg.com/vi/${id}/hqdefault.jpg)" aria-label="Play YouTube video"></button></div>`;
  /** Post text to safe HTML: markdown, links, smilies, > quotes and ||spoilers||. */
  function format(body) {
    const out = [], rows = String(body ?? '').split('\n');
    let kind = '', held = [], start = 1;
    const flush = () => {
      if (kind === 'p') out.push(`<p>${held.map(inline).join('<br>')}</p>`);
      if (kind === 'quote') out.push(`<blockquote>${held.map(inline).join('<br>')}</blockquote>`);
      if (kind === 'ul' || kind === 'ol') out.push(`<${kind}${kind === 'ol' && start !== 1 ? ` start="${start}"` : ''}>${held.map((x) => `<li>${inline(x)}</li>`).join('')}</${kind}>`);
      kind = ''; held = [];
    };
    const add = (k, row) => { if (kind !== k) flush(); kind = k; held.push(row); };
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      let m;
      if (/^```/.test(row)) {
        flush();
        const code = [];
        while (++i < rows.length && !/^```\s*$/.test(rows[i])) code.push(rows[i]);
        out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
      } else if (!row.trim()) flush();
      else if ((m = row.match(/^>\s?(.*)$/))) add('quote', m[1]);
      else if ((m = row.match(/^(#{1,3})\s+(.+)$/))) { flush(); out.push(`<h${m[1].length + 2}>${inline(m[2])}</h${m[1].length + 2}>`); }
      else if ((m = row.match(VIDEO))) { flush(); out.push(video(m[1])); }
      else if (/^-{3,}\s*$/.test(row)) { flush(); out.push('<hr>'); }
      else if ((m = row.match(/^\s{0,3}[-*+]\s+(.+)$/))) add('ul', m[1]);
      else if ((m = row.match(/^\s{0,3}(\d{1,3})[.)]\s+(.+)$/))) { if (kind !== 'ol') { flush(); start = Number(m[1]); } add('ol', m[2]); }
      else add('p', row);
    }
    flush();
    return out.join('');
  }

  const WRAPS = { bold: ['**', 'bold words'], italic: ['*', 'italic words'], strike: ['~~', 'crossed out'], spoiler: ['||', 'spoiler'], code: ['`', 'code'] };
  const LINES = { heading: [/^#{1,3}\s+/, () => '## '], list: [/^[-*+]\s+/, () => '- '], numbers: [/^\d{1,3}[.)]\s+/, (i) => `${i + 1}. `], quote: [/^>\s?/, () => '> '] };
  /** What a toolbar button does to the text and the selection. Pressing it again takes it off. */
  function mark(what, text, from, to) {
    const swap = (a, b, words, pick = [0, words.length]) => ({ text: text.slice(0, a) + words + text.slice(b), from: a + pick[0], to: a + pick[1] });
    if (LINES[what]) {
      const [has, prefix] = LINES[what], a = text.lastIndexOf('\n', from - 1) + 1, z = text.indexOf('\n', to), b = z < 0 ? text.length : z;
      const rows = text.slice(a, b).split('\n'), off = rows.every((r) => has.test(r));
      const next = rows.map((r, i) => (off ? r.replace(has, '') : prefix(i) + (what === 'quote' ? r : r.replace(/^(?:#{1,3}|[-*+]|\d{1,3}[.)])\s+/, '')))).join('\n');
      return swap(a, b, next, from === to ? [next.length, next.length] : undefined);
    }
    while (from < to && /\s/.test(text[from])) from++;
    while (to > from && /\s/.test(text[to - 1])) to--;
    const words = text.slice(from, to);
    if (what === 'link') {
      const url = /^https?:\/\/\S+$/.test(words), label = url ? 'link words' : words || 'link words';
      return swap(from, to, `[${label}](${url ? words : 'https://'})`, url ? [1, 1 + label.length] : [label.length + 3, label.length + 11]);
    }
    const [m, example] = WRAPS[what], n = m.length, before = text.slice(0, from), after = text.slice(to);
    const lone = what !== 'italic' || !/(^|[^*])\*\*$/.test(before); // the stars around it are bold's, not italic's
    if (words && lone && before.endsWith(m) && after.startsWith(m)) return swap(from - n, to + n, words);
    const inner = words || example;
    return swap(from, to, m + inner + m, [n, n + inner.length]);
  }
  /** The text a Quote button puts in the reply box: no nested quotes, spoilers kept hidden. */
  const quoted = (name, body) => `> ${name} wrote:\n${body.replace(/!\[([^[\]\n]*)\]\(pic:[\w-]{24}\)/g, (_, alt) => `(Picture${alt && alt !== ALT ? `: ${alt}` : ''})`).split('\n').filter((l) => l.trim() && !l.startsWith('>')).slice(0, 8).map((l) => `> ${l}`).join('\n')}\n\n`;
  function ago(t, now = Date.now() / 1000) {
    const s = Math.max(0, now - t);
    for (const [size, word] of [[86400, 'day'], [3600, 'hour'], [60, 'minute']]) {
      const n = Math.floor(s / size);
      if (word === 'day' && n > 13) return new Date(t * 1000).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
      if (n) return `${n} ${word}${n === 1 ? '' : 's'} ago`;
    }
    return 'just now';
  }
  if (typeof module !== 'undefined') { module.exports = { format, mark, quoted, ago, signature, SMILIES }; return; }

  const M = window.WRMember, api = async (path, method = 'GET', body) => {
    const r = await M.json(`/api/forum${path}`, method === 'GET' ? {} : { method, body: JSON.stringify(body ?? {}) });
    if (r.locked) window.WRStaff?.login(); // the staff tools timed out
    return r;
  };
  const params = new URLSearchParams(location.search);
  const signIn = () => `/account/?return=${encodeURIComponent(location.pathname + location.search)}`;
  const when = (t) => `<time datetime="${new Date(t * 1000).toISOString()}" title="${esc(new Date(t * 1000).toLocaleString())}">${ago(t)}</time>`;
  const count = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
  const face = (a, size) => `<img class="f-face" src="${a ? M.avatar(a.avatar) : '/avatars/emblem.webp'}" alt="" width="${size}" height="${size}" loading="lazy" decoding="async">`;
  const problem = (r) => `<p class="placeholder">${esc(r.error || 'The forum didn’t answer. Reload the page to try again.')}</p>`;
  const tag = (word) => `<span class="f-tag">${word}</span>`;
  let rooms = JSON.parse(document.getElementById('forumRooms')?.textContent || '[]'); // as built; pages that need today's list ask for it
  const roomOf = (t) => t.room_name || rooms.find((r) => r.id === t.room)?.name || '';

  /** What this browser has already read: { t<topic>: posts seen, r<room>: newest post seen }. */
  const read = {
    all() { try { return JSON.parse(localStorage.getItem('wr-read')) || {}; } catch { return {}; } },
    mark(key, value) {
      const all = { ...this.all() }; delete all[key]; all[key] = value; // newest last, so the oldest drop off
      try { localStorage.setItem('wr-read', JSON.stringify(Object.fromEntries(Object.entries(all).slice(-600)))); } catch {}
    },
  };
  const person = (a) => (a?.bot ? esc(a.name) : a ? `<a href="/u/${encodeURIComponent(a.handle)}/">${esc(a.name)}</a>${a.staff ? ` <span class="f-staffer">[${esc(a.staff)}]</span>` : ''}` : 'Former member');

  function row(t, showRoom, seen) {
    const fresh = t.unread === undefined ? t.posts > (seen[`t${t.id}`] ?? 0) : t.unread > 0;
    const state = `${t.locked ? 'Locked' : fresh ? 'New posts' : 'No new posts'}`;
    return `<tr class="${fresh ? 'is-unread' : ''}"><td class="b-icon"><span class="b-dot${t.locked ? ' is-locked' : fresh ? ' is-new' : ''}">${face(t.author, 44)}<span class="visually-hidden">${state}</span></span></td>
      <td class="b-main"><h3>${t.pinned ? '<b class="b-kind">Sticky:</b> ' : ''}<a href="/forum/t/${t.id}/">${esc(t.title)}</a></h3>
        <p>${t.locked ? tag('Locked') : ''}${t.spoiler ? tag('Spoilers') : ''}${t.unread ? tag(`${t.unread} new`) : ''}${t.author ? `By ${person(t.author)}` : t.match?.startsWith('dream-') ? 'Dream match' : 'Review topic'}${showRoom && roomOf(t) ? ` in <a href="/forum/r/${t.room}/">${esc(roomOf(t))}</a>` : ''}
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
  const BUTTONS = [['bold', '<b>B</b>', 'Bold (Ctrl B)'], ['italic', '<i>I</i>', 'Italic (Ctrl I)'], ['strike', '<s>S</s>', 'Crossed out'], ['heading', 'Heading'], ['list', 'List'], ['numbers', '1. 2. 3.', 'Numbered list'], ['quote', 'Quote'], ['link', 'Link', 'Link (Ctrl K)'], ['picture', 'Picture', 'Add a picture'], ['spoiler', 'Spoiler', 'Hide as a spoiler'], ['code', 'Code']];
  const HELP = [['**bold**', '**bold**'], ['*italic*', '*italic*'], ['## Heading', ''], ['- a list', ''], ['1. a numbered list', ''], ['> a quote', ''], ['[the match](https://…)', ''], ['a YouTube link on its own line', ''], ['||hidden||', ''], ['~~crossed out~~', '~~crossed out~~']];
  /** The post editor: used for new topics, replies and edits. */
  const editor = (label, rows = 7) => `<div class="f-ed"><div class="f-tabs" role="group" aria-label="View"><button type="button" data-view="write" aria-pressed="true">Write</button><button type="button" data-view="show" aria-pressed="false">Preview</button></div>
    <div class="f-bar" role="group" aria-label="Formatting">${BUTTONS.map(([k, face, title]) => `<button type="button" class="b-btn" data-md="${k}"${title ? ` title="${title}" aria-label="${title.replace(/ \(.*/, '')}"` : ''}>${face}</button>`).join('')}</div>
    <label class="field">${label}<textarea name="body" rows="${rows}" maxlength="5000" required></textarea></label>
    <input type="file" accept="image/*" data-pic aria-label="Choose a picture" hidden>
    <div class="f-show f-body" aria-label="Preview" role="region" tabindex="-1" hidden></div>
    ${PICKER}
    <p class="f-under"><span data-left></span><span data-draft hidden>We kept your unfinished words. <button type="button" class="linkish" data-fresh>Start over</button></span></p>
    <details class="f-help"><summary>Formatting help</summary><ul>${HELP.map(([x, y]) => `<li><code>${esc(x)}</code>${y ? ` ${inline(y)}` : ''}</li>`).join('')}</ul><p>Put <code>\\</code> in front of a symbol to show it as it is. Star ratings like ***1/2 are safe.</p><p>Pictures: add ones you took or are allowed to share, and say who took them. Pictures from a web search usually belong to someone.</p></details></div>`;
  const composer = (label, button, rows) => `<form class="f-write" novalidate>${editor(label, rows)}
    <div class="f-send"><button class="btn" type="submit">${button}</button><p class="desk-msg" role="status" aria-live="polite"></p></div></form>`;
  const drafts = {
    get(key) { try { return localStorage.getItem(`wr-draft${key}`); } catch { return null; } },
    set(key, text) { try { if (text) localStorage.setItem(`wr-draft${key}`, text); else localStorage.removeItem(`wr-draft${key}`); } catch {} },
  };
  /** Wires an editor: the preview, the letter count, and a draft kept in this browser until it's sent. */
  function wire(form, key, first = '') {
    const a = form.elements.body, ed = form.querySelector('.f-ed'), show = ed.querySelector('.f-show'), note = ed.querySelector('[data-draft]'), kept = drafts.get(key);
    const left = () => { ed.querySelector('[data-left]').textContent = `${a.value.length.toLocaleString()} of 5,000 characters`; };
    const view = (on) => {
      if (on) show.innerHTML = format(a.value) || '<p>Nothing to show yet.</p>';
      show.hidden = !on;
      ed.querySelectorAll('.f-bar, .field, .f-smilies').forEach((x) => { x.hidden = on; });
      ed.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', (b.dataset.view === 'show') === on));
    };
    a.value = kept ?? first; note.hidden = kept === null || kept === first; left();
    a.addEventListener('input', () => { left(); drafts.set(key, a.value.trim() && a.value !== first ? a.value : ''); });
    ed.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => { view(b.dataset.view === 'show'); if (b.dataset.view === 'write') a.focus(); }));
    ed.querySelector('[data-fresh]').addEventListener('click', () => { a.value = first; drafts.set(key, ''); note.hidden = true; left(); view(false); a.focus(); });
    a.addEventListener('keydown', (ev) => {
      const what = (ev.ctrlKey || ev.metaKey) && !ev.altKey && !ev.shiftKey && { b: 'bold', i: 'italic', k: 'link' }[ev.key.toLowerCase()];
      if (what) { ev.preventDefault(); apply(a, what); }
    });
    form.addEventListener('submit', () => view(false), true);
    const pick = ed.querySelector('[data-pic]'), found = (list) => [...(list ?? [])].find((f) => f.type.startsWith('image/'));
    pick.addEventListener('change', () => { if (pick.files[0]) picture(form, pick.files[0]); pick.value = ''; });
    for (const [on, from] of [['paste', 'clipboardData'], ['drop', 'dataTransfer']]) a.addEventListener(on, (ev) => { const f = found(ev[from]?.files); if (f) { ev.preventDefault(); picture(form, f); } });
    return { sent: () => drafts.set(key, '') };
  }
  /** Types into the box the way a person would, so Ctrl Z still works. */
  function type(a, words, from, to) {
    a.focus(); a.setSelectionRange(from, to);
    if (document.execCommand?.(words ? 'insertText' : 'delete', false, words)) return;
    a.setRangeText(words, from, to, 'end'); a.dispatchEvent(new Event('input', { bubbles: true }));
  }
  /** Shrinks a picture to a clean JPEG. Drawing it again leaves out camera and location data. */
  async function shrink(file) {
    const pic = await createImageBitmap(file);
    let side = 1600;
    for (let quality = 0.86; ; quality -= 0.12) {
      const k = Math.min(1, side / Math.max(pic.width, pic.height)), c = document.createElement('canvas');
      c.width = Math.round(pic.width * k); c.height = Math.round(pic.height * k);
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(pic, 0, 0, c.width, c.height);
      const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', quality));
      if (blob.size <= 650_000 || quality < 0.4) return blob;
      side = 1280;
    }
  }
  /** Uploads a picture and names it in the text, with its description selected to type over. */
  async function picture(form, file) {
    const a = form.elements.body, max = M.me?.media;
    if (max && !max.pictures) return say(form, `You can’t add pictures yet. ${max.note}`);
    if (max && (a.value.match(/\]\(pic:/g) ?? []).length >= max.pictures) return say(form, `That’s the most pictures for one post. ${max.note}`);
    if (!file) return form.querySelector('[data-pic]').click();
    say(form, 'Adding your picture…', false);
    let blob;
    try { blob = await shrink(file); } catch { return say(form, 'That file isn’t a picture this browser can read'); }
    const r = await M.json('/api/forum/pictures', { method: 'PUT', body: blob, headers: { 'content-type': 'image/jpeg' } }).catch(() => ({}));
    if (!r.ok) return say(form, r.error || 'The picture didn’t upload. Try again.');
    const at = a.selectionEnd, lead = at && a.value[at - 1] !== '\n' ? '\n' : '', words = `${lead}![${ALT}](pic:${r.id})\n`;
    if (a.value.length + words.length > a.maxLength) return say(form, 'There’s no room left in this post for a picture');
    form.querySelector('[data-view=write]').click();
    type(a, words, at, at); a.setSelectionRange(at + lead.length + 2, at + lead.length + 2 + ALT.length);
    say(form, r.held ? 'Added. The staff will check it before others can see it.' : 'Added. Describe it for people who can’t see it, and say below it who took it.', false);
  }
  function apply(a, what) {
    if (what === 'picture') { picture(a.form); return; }
    const old = a.value, r = mark(what, old, a.selectionStart, a.selectionEnd);
    if (r.text.length > a.maxLength) return;
    let x = 0, y = 0; // change only the part that differs
    while (x < old.length && x < r.text.length && old[x] === r.text[x]) x++;
    while (y < old.length - x && y < r.text.length - x && old.at(-1 - y) === r.text.at(-1 - y)) y++;
    if (old !== r.text) type(a, r.text.slice(x, r.text.length - y), x, old.length - y);
    a.setSelectionRange(r.from, r.to);
  }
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
    const play = ev.target.closest('.f-video button');
    if (play) {
      const box = play.parentElement, f = document.createElement('iframe');
      f.src = `https://www.youtube-nocookie.com/embed/${box.dataset.yt}?autoplay=1&rel=0`; f.title = 'YouTube video'; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true;
      box.replaceChildren(f); return;
    }
    const spoil = ev.target.closest('[data-spoil]');
    if (spoil) { spoil.nextElementSibling.hidden = false; spoil.remove(); return; }
    const face = ev.target.closest('[data-smile]');
    if (face) {
      const a = face.closest('form').querySelector('textarea'), at = a.selectionStart, gap = at && !/\s/.test(a.value[at - 1]) ? ' ' : '', words = `${gap}:${face.dataset.smile}: `;
      if (a.value.length + words.length <= a.maxLength) type(a, words, at, a.selectionEnd);
      return;
    }
    const button = ev.target.closest('[data-md]');
    if (button) apply(button.closest('form').querySelector('textarea'), button.dataset.md);
  });

  // A picture that is waiting for the staff, or was taken down, says so.
  document.addEventListener('error', (ev) => {
    if (ev.target.matches?.('img.f-pic')) ev.target.replaceWith(Object.assign(document.createElement('span'), { className: 'f-nopic', textContent: 'This picture is waiting for the staff or was removed.' }));
  }, true);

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
    if (p.state === 'hidden' && !s.mod) return `<li class="f-post is-gone" id="p${p.id}"><p>This post was removed, or it’s waiting for the staff.</p></li>`;
    const btn = (act, word) => `<button type="button" class="b-btn" data-act="${act}">${word}</button>`, act = [], mod = [];
    if (s.signedIn && p.state === 'ok') {
      if (!s.closed) act.push(btn('quote', 'Quote'));
      if (p.own) act.push(...(p.moderated && !s.mod ? [] : [btn('edit', 'Edit')]), btn('delete', 'Delete'));
      else act.push(btn('report', 'Report'));
    }
    if (p.manage) {
      if (p.state === 'ok' && !p.own) mod.push(btn('edit', 'Edit'));
      mod.push(p.state === 'ok' ? btn('hide', 'Remove') : btn('restore', 'Restore'));
      if (!p.own && p.author?.handle) mod.push(btn('member', 'Member tools'));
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
      <div class="f-who"><b class="f-name ${role}">${person(p.author)}</b>${p.author?.bot ? '<span class="f-player">WRW’s referee, a bot</span>' : ''}${p.author?.player ? `<span class="f-player">WRW character, played by ${esc(p.author.player)}</span>` : ''}${face(p.author, 112)}${p.author?.online ? '<span class="f-online">Online now</span>' : ''}
        ${r ? `<div class="f-rank"><span>${esc(r.name)}</span>${r.belt ? `<a href="/forum/titles/${esc(r.belt)}/"><img class="f-belt" src="/board/belts/${esc(r.belt)}-small.webp" alt="${esc(r.name)} belt" width="380" height="178" loading="lazy" decoding="async"></a>` : ''}
          ${r.also ? `<span>Also ${esc(r.also.join(' and '))}</span>` : ''}${r.stars ? `<span class="f-stars" role="img" aria-label="Rank ${r.stars} of 7">${'★'.repeat(r.stars)}</span>` : ''}${r.role && r.role !== r.name ? `<span>${r.role}</span>` : ''}${r.seat ? `<a class="f-seat" href="/membership/">${esc(r.seat)}</a>` : ''}${r.team ? '<a class="f-team" href="/team/">WRW Team</a>' : ''}<span class="f-total">Posts: ${r.posts.toLocaleString()}</span></div>` : ''}</div>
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
        a.form.querySelector('[data-view=write]').click();
        type(a, (a.value.trim() ? '\n\n' : '') + quoted(p.author?.name ?? 'Former member', p.body), a.value.length, a.value.length);
        a.scrollIntoView({ block: 'center' });
        return;
      }
      if (act === 'edit') {
        const box = li.querySelector('.f-body');
        box.innerHTML = composer(p.own ? 'Edit your post' : `Edit ${esc(p.author?.name ?? 'this')}’s post`, 'Save changes', Math.min(16, Math.max(7, p.body.split('\n').length + 2)));
        li.querySelectorAll('footer, .f-sig').forEach((x) => { x.hidden = true; });
        const form = box.querySelector('form');
        const { sent } = wire(form, `/post/${p.id}`, p.body);
        form.elements.body.focus();
        const cancel = Object.assign(document.createElement('button'), { type: 'button', className: 'btn ghost', textContent: 'Cancel' });
        cancel.addEventListener('click', () => { sent(); posts(ol, s, reload); });
        form.querySelector('[type=submit]').after(cancel);
        onSend(form, async () => {
          const r = await api(`/post/${p.id}`, 'PATCH', { body: form.elements.body.value });
          if (r.ok) sent();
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
    const form = el.querySelector('form'), { sent } = wire(form, url);
    onSend(form, async () => {
      const r = await api(url, 'POST', { body: form.elements.body.value });
      if (r.ok) sent();
      if (r.ok && !r.held) await s.done(r);
      return r;
    });
  }
  function toPost(id) { const li = document.getElementById(`p${id}`); if (li) { li.scrollIntoView({ block: 'center' }); li.classList.add('is-new'); } }

  /* ---------- the WRW titles ---------- */
  const date = (t) => new Date(t * 1000).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
  const nth = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'}`;
  const crowning = () => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toLocaleDateString(undefined, { month: 'long', day: 'numeric', timeZone: 'UTC' }); };
  const beltName = (slug) => `WRW ${slug.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')} title`;
  const how = (x) => (!x.votes ? '' : x.score === null ? count(x.votes, 'thank-you', 'thanks') : `${x.score.toFixed(2)}★ from ${count(x.votes, 'rating')}`);
  /** The champion's card: who holds the belt, since when, and how it was won. */
  function champion(all, fan) {
    const now = all.find((x) => !x.lost);
    return now
      ? `${face(now.who, 64)}<p><b>${person(now.who)}</b><br>${now.no > 1 ? `${nth(now.no)} reign, since` : 'Champion since'} ${date(now.won)} (${count(now.days, 'day')})${now.defenses ? `<br>${count(now.defenses, 'title defense')}` : ''}${how(now) ? `<br>Won with ${how(now)}` : ''}</p>`
      : `<p><b>Vacant</b><br>${fan ? `The next champion is crowned on ${crowning()}.` : 'Nobody carries it right now.'}</p>`;
  }

  /** The main page's numbers: the live ones, and crowds once they're worth showing. */
  function numbers(ul, n) {
    if (!ul) return;
    const d = new Date(), today = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    const show = [...ul.querySelectorAll('[data-show]')].find((li) => Date.parse(li.dataset.show) >= today);
    if (show) { const days = Math.round((Date.parse(show.dataset.show) - today) / 864e5); show.querySelector('b').textContent = days || 'Today'; show.querySelector('[data-unit]').textContent = days ? `${days === 1 ? 'day' : 'days'} to` : 'is'; show.hidden = false; }
    if (!n) return;
    const live = (name, value, words) => { const li = ul.querySelector(`[data-live="${name}"]`); li.querySelector('b').textContent = value.toLocaleString(); li.querySelector('span').innerHTML = words; li.hidden = false; };
    if (n.champion) live('champion', n.champion.days, `${n.champion.days === 1 ? 'day' : 'days'} with ${person(n.champion)} as <a href="/forum/titles/wrw/">WRW Champion</a>`);
    if (n.votes) live('votes', n.votes, `<a href="/dream/">dream match ${n.votes === 1 ? 'vote' : 'votes'}</a>`);
    ul.querySelectorAll('[data-crowd]').forEach((li) => { const x = n[li.dataset.crowd]; if (x >= Number(li.dataset.from)) { li.querySelector('b').textContent = x.toLocaleString(); li.hidden = false; } });
  }

  /** The rooms as they are today. The page is built with the first eight, so it's only redrawn when something changed. */
  function drawRooms(table, list) {
    const now = [...table.querySelectorAll('[data-room]')].map((tr) => [tr.dataset.room, tr.querySelector('h2').textContent, tr.querySelector('.b-main p').textContent.trim(), tr.querySelector('img').getAttribute('src')]);
    const want = list.map((r) => [r.id, r.name, `${r.note}.`, `/avatars/${r.icon}.webp`]);
    if (JSON.stringify(now) === JSON.stringify(want)) return;
    table.querySelectorAll('tbody').forEach((b) => b.remove());
    table.insertAdjacentHTML('beforeend', [...new Set(list.map((r) => r.group))].map((g) => `<tbody><tr class="b-group"><th scope="colgroup" colspan="5">${esc(g)}</th></tr>${list.filter((r) => r.group === g).map((r) => `<tr data-room="${esc(r.id)}"><td class="b-icon"><span class="b-dot"><img src="/avatars/${esc(r.icon)}.webp" alt="" width="60" height="60"><span class="visually-hidden" data-state></span></span></td>
      <td class="b-main"><h2><a href="/forum/r/${esc(r.id)}/">${esc(r.name)}</a></h2><p>${esc(r.note)}.</p></td><td class="b-num" data-topics></td><td class="b-num" data-posts></td><td class="b-last"></td></tr>`).join('')}</tbody>`).join(''));
  }

  /* ---------- pages ---------- */
  const pages = {
    async front(el) {
      const find = params.get('q')?.trim(), view = ['latest', 'unanswered'].includes(params.get('view')) ? params.get('view') : null;
      const [r, hits] = await Promise.all([api(''), find ? api(`/threads?q=${encodeURIComponent(find)}`) : view ? api(`/threads?view=${view}`) : null]);
      const feet = el.querySelector('[data-stats]');
      numbers(el.querySelector('[data-numbers]'), r.stats);
      if (!r.ok) { if (feet) feet.innerHTML = problem(r); return; }
      const seen = read.all(), all = el.querySelector('[data-all-rooms]');
      if (all) drawRooms(all, r.rooms);
      for (const room of r.rooms) {
        const tr = el.querySelector(`[data-room="${room.id}"]`), t = room.last;
        if (!tr) continue;
        tr.querySelector('.b-main a').textContent = room.name; tr.querySelector('.b-main p').textContent = `${room.note}.`;
        const fresh = Boolean(room.threads) && room.last_post > (seen[`r${room.id}`] ?? 0);
        tr.querySelector('.b-dot').classList.toggle('is-new', fresh);
        tr.querySelector('[data-state]').textContent = fresh ? 'New posts' : 'No new posts';
        tr.querySelector('[data-topics]').textContent = room.threads.toLocaleString();
        tr.querySelector('[data-posts]').textContent = room.posts.toLocaleString();
        const word = tr.querySelector('[data-word]'); if (word) word.textContent = room.posts === 1 ? 'post' : 'posts';
        tr.querySelector('.b-last').innerHTML = t ? `<a href="/forum/t/${t.id}/">${esc(t.title)}</a><br>${t.last_by ? `by ${esc(t.last_by)}, ` : ''}${when(t.last_post)}` : 'No posts yet';
      }
      el.querySelectorAll('[data-room]').forEach((tr) => { if (!r.rooms.some((x) => x.id === tr.dataset.room)) tr.remove(); });
      const box = el.querySelector('[data-found]'); // the main page has no search box
      if (hits && box) {
        if (find) el.querySelector('input[name=q]').value = find;
        box.querySelector('h2').textContent = find ? `Topics matching “${find}”` : view === 'latest' ? 'Latest topics' : 'Topics waiting for a reply';
        box.querySelector('div').innerHTML = hits.ok ? list(hits.threads, true, find ? 'No topic titles match. Try one word, like a wrestler’s last name.' : view === 'latest' ? 'Nobody has posted yet. <a href="/forum/new/">Start the first topic</a>.' : 'Every topic has a reply.') : problem(hits);
        box.hidden = false;
      }
      if (r.following.length) { el.querySelector('[data-following]').innerHTML = list(r.following, true, ''); el.querySelector('[data-following-box]').hidden = false; }
      const n = r.stats, others = n.online - n.names.length, role = { admin: 'is-founder', supermod: 'is-super', moderator: 'is-mod' };
      if (feet) feet.innerHTML = `<p>${count(n.posts, 'post')} in ${count(n.topics, 'topic')}. ${count(n.members, 'member')} signed up.${n.newest ? ` Newest member: <b>${person(n.newest)}</b>.` : ''}</p>
        <p>${count(n.online, 'member')} online in the last 15 minutes${n.names.length ? `: ${n.names.map((m) => `<span class="${role[m.role] ?? ''}">${person(m)}</span>`).join(', ')}${others > 0 ? ` and ${others} more` : ''}` : ''}.</p>
        <p class="b-key">Key: <span class="is-founder">Founder</span>, <span class="is-super">SuperMod</span>, <span class="is-mod">Moderator</span></p>`;
      if (r.reports) document.querySelectorAll('.b-bar [data-staff-link]').forEach((a) => { a.textContent = `${M.me?.role === 'admin' ? 'Control page' : 'Staff desk'} (${r.reports})`; });
    },
    async titles(el) {
      const r = await api('/titles');
      el.querySelectorAll('[data-belt]').forEach((li) => {
        const all = r.belts?.[li.dataset.belt] ?? [];
        li.querySelector('[data-champ]').innerHTML = r.ok ? champion(all, li.dataset.kind === 'fan') : problem(r);
        if (all.length) li.querySelector('[data-history]').textContent = `Title history (${count(all.length, 'reign')})`;
      });
    },
    async belt(el) {
      const r = await api('/titles'), slug = el.dataset.belt, fan = el.dataset.kind === 'fan', all = r.belts?.[slug] ?? [], out = (name) => el.querySelector(`[data-${name}]`);
      if (!r.ok) { out('champ').innerHTML = problem(r); return; }
      out('champ').innerHTML = champion(all, fan);
      const top = (k) => all.reduce((x, y) => (y[k] > (x?.[k] ?? 0) ? y : x), null), long = top('days'), wins = top('no'), def = top('defenses');
      const facts = [['Reigns', all.length.toLocaleString()], ['Champions', new Set(all.map((x) => x.who?.handle)).size.toLocaleString()],
        long && ['Longest reign', `${person(long.who)}, ${count(long.days, 'day')}`], wins && ['Most reigns', `${person(wins.who)}, ${wins.no}`], def && ['Most defenses', `${person(def.who)}, ${def.defenses}`]];
      if (all.length) out('facts').innerHTML = facts.filter(Boolean).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
      out('history').innerHTML = all.length ? `<table class="b-table w-table"><thead><tr><th scope="col" class="b-num">No.</th><th scope="col">Champion</th><th scope="col">Won</th><th scope="col">Lost</th><th scope="col" class="b-num">Days</th></tr></thead>
        <tbody>${all.map((x, i) => `<tr${x.lost ? '' : ' class="is-now"'}><td class="b-num">${i + 1}</td><td>${person(x.who)}${x.no > 1 ? ` (${x.no})` : ''}${how(x) || x.defenses ? `<br><small>${[how(x) && `Won with ${how(x)}`, x.defenses && count(x.defenses, 'title defense')].filter(Boolean).join(', ')}</small>` : ''}</td><td>${date(x.won)}</td><td>${x.lost ? date(x.lost) : 'Champion now'}</td><td class="b-num">${x.days.toLocaleString()}${x.lost ? '' : '+'}</td></tr>`).reverse().join('')}</tbody></table>`
        : `<p class="placeholder">${fan ? `Nobody has held this one yet. The first champion could be crowned on ${crowning()}, and it could be you.` : 'Nobody has carried this one yet.'}</p>`;
      const race = r.contenders?.[slug];
      if (out('race')) out('race').innerHTML = race?.length ? `<ol class="w-race">${race.map((x) => `<li>${face(x.who, 48)}<p><b>${person(x.who)}</b>${x.champion ? ' <span class="f-tag">Champion</span>' : ''}<br><small>${how(x)}${x.ready ? '' : ', needs more votes to qualify'}</small></p></li>`).join('')}</ol>`
        : '<p class="placeholder">Nobody is in the race yet this month. One great post could put you on top. <a href="/forum/new/">Start a topic</a></p>';
    },
    async records(el) {
      const r = await api('/titles');
      el.querySelectorAll('[data-record]').forEach((box) => {
        const k = box.dataset.record, list = r.records?.[k] ?? [], unit = { titles: ['title'], days: ['day'], longest: ['day'], defenses: ['defense'], doubles: ['belt'], youngest: ['day old', 'days old'] }[k];
        box.innerHTML = !r.ok ? problem(r) : list.length ? `<ol class="w-race">${list.map((x) => `<li>${face(x.who, 48)}<p><b>${person(x.who)}</b><br><small>${count(x.n, ...unit)}${x.belt ? `, <a href="/forum/titles/${esc(x.belt)}/">${esc(beltName(x.belt))}</a>, won ${date(x.won)}` : ''}</small></p></li>`).join('')}</ol>`
          : `<p class="placeholder">${el.dataset.none}</p>`;
      });
    },
    async room(el) {
      const r = await api(`/threads?room=${el.dataset.room}&page=${Number(params.get('page')) || 1}`), out = el.querySelector('[data-latest]');
      out.innerHTML = r.ok ? list(r.threads, false, el.dataset.empty) + pager(r.page, r.pages) : problem(r);
      if (r.ok) {
        const top = el.querySelector('.f-top'), { name, note, min, closed } = r.room;
        top.querySelector('h1').textContent = name; top.querySelector('p').textContent = `${note}.`;
        if (closed) { top.querySelector('.btn')?.remove(); top.insertAdjacentHTML('afterend', '<p class="b-lede">This room is closed. You can still read everything in it.</p>'); if (!r.threads.length) out.innerHTML = '<p class="placeholder">No topics.</p>'; }
        else if (min) top.insertAdjacentHTML('afterend', `<p class="b-lede">You need ${min.toLocaleString()} posts to start a topic here. Anyone can reply.</p>`);
      }
      if (r.ok && r.threads.length) read.mark(`r${el.dataset.room}`, Math.max(read.all()[`r${el.dataset.room}`] ?? 0, ...r.threads.map((t) => t.last_post)));
    },
    async new(el) {
      const me = await M.ready, form = el.querySelector('form');
      if (!me) { el.querySelector('[data-gate]').innerHTML = `<p class="f-join"><a class="btn" href="${signIn()}">Sign in to start a topic</a></p>`; return; }
      form.hidden = false; el.querySelector('[data-gate]').hidden = true;
      form.querySelector('[data-editor]').innerHTML = editor('Your post', 10);
      const { sent } = wire(form, '/new');
      await window.WRRooms.choose(form.elements.room, params.get('room'));
      onSend(form, async () => {
        const f = form.elements, r = await api('/threads', 'POST', { room: f.room.value, title: f.title.value, body: f.body.value, spoiler: f.spoiler.checked });
        if (r.ok) sent();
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
        if (r.mod) { const now = await api('/rooms'); if (now.ok) rooms = now.rooms; }
        read.mark(`t${id}`, Math.max(read.all()[`t${id}`] ?? 0, Math.min(t.posts, r.page * 25)));
        el.innerHTML = `<nav class="f-crumbs" aria-label="Forum"><a href="/forum/">Forum index</a> <span aria-hidden="true">»</span> <a href="/forum/r/${t.room}/">${esc(roomOf(t))}</a></nav>
          <div class="f-top"><h1>${esc(t.title)}</h1><p>${t.pinned ? tag('Pinned') : ''}${t.locked ? tag('Locked') : ''}${t.hidden ? tag('Removed') : ''}${t.spoiler ? tag('Spoilers') : ''}
            ${t.match ? (t.match.startsWith('dream-') ? '<a class="btn ghost" href="/dream/">See the bracket</a>' : `<a class="btn ghost" href="/matches/${esc(t.match)}/">Read the review</a>`) : ''}
            ${r.signedIn ? `<button type="button" class="btn ghost" data-follow aria-pressed="${r.following}">${r.following ? 'Following' : 'Follow'}</button>` : ''}</p></div>
          ${r.mod ? `<div class="f-mod" role="group" aria-label="Moderator tools"><b>Moderator</b>${[['pinned', 'Pin', 'Unpin'], ['locked', 'Lock', 'Unlock'], ['spoiler', 'Mark spoilers', 'Clear spoilers'], ['hidden', 'Remove topic', 'Restore topic']].map(([k, on, off]) => `<button type="button" class="linkish" data-set="${k}">${t[k] ? off : on}</button>`).join('')}
            ${t.match ? '' : `<label>Move to <select data-move>${rooms.some((x) => x.id === t.room) ? '' : `<option value="" selected>${esc(roomOf(t))} (closed)</option>`}${rooms.filter((x) => x.id !== 'matches').map((x) => `<option value="${esc(x.id)}"${x.id === t.room ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`}<span class="desk-msg" role="status"></span></div>` : ''}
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
