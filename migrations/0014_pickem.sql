-- The pick'em: who members think wins each match on a real show. The cards themselves live in src/data/pickem.json.
-- Only adds tables, so the version of the site before it keeps working.
CREATE TABLE IF NOT EXISTS pickem_entries (
  show TEXT NOT NULL,                      -- the show's id in pickem.json
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  picks TEXT NOT NULL,                     -- JSON: { <match id>: <side id> }
  lock TEXT NOT NULL DEFAULT '',           -- the match worth double
  minutes INTEGER,                         -- the tiebreaker: how long the main event goes
  got INTEGER,                             -- right picks and points, worked out when results go in
  points INTEGER,
  at INTEGER NOT NULL,
  PRIMARY KEY (show, member)
);
CREATE INDEX IF NOT EXISTS pickem_entries_member ON pickem_entries (member);
CREATE TABLE IF NOT EXISTS pickem_results (
  show TEXT PRIMARY KEY,
  season TEXT NOT NULL,                    -- 2027-1 is January to March 2027
  winners TEXT NOT NULL,                   -- JSON: { <match id>: <side id>, or "none" when nobody won }
  decided INTEGER NOT NULL DEFAULT 0,      -- how many matches had a winner
  minutes INTEGER,
  done INTEGER NOT NULL DEFAULT 0,         -- 1 once the whole card is in
  at INTEGER NOT NULL
);
