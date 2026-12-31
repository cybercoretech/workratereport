-- Last Chance Savings & Loan: Outlaw Territory's made-up money. Every deposit is a row, and a balance is the rows added up.
CREATE TABLE IF NOT EXISTS otw_bank (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                      -- 'open' or an id from src/data/otw-bank.json
  ref TEXT NOT NULL DEFAULT '',            -- what it was for: a match, a post or a show. Nothing pays twice.
  amount INTEGER NOT NULL,
  week INTEGER NOT NULL,                   -- the week it was paid in, for the weekly limits
  at INTEGER NOT NULL,
  UNIQUE (member, kind, ref)
);
