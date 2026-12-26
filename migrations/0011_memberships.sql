-- Paid memberships. Stripe holds the money, the cards and the receipts; this is only what the site needs to show a seat.
CREATE TABLE IF NOT EXISTS memberships (
  member TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  live INTEGER NOT NULL,                   -- 0 = made with a Stripe test key, 1 = real
  customer TEXT NOT NULL,                  -- Stripe's ids
  subscription TEXT NOT NULL,
  plan TEXT NOT NULL,                      -- ringside | front
  per TEXT NOT NULL,                       -- month | year
  amount INTEGER NOT NULL,                 -- cents
  status TEXT NOT NULL,                    -- Stripe's word for it
  until INTEGER NOT NULL,                  -- paid up to
  ending INTEGER NOT NULL DEFAULT 0,       -- canceled, but still paid up
  seat INTEGER,                            -- handed out once, in order; the first 50 are founding members
  since INTEGER,
  shown INTEGER NOT NULL DEFAULT 0,        -- on the Supporters page, only if they turn it on
  checked INTEGER NOT NULL,                -- when Stripe was asked, in ms: an older answer never replaces a newer one
  UNIQUE (live, seat)
);
