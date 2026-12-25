// The staff sign-in's second step. GET says where you stand; POST { action }:
//   app-start, app-add         set up an authenticator app
//   passkey-new, passkey-add   set up a passkey
//   passkey-ask, passkey-check unlock with a passkey
//   code                       unlock with an app code or a backup code
//   codes, remove, lock        new backup codes, drop a method, lock the tools
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from '@simplewebauthn/server';
import { renderSVG } from 'uqr';
import { fail, json, type Env } from '../../_lib/env';
import { currentMember, now, type Member } from '../../_lib/members';
import { line, writer } from '../../_lib/forum';
import { FRESH, b64, base32, factorsOf, hasRole, isMod, keep, logged, maySetUp, mayTry, newCodes, randomToken, seal, spendCode, staffOnly, stepOf, take, unb64, unlock } from '../../_lib/staff';

const SITE = 'The Workrate Report';
const slow = () => fail(429, 'Too many tries. Wait 15 minutes, then try again.');
const label = (v: unknown, other: string) => line(v, 1, 40) ?? other;

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const me = await currentMember(env, request);
  if (!hasRole(me)) return fail(403, 'Staff only');
  const [factors, left] = await Promise.all([factorsOf(env, me), env.DB.prepare('SELECT COUNT(*) AS n FROM staff_codes WHERE member = ?1 AND used IS NULL').bind(me.id).first<{ n: number }>()]);
  return json({
    ok: true, role: me.role, unlocked: isMod(me), until: me.staff_until, fresh: me.signed_in > now() - FRESH, codes: left?.n ?? 0,
    methods: factors.map(({ id, kind, name, created, last_used }) => ({ id, kind, name, created, last_used })),
  });
};

