-- The forum (BLUEPRINT §13.3, option C): rooms, threads, one thread per match,
-- thanks, follows, reports and uploaded avatars. Only adds tables.
CREATE TABLE IF NOT EXISTS forum_threads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room TEXT NOT NULL,                      -- a slug from functions/_lib/forum.ts
  match_id TEXT UNIQUE,                    -- set only on "Discuss this match" threads
  title TEXT NOT NULL,
  author TEXT REFERENCES members(id) ON DELETE SET NULL,
  spoiler INTEGER NOT NULL DEFAULT 0,
  pinned INTEGER NOT NULL DEFAULT 0,
  locked INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0,
  posts INTEGER NOT NULL DEFAULT 0,        -- every post ever made here, hidden ones too
  created INTEGER NOT NULL,
  last_post INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS forum_threads_room ON forum_threads(room, hidden, pinned DESC, last_post DESC);
CREATE INDEX IF NOT EXISTS forum_threads_latest ON forum_threads(hidden, last_post DESC);

CREATE TABLE IF NOT EXISTS forum_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  thread INTEGER NOT NULL REFERENCES forum_threads(id) ON DELETE CASCADE,
  author TEXT REFERENCES members(id) ON DELETE SET NULL,
  body TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'ok',        -- ok | deleted (by its author) | hidden (by a moderator)
  created INTEGER NOT NULL,
  edited INTEGER
);
CREATE INDEX IF NOT EXISTS forum_posts_thread ON forum_posts(thread, id);
CREATE INDEX IF NOT EXISTS forum_posts_author ON forum_posts(author, id);

CREATE TABLE IF NOT EXISTS forum_thanks (
  post INTEGER NOT NULL REFERENCES forum_posts(id) ON DELETE CASCADE,
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  PRIMARY KEY (post, member)
);

-- `seen` is the thread's post count when the member last opened it.
CREATE TABLE IF NOT EXISTS forum_follows (
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  thread INTEGER NOT NULL REFERENCES forum_threads(id) ON DELETE CASCADE,
  seen INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (member, thread)
);

-- A report is about a post, or about a member's profile or avatar.
CREATE TABLE IF NOT EXISTS forum_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post INTEGER REFERENCES forum_posts(id) ON DELETE CASCADE,
  about TEXT REFERENCES members(id) ON DELETE CASCADE,
  reporter TEXT REFERENCES members(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  created INTEGER NOT NULL,
  resolved INTEGER
);
CREATE INDEX IF NOT EXISTS forum_reports_open ON forum_reports(resolved, id);

-- Uploaded avatars: a small JPEG each. The token is the public address and
-- changes with every upload, so it can be cached forever.
CREATE TABLE IF NOT EXISTS member_avatars (
  member TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  token TEXT UNIQUE NOT NULL,
  data BLOB NOT NULL,
  created INTEGER NOT NULL
);
