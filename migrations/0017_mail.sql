-- Messages from the contact form, and questions for Darkstar.
-- Only adds tables, so the version of the site before it keeps working.
CREATE TABLE IF NOT EXISTS site_mail (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic TEXT NOT NULL,                     -- an id from functions/_lib/topics.json. The staff see 'mods', the owner sees all
  member TEXT REFERENCES members(id) ON DELETE CASCADE,        -- who wrote it, if they were signed in
  name TEXT NOT NULL,
  email TEXT NOT NULL,                     -- private: only the owner sees it
  text TEXT NOT NULL,
  created INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'new' CHECK (state IN ('new', 'done')),
  reply TEXT NOT NULL DEFAULT '',
  closed_by TEXT REFERENCES members(id) ON DELETE SET NULL,
  closed INTEGER                           -- finished mail is deleted 180 days after this
);
CREATE INDEX IF NOT EXISTS site_mail_state ON site_mail(state, topic, created);
CREATE TABLE IF NOT EXISTS ask_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  may_show INTEGER NOT NULL DEFAULT 1,     -- 0: answer only me
  show_name INTEGER NOT NULL DEFAULT 1,    -- 0: leave my name off
  created INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'new' CHECK (state IN ('new', 'public', 'private', 'no')),
  answer TEXT NOT NULL DEFAULT '',
  answered INTEGER
);
CREATE INDEX IF NOT EXISTS ask_questions_state ON ask_questions(state, answered);
