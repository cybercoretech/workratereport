// The wrestlers a dream match bracket can draw from. The page and functions/_lib/dream.ts both read it.
import { dreamers } from '../../lib/dream';
export const GET = async () => new Response(JSON.stringify(await dreamers()), { headers: { 'content-type': 'application/json; charset=utf-8' } });
