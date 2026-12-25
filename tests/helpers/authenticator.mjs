// A software passkey and authenticator app, for testing the staff sign-in.
import { createHash, createHmac, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { SITE } from './forum-api.mjs';

const sha = (x) => createHash('sha256').update(x).digest(), u16 = (n) => Buffer.from([n >> 8, n & 255]);
const cbor = (v) => {
  const head = (type, n) => (n < 24 ? Buffer.from([type << 5 | n]) : n < 256 ? Buffer.from([type << 5 | 24, n]) : Buffer.concat([Buffer.from([type << 5 | 25]), u16(n)]));
  if (typeof v === 'number') return v < 0 ? head(1, -1 - v) : head(0, v);
  if (typeof v === 'string') return Buffer.concat([head(3, v.length), Buffer.from(v)]);
  if (Buffer.isBuffer(v)) return Buffer.concat([head(2, v.length), v]);
  return Buffer.concat([head(5, v.length), ...v.flat().map(cbor)]); // [[key, value], …]
};
export function passkey({ origin = SITE, rp = new URL(SITE).hostname, verified = true } = {}) {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' }), jwk = publicKey.export({ format: 'jwk' }), id = randomBytes(16);
  let counter = 0;
  const client = (type, challenge) => Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
  const data = (flags, extra = Buffer.alloc(0)) => Buffer.concat([sha(rp), Buffer.from([flags | 1 | (verified ? 4 : 0), 0, 0, 0, ++counter]), extra]);
  const out = (response) => ({ id: id.toString('base64url'), rawId: id.toString('base64url'), type: 'public-key', clientExtensionResults: {}, response });
  return {
    id: id.toString('base64url'),
    create({ challenge }) {
      const key = cbor([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(jwk.x, 'base64url')], [-3, Buffer.from(jwk.y, 'base64url')]]);
      const auth = data(0x40, Buffer.concat([Buffer.alloc(16), u16(id.length), id, key]));
      return out({ clientDataJSON: client('webauthn.create', challenge).toString('base64url'), attestationObject: cbor([['fmt', 'none'], ['attStmt', []], ['authData', auth]]).toString('base64url'), transports: ['internal'] });
    },
    get({ challenge }) {
      const auth = data(0), c = client('webauthn.get', challenge);
      return out({ clientDataJSON: c.toString('base64url'), authenticatorData: auth.toString('base64url'), signature: sign('sha256', Buffer.concat([auth, sha(c)]), privateKey).toString('base64url') });
    },
  };
}
/** The six digits an authenticator app shows for a base32 secret, `shift` half-minutes from now. */
export function digits(secret, shift = 0) {
  const bits = [...secret].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2))), step = Buffer.alloc(8);
  step.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + shift));
  const h = createHmac('sha1', key).update(step).digest(), at = h[19] & 15;
  return String((h.readUInt32BE(at) & 0x7fffffff) % 1e6).padStart(6, '0');
}
