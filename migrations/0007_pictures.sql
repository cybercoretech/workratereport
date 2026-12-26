-- Pictures in posts. The files are in the PICTURES bucket under the same id.
-- Only adds a table, columns and indexes, so the version of the site before it keeps working.
CREATE TABLE IF NOT EXISTS forum_pictures (
  id TEXT PRIMARY KEY,                     -- random; also the file's name and address
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  post INTEGER REFERENCES forum_posts(id) ON DELETE SET NULL, -- empty until the post is sent
  state TEXT NOT NULL,                     -- ok | held: waiting for the staff
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS forum_pictures_post ON forum_pictures(post);
ALTER TABLE members ADD COLUMN media_ok INTEGER NOT NULL DEFAULT 0;        -- 1 when the staff opened links and pictures early
ALTER TABLE members ADD COLUMN media_off_until INTEGER NOT NULL DEFAULT 0; -- no links or pictures until then
