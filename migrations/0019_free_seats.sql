-- The Opening Five: who entered, and the free Front Row seats Darkstar gives out.
-- Kept apart from memberships, which only ever holds what Stripe says.
-- Only adds a table, so the version of the site before it keeps working.
CREATE TABLE IF NOT EXISTS free_seats (
  member TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  entered INTEGER NOT NULL,                -- ticked the box: entered, and 18 or older
  given INTEGER,                           -- when Darkstar picked them; empty until then
  until INTEGER                            -- the seat ends by itself
);
