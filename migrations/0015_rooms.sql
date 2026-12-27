-- The forum's rooms, so new ones can be added from the site.
-- state: asked (waiting for a yes), open, closed (off the lists, topics kept), no (turned down).
-- min_posts: how many posts it takes to start a topic there.
CREATE TABLE IF NOT EXISTS forum_rooms (id TEXT PRIMARY KEY, name TEXT NOT NULL, note TEXT NOT NULL, section TEXT NOT NULL, icon TEXT NOT NULL, place INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('asked', 'open', 'closed', 'no')), min_posts INTEGER NOT NULL DEFAULT 0, added_by TEXT REFERENCES members(id) ON DELETE SET NULL, created INTEGER NOT NULL);
INSERT OR IGNORE INTO forum_rooms (id, name, note, section, icon, place, created) VALUES
  ('main-event', 'Main Event', 'Anything wrestling', 'The ring', 'mic', 1, 0),
  ('matches', 'Match Talk', 'Every review has its own topic here', 'The ring', 'bell', 2, 0),
  ('live', 'Show Night', 'Talk along while it airs. Expect spoilers', 'The ring', 'turnbuckle', 3, 0),
  ('modern', 'Modern Era', 'WWE, AEW, TNA and today’s scene', 'The eras', 'boots', 1, 0),
  ('vault', 'The Vault', 'Territories, WCW, ECW and the golden years', 'The eras', 'ladder', 2, 0),
  ('world', 'Japan, Mexico & Indies', 'Puroresu, lucha and the independents', 'The eras', 'mask', 3, 0),
  ('ratings', 'Star Ratings Debate', 'Five stars or a DUD? Make your case', 'The crowd', 'stars', 1, 0),
  ('booking', 'Fantasy League', 'Outlaw Territory Wrestling. Every territory needs an outlaw', 'The crowd', 'otw', 2, 0);
