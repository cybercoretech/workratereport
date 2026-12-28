// The theme list for the chooser: src/themes.json as a script, so it is ready before the page is painted.
import { themeScript } from '../../lib/look';
export const GET = () => new Response(themeScript, { headers: { 'content-type': 'text/javascript; charset=utf-8' } });
