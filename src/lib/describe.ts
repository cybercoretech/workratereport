import { clip } from '../../functions/_lib/topic';
/** Shortens a description to what search results show: whole sentences when they fit. */
export function short(s: string, most = 160) {
  const t = s.replace(/\s+/g, ' ').trim();
  if (t.length <= most) return t;
  const whole = t.slice(0, most + 1).match(/^.*(?<!\b(?:vs|Jr|Sr|St|Dr|Mr))[.!?](?=\s)/)?.[0] ?? '';
  return whole.length >= 70 ? whole : clip(t, most);
}
/** The first paragraph of a page's text, without markdown. */
export const opening = (body = '') => (body.replace(/<!--[\s\S]*?-->/g, '').trim().split(/\n\s*\n/)[0] ?? '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_#`]/g, '').replace(/\s+/g, ' ').trim();