/** Saves a new method, unlocks this session, and hands out backup codes with the first one. */
async function added(env: Env, me: Member, first: boolean, f: { id: string; kind: string; name: string; secret: string; counter: number; transports: string }) {
  await env.DB.batch([
    env.DB.prepare('INSERT INTO staff_factors (id, member, kind, name, secret, counter, transports, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)').bind(f.id, me.id, f.kind, f.name, f.secret, f.counter, f.transports, now()),
    logged(env, me, '2fa-add', { detail: f.name }),
  ]);
  await unlock(env, me, f.name);
  return json({ ok: true, ...(first ? { codes: await newCodes(env, me) } : {}) });
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const { me, body } = w, { action } = body, { hostname: rpID, origin } = new URL(request.url);
  if (!hasRole(me)) return fail(403, 'Staff only');
  const factors = await factorsOf(env, me);

  switch (action) {
    case 'lock':
      await env.DB.prepare('UPDATE member_sessions SET staff_until = 0 WHERE token_hash = ?1').bind(me.session).run();
      return json({ ok: true });

    case 'app-start': {
      const no = maySetUp(me, factors);
      if (no) return no;
      if (!env.SESSION_SECRET) return fail(503, 'Authenticator apps aren’t switched on. Use a passkey.');
      const bytes = crypto.getRandomValues(new Uint8Array(20)), secret = base32(bytes);
      await keep(env, me, 'app', await seal(env, me, bytes));
      const uri = `otpauth://totp/${encodeURIComponent(`${SITE}:${me.handle}`)}?secret=${secret}&issuer=${encodeURIComponent(SITE)}`;
      return json({ ok: true, secret, uri, qr: renderSVG(uri, { border: 3 }) });
    }
    case 'app-add': {
      const no = maySetUp(me, factors);
      if (no) return no;
      if (!(await mayTry(env, me))) return slow();
      const sealed = await take(env, me, 'app');
      if (!sealed) return fail(422, 'That took too long. Start again.', { restart: true });
      const step = await stepOf(env, me, sealed, String(body.code ?? '').replace(/\s/g, ''));
      if (!step) { await keep(env, me, 'app', sealed); return fail(422, 'That code doesn’t match. Try the one showing now.'); }
      return added(env, me, !factors.length, { id: randomToken(12), kind: 'app', name: label(body.name, 'Authenticator app'), secret: sealed, counter: step, transports: '' });
    }

    case 'passkey-new': {
      const no = maySetUp(me, factors);
      if (no) return no;
      const options = await generateRegistrationOptions({
        rpName: SITE, rpID, userName: me.handle, userDisplayName: me.display_name || me.handle, userID: Uint8Array.from(new TextEncoder().encode(me.id)), attestationType: 'none',
        excludeCredentials: factors.filter((f) => f.kind === 'passkey').map((f) => ({ id: f.id })),
        authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
      });
      await keep(env, me, 'add', options.challenge);
      return json({ ok: true, options });
    }
    case 'passkey-add': {
      const no = maySetUp(me, factors);
      if (no) return no;
      const expectedChallenge = await take(env, me, 'add');
      const r = expectedChallenge ? await verifyRegistrationResponse({ response: body.response as never, expectedChallenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true }).catch(() => null) : null;
      if (!r?.verified || !r.registrationInfo) return fail(422, 'That passkey didn’t check out. Try again.');
      const { credential } = r.registrationInfo;
      if (await env.DB.prepare('SELECT 1 FROM staff_factors WHERE id = ?1').bind(credential.id).first()) return fail(422, 'That passkey is already set up');
      return added(env, me, !factors.length, { id: credential.id, kind: 'passkey', name: label(body.name, 'Passkey'), secret: b64(credential.publicKey), counter: credential.counter, transports: (credential.transports ?? []).join(',') });
    }
    case 'passkey-ask': {
      const keys = factors.filter((f) => f.kind === 'passkey');
      if (!keys.length) return fail(422, 'You haven’t set up a passkey');
      const options = await generateAuthenticationOptions({ rpID, userVerification: 'required', allowCredentials: keys.map((f) => ({ id: f.id, transports: f.transports ? (f.transports.split(',') as never) : undefined })) });
      await keep(env, me, 'ask', options.challenge);
      return json({ ok: true, options });
    }
    case 'passkey-check': {
      const expectedChallenge = await take(env, me, 'ask'), response = body.response as { id?: unknown } | undefined;
      const f = factors.find((x) => x.kind === 'passkey' && x.id === response?.id);
      const r = expectedChallenge && f ? await verifyAuthenticationResponse({
        response: response as never, expectedChallenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
        credential: { id: f.id, publicKey: new Uint8Array(unb64(f.secret)), counter: f.counter },
      }).catch(() => null) : null;
      if (!r?.verified || !f) return fail(422, 'That passkey didn’t check out. Try again.');
      await env.DB.prepare('UPDATE staff_factors SET counter = ?2, last_used = ?3 WHERE id = ?1').bind(f.id, r.authenticationInfo.newCounter, now()).run();
      await unlock(env, me, f.name);
      return json({ ok: true });
    }

    case 'code': {
      if (!(await mayTry(env, me))) return slow();
      const code = String(body.code ?? '').slice(0, 40).replace(/\s/g, '');
      if (/^\d{6}$/.test(code)) {
        if (env.SESSION_SECRET) for (const f of factors.filter((x) => x.kind === 'app')) {
          const step = await stepOf(env, me, f.secret, code).catch(() => 0);
          // Each code works once: the step has to be newer than the last one used.
          if (step && await env.DB.prepare('UPDATE staff_factors SET counter = ?2, last_used = ?3 WHERE id = ?1 AND counter < ?2 RETURNING id').bind(f.id, step, now()).first()) {
            await unlock(env, me, f.name);
            return json({ ok: true });
          }
        }
        return fail(422, 'That code doesn’t match, or it was already used. Wait for the next one.');
      }
      if (factors.length && await spendCode(env, me, code)) { await unlock(env, me, 'Backup code'); return json({ ok: true }); }
      return fail(422, 'That code doesn’t match. Backup codes work once each.');
    }

    case 'codes': {
      const no = staffOnly(me);
      if (no) return no;
      const codes = await newCodes(env, me);
      await logged(env, me, '2fa-codes').run();
      return json({ ok: true, codes });
    }
    case 'remove': {
      const no = staffOnly(me);
      if (no) return no;
      const f = factors.find((x) => x.id === body.id);
      if (!f) return fail(404, 'No such method');
      if (factors.length < 2) return fail(422, 'Set up another method before removing this one');
      await env.DB.batch([env.DB.prepare('DELETE FROM staff_factors WHERE id = ?1 AND member = ?2').bind(f.id, me.id), logged(env, me, '2fa-remove', { detail: f.name })]);
      return json({ ok: true });
    }
  }
  return fail(422, 'Unknown action');
};
