// Privacy & security, and Built with. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = (f) => readFileSync(f, 'utf8'), page = (p) => src(`dist/${p}/index.html`), main = (p) => page(p).split('<main')[1].split('</main>')[0];
const words = (p) => main(p).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/ ([.,])/g, '$1');

test('the short version comes first, and every promise is true of the site', () => {
  const t = words('privacy');
  for (const w of ['HTTPS, always on', 'SSL secured', 'no ads', 'No tracking cookies', 'Never sold', 'No passwords', 'No card numbers', 'Leave any time']) assert.ok(t.includes(w), w);
  assert.ok(t.indexOf('no ads') < t.indexOf('Counting visits'));
  assert.doesNotMatch(t, /no telemetry|unhackable|100% (safe|secure)|military|bank.level|guarantee/i, 'we do count visits, and nobody can promise that');
  assert.match(src('functions/api/auth/google.ts'), /scope: 'openid email'/, 'the page says an ID and an email address, nothing else');
  assert.match(t, /account ID and (your )?email address, nothing else/);
});
test('none of the details got lost', () => {
  const names = [...main('privacy').matchAll(/<summary[^>]*><b[^>]*>([^<]+)</g)].map((m) => m[1]);
  assert.deepEqual(names.sort(), ['Automatic checks', 'Browsing', 'Buy Me a Coffee', 'Contact form', 'Contracts', 'Counting visits', 'Dream match votes', 'Emails to support', 'Emails to the staff', 'Forum posts and avatars', 'Leaving', 'Memberships', 'Pick’em picks', 'Post ratings and belts', 'Profile visibility', 'Sign-in cookie', 'Signing in', 'Staff logins', 'Staff records', 'The Manager', 'The Opening Five', 'Tryouts', 'YouTube', 'Your game plan', 'Your outlaw', 'Your page', 'Your passbook']);
  const t = words('privacy');
  for (const w of ['up to 90 days', 'after about two days', 'at least five people', '180 days', 'within five minutes', '13 or older', 'Last updated', 'a person can always overrule it', 'never what you paid']) assert.ok(t.includes(w), w);
});
test('Stripe’s certification is quoted with its source, and only what we use is named', () => {
  assert.match(main('privacy'), /href="https:\/\/docs\.stripe\.com\/security"/); assert.match(words('privacy'), /PCI Service Provider Level 1/);
  for (const p of ['privacy', 'built-with']) { assert.doesNotMatch(words(p), /paypal|openai/i, p); assert.doesNotMatch(main(p), /<img[^>]+(stripe|cloudflare|github|google)/i, `${p}: no company logos`); }
});
test('Built with tells the owner’s story in the owner’s words, and says what the AI did', () => {
  const t = words('built-with');
  for (const w of ['Every job has variables. AI helps me find them.', 'I started at 9, helping my dad change the oil on our car.', 'It doesn’t make my decisions, it helps me make them.', 'Darkstar created The Workrate Report. Claude, an AI assistant made by Anthropic, helped build it.', 'The Ref uses AI to check posts, and a person can always overrule it.']) assert.ok(t.includes(w), w);
  assert.match(t, /Claude helped write a lot of the code and the words/);
});
test('every tool says what it does and why, and links to its own site', () => {
  const tools = [...main('built-with').matchAll(/<li class="tr-tool">([\s\S]*?)<\/li>/g)].map((m) => m[1]);
  assert.ok(tools.length >= 12, String(tools.length));
  for (const h of tools) { assert.match(h, /<h4><a href="https:\/\/[^"]+" target="_blank" rel="noopener">/); assert.equal((h.match(/<p/g) ?? []).length, 2, h); }
  for (const w of ['Cloudflare', 'GitHub', 'Google', 'Stripe', 'Buy Me a Coffee', 'Astro', 'Blender', 'Claude', '2.9% plus 30¢']) assert.ok(words('built-with').includes(w), w);
});
test('both pages can be found, and Cybercore is mentioned once, quietly', () => {
  const foot = page('about').split('<footer')[1]; for (const p of ['privacy', 'built-with', 'security']) { assert.ok(foot.includes(`href="/${p}/"`), p); assert.ok(main('about').includes(`href="/${p}/"`), p); }
  assert.equal((words('built-with').match(/cybercore/gi) ?? []).length, 1); assert.doesNotMatch(words('privacy'), /cybercore/i);
  assert.ok((foot.match(/<li/g) ?? []).length < 60);
  assert.doesNotMatch(words('support'), /who build this site/); for (const p of ['support', 'built-with']) assert.match(words(p), /Darkstar['’]s (own )?side project/, p);
});

test('every badge is a real picture, and none copies a seal we never earned', () => {
  const pics = [...main('privacy').matchAll(/src="(\/badges\/[^"]+)"/g)].map((m) => m[1]); assert.equal(pics.length, 7);
  for (const p of pics) assert.ok(readFileSync(`public${p}`).length > 5000, p);
  for (const f of [words('privacy'), src('brand/tools/avatars/make_badges.py').split('BADGES')[1]]) assert.doesNotMatch(f, /norton|digicert|mcafee|trustwave|we are (pci|certified)/i);
  assert.match(words('built-with'), /No Apache/); assert.match(words('built-with'), /Ubuntu Linux/);
});
test('the proof: browsers are told to always use HTTPS, and a robot tests the live site every week', async () => {
  assert.match(src('public/_headers').split('\n\n')[0], /Strict-Transport-Security: max-age=31536000/);
  assert.match(src('.github/workflows/check-connection.yml'), /cron: '\d+ \d+ \* \* 1'[\s\S]*check-connection\.mjs/);
  const { judge } = await import('../scripts/check-connection.mjs'), now = Date.UTC(2026, 11, 28);
  const good = { redirects: [{ status: 301, to: 'https://workratereport.com/' }], best: { on: 'TLSv1.3', valid: true, names: 'DNS:workratereport.com', until: now + 30 * 864e5 }, old: [{ error: 'REFUSED' }], hsts: 'max-age=31536000' };
  const fails = (x) => judge({ ...good, ...x }, now).filter(([, ok]) => !ok).length;
  assert.equal(fails({}), 0); assert.equal(fails({ redirects: [{ status: 200, to: null }] }), 1); assert.equal(fails({ best: { ...good.best, until: now + 864e5 } }), 1); assert.equal(fails({ old: [{ on: 'TLSv1.1' }] }), 1); assert.equal(fails({ hsts: null }), 1); assert.equal(fails({ best: { error: 'ECONNREFUSED' } }), 3);
});
test('the live line shows only what Cloudflare says, and never the network address', async () => {
  const run = async (body, ok = true) => { const at = {}, box = { hidden: true, querySelector: (q) => (at[q] ??= {}) };
    await new Function('document', 'fetch', 'location', `return ${src('public/js/proof.js').replace(/^\/\*[\s\S]*?\*\/\s*/, '').replace(/;\s*$/, '')}`)({ querySelector: () => box }, async () => ({ ok, text: async () => body }), { protocol: 'https:' }); return [box.hidden, Object.values(at).map((x) => x.textContent)]; };
  assert.deepEqual(await run('ip=203.0.113.9\nhttp=http/3\ntls=TLSv1.3\n'), [false, ['HTTPS, locked', 'TLS 1.3', 'HTTP/3']]);
  assert.deepEqual(await run('<!doctype html>'), [true, []]); assert.deepEqual(await run('', false), [true, []]);
});
test('the bottom of every page: one clean bar, with the credits in a pop-up', () => {
  const foot = page('about').split('<footer class="site-footer"')[1];
  assert.match(foot, /class="footer-safe" href="\/privacy\/#proof"/); assert.match(foot, /<button[^>]*popovertarget="finePrint"/); assert.match(foot, /id="finePrint" popover/);
  const bar = foot.split('footer-bar')[1].split('id="finePrint"')[0]; assert.match(bar, /not connected with any promotion or wrestler/);
  const pop = foot.split('id="finePrint"')[1]; for (const w of ['Independent', 'Names and logos', 'Photos', 'Video', 'Facts', 'Star ratings', 'Own something here']) assert.ok(pop.includes(w), w);
});
