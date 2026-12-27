-- The control page's switches. A missing row means the switch is where the code starts it.
-- Only adds a table, so the version of the site before it keeps working.
CREATE TABLE IF NOT EXISTS site_switches (
  name TEXT PRIMARY KEY,                   -- hold_first | posting | signups
  is_on INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
