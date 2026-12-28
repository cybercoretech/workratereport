-- What members put on their own page: a banner, their top five matches, their Mount Rushmore and a pinned post.
-- Only adds a table, so the version of the site before it keeps working.
CREATE TABLE IF NOT EXISTS member_pages (
  member TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  banner TEXT NOT NULL DEFAULT '',         -- an id from functions/_lib/banners.json
  top TEXT NOT NULL DEFAULT '[]',          -- JSON: match ids, best first
  faces TEXT NOT NULL DEFAULT '[]',        -- JSON: wrestler ids
  pinned INTEGER REFERENCES forum_posts(id) ON DELETE SET NULL,
  updated INTEGER NOT NULL
);
