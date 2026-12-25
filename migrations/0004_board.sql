-- The board look: signatures, title belts, topic views and who's online.
-- Only adds columns and indexes, so the version of the site before it keeps working.
ALTER TABLE members ADD COLUMN signature TEXT NOT NULL DEFAULT '';
ALTER TABLE members ADD COLUMN title TEXT NOT NULL DEFAULT '';          -- a moderator's belt: a slug from functions/_lib/board.json
ALTER TABLE members ADD COLUMN last_seen INTEGER NOT NULL DEFAULT 0;    -- last time in the forum, to within five minutes
ALTER TABLE forum_threads ADD COLUMN views INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS members_last_seen ON members(last_seen);
CREATE INDEX IF NOT EXISTS forum_posts_created ON forum_posts(created);
