-- Create a wrestler: what each member's outlaw looks like and what they're good at.
-- Only adds columns with defaults, so the version of the site before it keeps working.
-- Posters made before this keep the picture in `face` until their maker rebuilds them.
ALTER TABLE outlaws ADD COLUMN look TEXT NOT NULL DEFAULT '';       -- JSON: part and color ids from src/data/otw-look.json
ALTER TABLE outlaws ADD COLUMN height INTEGER;                      -- inches
ALTER TABLE outlaws ADD COLUMN weight INTEGER;                      -- pounds
ALTER TABLE outlaws ADD COLUMN finisher TEXT NOT NULL DEFAULT '';
ALTER TABLE outlaws ADD COLUMN move TEXT NOT NULL DEFAULT '';       -- ids from functions/_lib/outlaw-sheet.ts
ALTER TABLE outlaws ADD COLUMN entrance TEXT NOT NULL DEFAULT '';
ALTER TABLE outlaws ADD COLUMN territory TEXT NOT NULL DEFAULT '';  -- a territory title's id from src/data/otw.json
ALTER TABLE outlaws ADD COLUMN skills TEXT NOT NULL DEFAULT '';     -- JSON: five numbers that add up to 25
