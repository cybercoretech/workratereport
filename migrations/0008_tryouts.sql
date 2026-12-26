-- The Tryout: the quiz, applications and the team.
-- Only adds tables, so the version of the site before it keeps working.
-- This project is public, so the questions are added to the live database by hand and never written here.
CREATE TABLE IF NOT EXISTS tryout_questions (
  id INTEGER PRIMARY KEY,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  wrong TEXT NOT NULL,                     -- JSON: the three wrong choices
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS tryouts (
  member TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  state TEXT NOT NULL,                     -- quiz | failed | passed | applied | offered | signed | declined
  quiz TEXT NOT NULL DEFAULT '',           -- JSON, only during the quiz: the ten questions with their choices shuffled
  at INTEGER NOT NULL DEFAULT 0,           -- questions answered so far
  score INTEGER NOT NULL DEFAULT 0,
  tries INTEGER NOT NULL DEFAULT 1,
  again INTEGER NOT NULL DEFAULT 0,        -- after a miss: when they may start over
  roles TEXT NOT NULL DEFAULT '[]',        -- JSON: ids from functions/_lib/roles.json
  about TEXT NOT NULL DEFAULT '',
  link TEXT NOT NULL DEFAULT '',
  hours TEXT NOT NULL DEFAULT '',
  updated INTEGER NOT NULL                 -- when the state last changed
);
CREATE INDEX IF NOT EXISTS tryouts_state ON tryouts(state);
