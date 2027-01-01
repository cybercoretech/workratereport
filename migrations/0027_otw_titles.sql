-- Title matches on the weekly shows. Run this once: a column can't be added twice.
ALTER TABLE otw_bouts ADD COLUMN title TEXT NOT NULL DEFAULT '';  -- a slug from src/data/otw.json, or empty
ALTER TABLE otw_bouts ADD COLUMN title_round INTEGER;             -- women's: 1 quarterfinal, 2 semifinal, 3 final. Hardcore: 0 battle royal, 1 defense, 2 for the empty title
ALTER TABLE otw_bouts ADD COLUMN title_spot INTEGER;              -- which match of that round, starting at 0
