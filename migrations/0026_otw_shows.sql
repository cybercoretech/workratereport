-- Outlaw Territory's weekly shows: each member's game plan, the eighteen shows, their matches and who was in them.
CREATE TABLE IF NOT EXISTS otw_plans (
  season INTEGER NOT NULL,
  week INTEGER NOT NULL,
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  approach TEXT NOT NULL,                  -- ids from src/data/otw-shows.json
  attitude TEXT NOT NULL,
  rival TEXT NOT NULL DEFAULT '',          -- a slug from src/data/otw-roster.json
  rival_member TEXT REFERENCES members(id) ON DELETE SET NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (season, week, member)
);
CREATE TABLE IF NOT EXISTS otw_shows (
  season INTEGER NOT NULL,
  week INTEGER NOT NULL,
  show INTEGER NOT NULL,                   -- 0 Monday, 1 Friday, 2 Saturday
  made INTEGER NOT NULL,                   -- when the matches were decided
  ready INTEGER,                           -- when the stories were written
  posted INTEGER,                          -- empty until the owner posts it; nobody else sees it before that
  PRIMARY KEY (season, week, show)
);
CREATE TABLE IF NOT EXISTS otw_bouts (
  season INTEGER NOT NULL,
  week INTEGER NOT NULL,
  show INTEGER NOT NULL,
  spot INTEGER NOT NULL,                   -- from the first match of the night, starting at 0
  type TEXT NOT NULL,
  winner INTEGER NOT NULL,                 -- which side: 0 or 1
  minutes INTEGER NOT NULL,
  chance INTEGER NOT NULL,                 -- the winner's chance going in, in percent
  rivals INTEGER NOT NULL DEFAULT 0,       -- 1 when somebody asked for this match
  cup_round INTEGER,                       -- set when it's a tournament match, as in otw_matches
  cup_spot INTEGER,
  story TEXT NOT NULL,
  PRIMARY KEY (season, week, show, spot)
);
CREATE TABLE IF NOT EXISTS otw_sides (
  season INTEGER NOT NULL,
  week INTEGER NOT NULL,
  show INTEGER NOT NULL,
  spot INTEGER NOT NULL,
  side INTEGER NOT NULL,
  who TEXT NOT NULL DEFAULT '',            -- a slug from the roster, or empty for a member's wrestler
  member TEXT REFERENCES members(id) ON DELETE SET NULL,
  name TEXT NOT NULL,                      -- the rest is a copy from the night of the show
  finisher TEXT NOT NULL,
  style TEXT NOT NULL DEFAULT '',
  face TEXT NOT NULL DEFAULT '',           -- hero, heel or own
  look TEXT NOT NULL DEFAULT '',
  approach TEXT NOT NULL DEFAULT '',
  attitude TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (season, week, show, spot, side)
);
CREATE INDEX IF NOT EXISTS otw_sides_member ON otw_sides (member);
-- When somebody leaves the site, their wrestler's name and look go with them. The result stays.
CREATE TRIGGER IF NOT EXISTS otw_side_left AFTER UPDATE OF member ON otw_sides WHEN OLD.member IS NOT NULL AND NEW.member IS NULL BEGIN
  UPDATE otw_bouts SET story = replace(story, OLD.name, 'a wrestler who left') WHERE season = OLD.season AND week = OLD.week AND show = OLD.show AND spot = OLD.spot;
  UPDATE otw_sides SET name = '', look = '', finisher = '' WHERE season = OLD.season AND week = OLD.week AND show = OLD.show AND spot = OLD.spot AND side = OLD.side;
END;
