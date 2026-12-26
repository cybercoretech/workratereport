-- The dream match bracket: eight modern wrestlers and eight classic ones, one round a week, voted on by members.
-- Only adds tables, so the version of the site before it keeps working.
CREATE TABLE IF NOT EXISTS dream_brackets (
  id INTEGER PRIMARY KEY,
  state TEXT NOT NULL DEFAULT 'draft',     -- draft (waiting for the owner) | open | done
  round INTEGER NOT NULL DEFAULT 0,        -- 0 round one, 1 quarterfinals, 2 semifinals, 3 the final
  closes INTEGER NOT NULL DEFAULT 0,       -- when this round's voting ends
  modern TEXT NOT NULL,                    -- JSON: eight wrestler ids
  classic TEXT NOT NULL,
  finished INTEGER
);
CREATE TABLE IF NOT EXISTS dream_matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bracket INTEGER NOT NULL REFERENCES dream_brackets(id) ON DELETE CASCADE,
  round INTEGER NOT NULL,
  slot INTEGER NOT NULL,                   -- the first half of a round is Modern, the second half Classic
  a TEXT NOT NULL,
  b TEXT NOT NULL,
  winner TEXT,
  votes_a INTEGER,                         -- counted when the round closes
  votes_b INTEGER,
  called INTEGER NOT NULL DEFAULT 0,       -- 1 when it was a tie and the owner decided
  why TEXT NOT NULL DEFAULT '',
  UNIQUE (bracket, round, slot)            -- a round is drawn once, however many people arrive together
);
CREATE TABLE IF NOT EXISTS dream_votes (
  match INTEGER NOT NULL REFERENCES dream_matches(id) ON DELETE CASCADE,
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  pick TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (match, member)
);
-- The first 16, picked by the owner.
INSERT OR IGNORE INTO dream_brackets (id, modern, classic) VALUES (1,
  '["kyle-fletcher","kenny-omega","bryan-danielson","konosuke-takeshita","mjf","penta","ricochet","kazuchika-okada"]',
  '["ric-flair","dusty-rhodes","steve-austin","the-rock","shawn-michaels","triple-h","undertaker","mick-foley"]');
