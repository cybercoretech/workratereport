-- WRW characters: members nobody can sign in as, played by the owner, and the owner's switch.
-- Only adds columns and one member, so the version of the site before it keeps working.
ALTER TABLE members ADD COLUMN played_by TEXT REFERENCES members(id) ON DELETE SET NULL; -- set on characters: who plays them
ALTER TABLE member_sessions ADD COLUMN acting TEXT NOT NULL DEFAULT '';                  -- '' | view:<role> | a character's id

INSERT OR IGNORE INTO members (id, google_sub, email, handle, display_name, bio, avatar, role, title, played_by, created, updated)
  SELECT 'character-thelegendkiller', 'character:thelegendkiller', '', 'thelegendkiller', 'TheLegendKiller', 'The WRW Global Champion. A WRW character, played by Darkstar.',
    'preset:the-legend-killer', 'supermod', 'global', id, unixepoch(), unixepoch() FROM members WHERE role = 'admin' ORDER BY created LIMIT 1;
