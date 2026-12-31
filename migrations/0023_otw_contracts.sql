-- Outlaw Territory contracts: the sealed offers, who signed with whom, and which rounds have been opened.
CREATE TABLE IF NOT EXISTS otw_bids (
  season INTEGER NOT NULL,
  round INTEGER NOT NULL,                  -- 1 to 6: the week of the season the deal would start in
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  who TEXT NOT NULL,                       -- a slug from src/data/otw-roster.json
  bonus INTEGER NOT NULL,
  weekly INTEGER NOT NULL,
  weeks INTEGER NOT NULL,
  at INTEGER NOT NULL,
  won INTEGER,                             -- empty until the offers are opened
  why TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (season, round, member, who)
);
CREATE TABLE IF NOT EXISTS otw_contracts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  season INTEGER NOT NULL,
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  who TEXT NOT NULL,
  weekly INTEGER NOT NULL,
  first INTEGER NOT NULL,                  -- first and last week of the deal
  last INTEGER NOT NULL,
  walked INTEGER,                          -- the week they left early, unpaid
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS otw_contracts_season ON otw_contracts (season, last);
CREATE INDEX IF NOT EXISTS otw_contracts_member ON otw_contracts (member);
CREATE TABLE IF NOT EXISTS otw_rounds (
  season INTEGER NOT NULL,
  round INTEGER NOT NULL,
  settled INTEGER NOT NULL,
  PRIMARY KEY (season, round)
);
