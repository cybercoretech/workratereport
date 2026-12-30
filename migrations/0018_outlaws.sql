-- Get Blackballed: each member's own Outlaw Territory wrestler.
-- Only adds a table, so the version of the site before it keeps working.
CREATE TABLE IF NOT EXISTS outlaws (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member TEXT NOT NULL UNIQUE REFERENCES members(id) ON DELETE CASCADE,  -- one each, and it goes with the account
  name TEXT NOT NULL,
  home TEXT NOT NULL,
  say TEXT NOT NULL,                       -- he | she | they
  style TEXT NOT NULL,                     -- ids from functions/_lib/outlaw-writer.ts
  side TEXT NOT NULL,
  face TEXT NOT NULL,
  why TEXT NOT NULL,                       -- what they did to get blackballed
  bio TEXT NOT NULL DEFAULT '',
  promo TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'waiting', 'up', 'down')),
  note TEXT NOT NULL DEFAULT '',           -- why it waits, or what the staff said when it came down
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  hung INTEGER                             -- when it first went up
);
CREATE INDEX IF NOT EXISTS outlaws_state ON outlaws(state, hung);
