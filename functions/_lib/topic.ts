// A forum topic as search engines read it. The page itself is drawn by forum.js;
// this puts the same words in the page before any script runs.
export const SITE = 'https://workratereport.com';
export interface Topic { id: number; title: string; spoiler: number }
export interface TopicPost { id: number; body: string; created: number; handle: string | null; name: string | null }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const clip = (s: string, most = 160) => (s.length <= most ? s : `${s.slice(0, most).replace(/\s+\S*$/, '').replace(/(?:\s+vs\.|[\s,;:.–-])+$/, '')}…`);

/** Post text without its formatting. Quotes and pictures are left out, and spoilers stay hidden. */
export const plain = (body: string) => body
  .replace(/\|\|[\s\S]+?\|\|/g, '(spoiler)')
  .replace(/^>.*$/gm, '').replace(/^```.*$/gm, '')
  .replace(/!\[[^[\]\n]*\]\(pic:[\w-]+\)/g, '')
  .replace(/\[([^[\]\n]+)\]\(https?:\/\/(?:\([^\s()]*\)|[^\s()])+\)/g, '$1')
  .replace(/^\s{0,3}(?:#{1,3}|[-*+]|\d{1,3}[.)])\s+/gm, '')
  .replace(/(^|[^*\w])(\*{1,3})(?=[^\s*])([^*\n]*[^\s*])\2(?![*\w])/g, '$1$3')
  .replace(/~~([^~\n]+)~~/g, '$1').replace(/`([^`\n]+)`/g, '$1')
  .replace(/\s+/g, ' ').trim();

const HUSH = 'This topic is marked as having spoilers. Open it to read the posts.';
const by = (p: TopicPost) => ({ '@type': 'Person', name: p.name ?? 'Former member', ...(p.handle && { url: `${SITE}/u/${p.handle}/` }) });
const when = (t: number) => new Date(t * 1000).toISOString();

export function topicHead(t: Topic, posts: TopicPost[]) {
  const [first, ...rest] = posts, url = `${SITE}/forum/t/${t.id}/`, words = first ? plain(first.body) : '';
  const text = t.spoiler ? `${clip(t.title, 80)}: ${HUSH}` : words.length < 40 ? clip(`${t.title}. ${words} A topic in The Workrate Report forum.`) : clip(words);
  const data = JSON.stringify({
    '@context': 'https://schema.org', '@type': 'DiscussionForumPosting', headline: t.title, url, mainEntityOfPage: url,
    ...(first && { datePublished: when(first.created), author: by(first), text: t.spoiler ? HUSH : words || t.title }),
    ...(!t.spoiler && rest.length && { comment: rest.map((p) => ({ '@type': 'Comment', url: `${url}#p${p.id}`, datePublished: when(p.created), author: by(p), text: plain(p.body) || '(picture)' })) }),
  }).replace(/</g, '\\u003c');
  return { text, data };
}
export const topicBody = (t: Topic, posts: TopicPost[]) => `<h1>${esc(t.title)}</h1>${t.spoiler ? `<p>${HUSH}</p>` : posts.map((p) => `<article><h2>${esc(p.name ?? 'Former member')}</h2><p>${esc(plain(p.body))}</p></article>`).join('')}`;
