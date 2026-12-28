// Where security researchers look first (RFC 9116). The date moves forward with every build.
import type { APIRoute } from 'astro';
export const GET: APIRoute = ({ site }) => new Response([
  `Contact: ${new URL('/contact/#security', site)}`,
  'Contact: mailto:security@workratereport.com',
  `Expires: ${new Date(Date.now() + 300 * 864e5).toISOString().slice(0, 10)}T00:00:00Z`,
  'Preferred-Languages: en',
  `Canonical: ${new URL('/.well-known/security.txt', site)}`,
  `Policy: ${new URL('/security/', site)}`,
  '',
].join('\n'), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
