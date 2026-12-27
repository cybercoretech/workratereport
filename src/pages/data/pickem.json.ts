// The pick'em cards, for the page and functions/_lib/pickem.ts. Pictures are named by wrestler in src/data/pickem.json.
import shows from '../../data/pickem.json';
const cards = shows.map((s) => ({ ...s, matches: s.matches.map((m) => ({ ...m, sides: m.sides.map((x) => ({ ...x, pics: x.pics.map((p) => `/wrestlers/${p}.jpg`) })) })) }));
export const GET = async () => new Response(JSON.stringify(cards), { headers: { 'content-type': 'application/json; charset=utf-8' } });
