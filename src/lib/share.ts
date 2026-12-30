// The picture shown when a page's link is shared: its section's own, or the WRW card.
import SECTIONS from '../data/sections.json';
import tributes from '../data/tributes.json';
import ROSTER from '../data/otw-roster.json';

type Section = keyof typeof SECTIONS;
/** Sections whose address isn't the picture's name. Tributes are left out on purpose: they stay quiet. */
const ALSO: Record<string, Section> = { titles: 'champions', promotions: 'current', ratings: 'lists', 'me-vs-meltzer': 'lists', 'on-this-day': 'matches', team: 'join', u: 'forum' };
const LOST = new Set(tributes.people.map((p) => p.slug));

export function sharePicture(path: string) {
  const [first = '', second = '', third = ''] = path.split('/').filter(Boolean);
  if (first === 'wrestlers' && LOST.has(second)) return null;
  const wanted = first === 'outlaw' && second === 'roster' && ROSTER.flatMap((g) => g.people).find((p) => p.slug === third);
  if (wanted) return { src: `/outlaw/roster/${wanted.slug}-share.jpg`, alt: `Wanted poster: ${wanted.name}, Outlaw Territory Wrestling` };
  if (first === 'outlaw' && (['blackballed', 'wanted', 'wall'].includes(second))) return { src: '/outlaw/blackballed/share.jpg', alt: 'A wanted poster and a letter from The Office, for an Outlaw Territory wrestler' };
  const name = ALSO[first] ?? (first in SECTIONS && first !== 'champions' ? (first as Section) : null);
  return name && { src: `/sections/share/${name}.jpg`, alt: `${SECTIONS[name].replace('|', ' ')}: The Workrate Report` };
}
