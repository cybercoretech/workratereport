-- Post ratings, and the history of every forum belt.
-- Only adds tables and indexes, so the version of the site before it keeps working.
CREATE TABLE IF NOT EXISTS forum_ratings (
  post INTEGER NOT NULL REFERENCES forum_posts(id) ON DELETE CASCADE,
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  at INTEGER NOT NULL,                     -- when it was given or last changed
  PRIMARY KEY (post, member)
);

-- One row per reign. `lost` is NULL while the champion holds the belt.
CREATE TABLE IF NOT EXISTS belt_reigns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  belt TEXT NOT NULL,                      -- a slug from functions/_lib/board.json
  member TEXT REFERENCES members(id) ON DELETE SET NULL,
  won INTEGER NOT NULL,
  lost INTEGER,
  defenses INTEGER NOT NULL DEFAULT 0,     -- months won again while champion
  score REAL,                              -- average stars in the month that won it
  votes INTEGER                            -- ratings (or thanks) in that month
);
CREATE UNIQUE INDEX IF NOT EXISTS belt_reigns_now ON belt_reigns(belt) WHERE lost IS NULL;
CREATE INDEX IF NOT EXISTS belt_reigns_member ON belt_reigns(member);

-- The months already settled, so each is only judged once. `month` is when it began (UTC).
CREATE TABLE IF NOT EXISTS belt_months (
  month INTEGER PRIMARY KEY,
  settled INTEGER NOT NULL
);
