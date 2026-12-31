-- The belt picture says "Darkstar Champion", so only the owner wears it. It used to be everybody's first avatar.
-- Run this after the new version of the site is live: until then new members still start with the belt.
UPDATE members SET avatar = 'preset:emblem' WHERE avatar = 'preset:belt' AND role != 'admin';
