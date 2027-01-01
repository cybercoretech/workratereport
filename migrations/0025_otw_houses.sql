-- The house stables: our four managers, run by the site, who bid against members while the crowd is small.
-- An offer that wins is also the deal: it runs from `round` for `weeks` weeks.
CREATE TABLE IF NOT EXISTS otw_house_offers (
  season INTEGER NOT NULL,
  round INTEGER NOT NULL,                  -- like otw_bids: the week the deal would start in
  house TEXT NOT NULL,                     -- a manager's slug from src/data/otw-contracts.json
  who TEXT NOT NULL,
  bonus INTEGER NOT NULL,
  weekly INTEGER NOT NULL,
  weeks INTEGER NOT NULL,
  won INTEGER,                             -- empty until the offers are opened
  walked INTEGER,                          -- the week they left early, unpaid
  PRIMARY KEY (season, round, house, who)
);
-- One row a week, saved with that week's offers, so they're only ever made once.
CREATE TABLE IF NOT EXISTS otw_house_rounds (
  season INTEGER NOT NULL,
  round INTEGER NOT NULL,
  locked INTEGER NOT NULL,
  ready INTEGER NOT NULL,                  -- how many members were ready to play, which decides how many houses step back
  PRIMARY KEY (season, round)
);
