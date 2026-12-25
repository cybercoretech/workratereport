-- Staff: the second sign-in step, warnings, mutes, timed bans and the action log.
-- Only adds tables, columns and indexes, so the version of the site before it keeps working.
ALTER TABLE member_sessions ADD COLUMN staff_until INTEGER NOT NULL DEFAULT 0; -- staff tools work in this session until then
ALTER TABLE members ADD COLUMN muted_until INTEGER NOT NULL DEFAULT 0;
ALTER TABLE members ADD COLUMN banned_until INTEGER NOT NULL DEFAULT 0;        -- with banned = 1: when it ends, 0 = for good
ALTER TABLE members ADD COLUMN ban_reason TEXT NOT NULL DEFAULT '';
ALTER TABLE forum_posts ADD COLUMN moderated INTEGER NOT NULL DEFAULT 0;       -- 1 once the staff changed the words

-- A staff member's passkeys and authenticator apps.
CREATE TABLE IF NOT EXISTS staff_factors (
  id TEXT PRIMARY KEY,                     -- the passkey's credential id, or a random id
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                      -- passkey | app
  name TEXT NOT NULL,
  secret TEXT NOT NULL,                    -- passkey: public key; app: its secret, encrypted with SESSION_SECRET
  counter INTEGER NOT NULL DEFAULT 0,      -- passkey: signature counter; app: last time step used
  transports TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  last_used INTEGER
);
CREATE INDEX IF NOT EXISTS staff_factors_member ON staff_factors(member);

-- One-use backup codes, stored hashed.
CREATE TABLE IF NOT EXISTS staff_codes (
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  hash TEXT NOT NULL,
  used INTEGER,
  PRIMARY KEY (member, hash)
);

-- One-use challenges, tied to the session that asked.
CREATE TABLE IF NOT EXISTS staff_challenges (
  session TEXT NOT NULL,
  kind TEXT NOT NULL,                      -- add | ask | app
  value TEXT NOT NULL,
  expires INTEGER NOT NULL,
  PRIMARY KEY (session, kind)
);

-- Everything the staff do. Names are looked up, so a changed handle stays right.
CREATE TABLE IF NOT EXISTS staff_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor TEXT REFERENCES members(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  about TEXT REFERENCES members(id) ON DELETE SET NULL,
  post INTEGER,
  thread INTEGER,
  detail TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS staff_log_about ON staff_log(about, id);
CREATE INDEX IF NOT EXISTS staff_log_post ON staff_log(post);

-- Messages from the staff to a member: warnings, mutes and new roles.
CREATE TABLE IF NOT EXISTS member_notices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                      -- warn | mute | role
  text TEXT NOT NULL,
  created INTEGER NOT NULL,
  seen INTEGER
);
CREATE INDEX IF NOT EXISTS member_notices_member ON member_notices(member, seen);
