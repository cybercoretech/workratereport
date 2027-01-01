export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  /** Workers AI, for The Ref's safety check. */
  AI?: Ai;
  /** Pictures members add to their posts. */
  PICTURES: R2Bucket;
  CONTENT_REPO: string;
  CONTENT_BRANCH: string;
  /** pbkdf2-sha256$<iterations>$<salt b64>$<hash b64>, from scripts/set-desk-password.mjs */
  ADMIN_PASSWORD_HASH?: string;
  /** Random secret that signs desk session cookies. Rotating it logs every session out. */
  SESSION_SECRET?: string;
  /** Fine-grained GitHub token: this repo only, Contents read/write. */
  DESK_GITHUB_TOKEN?: string;
  /** Google OAuth client (Web application) for member sign-in. */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** The owner's Google subject id: that member becomes admin. */
  ADMIN_GOOGLE_SUB?: string;
  /** Stripe, for memberships: a restricted key, and the secret that signs its messages. Off until both are set. */
  STRIPE_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  /** "yes" lets everybody join with a live key. Until then only the owner can. */
  STRIPE_OPEN?: string;
  /** Only in the tests: other dates for opening week. */
  WEEK?: { opens: string; closes: string };
  /** Only in the tests: another start for the Outlaw Territory season, with the house stables only if it says so. */
  SEASON?: { starts: string | null; houses?: boolean };
  /** The last day of the opening sale, like 2027-03-31 (Pacific time). Empty means no sale. */
  STRIPE_SALE?: string;
  /** Test-only stand-in for src/data/early.json. */
  EARLY?: Record<string, string>;
  /** Test-only overrides for Google's endpoints (local mock). Never set in production. */
  GOOGLE_AUTH_URL?: string;
  GOOGLE_TOKEN_URL?: string;
  GOOGLE_USERINFO_URL?: string;
}

export const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

export const fail = (status: number, error: string, extra: Record<string, unknown> = {}) => json({ ok: false, error, ...extra }, status);
