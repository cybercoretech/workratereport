-- The OTW Heavyweight Title Tournament: who's in it, and each match. A result is saved the moment it's decided and never changes.
CREATE TABLE IF NOT EXISTS otw_entrants (
  season INTEGER NOT NULL,
  seed INTEGER NOT NULL,                   -- 1 to 16
  who TEXT NOT NULL DEFAULT '',            -- a slug from otw-roster.json, or empty for a member's wrestler
  member TEXT REFERENCES members(id) ON DELETE SET NULL,
  name TEXT NOT NULL,                      -- the rest is a copy from the day of the draw, so later changes don't count
  skills TEXT NOT NULL,
  finisher TEXT NOT NULL,
  style TEXT NOT NULL DEFAULT '',
  side TEXT NOT NULL DEFAULT '',
  look TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (season, seed)
);
CREATE TABLE IF NOT EXISTS otw_matches (
  season INTEGER NOT NULL,
  round INTEGER NOT NULL,                  -- 1 to 4
  spot INTEGER NOT NULL,                   -- from the top of the bracket, starting at 0
  winner INTEGER NOT NULL,                 -- seeds
  loser INTEGER NOT NULL,
  minutes INTEGER NOT NULL,
  chance INTEGER NOT NULL,                 -- the winner's chance going in, in percent
  story TEXT NOT NULL DEFAULT '',
  decided INTEGER NOT NULL,
  posted INTEGER,                          -- empty until the owner posts it; nobody else sees it before that
  PRIMARY KEY (season, round, spot)
);
-- When somebody leaves the site, their wrestler's name and look go with them. The result stays.
CREATE TRIGGER IF NOT EXISTS otw_entrant_left AFTER UPDATE OF member ON otw_entrants WHEN OLD.member IS NOT NULL AND NEW.member IS NULL BEGIN
  UPDATE otw_matches SET story = replace(story, OLD.name, 'a wrestler who left') WHERE season = OLD.season;
  UPDATE otw_entrants SET name = '', look = '', finisher = '' WHERE season = OLD.season AND seed = OLD.seed;
END;
