-- The tag team partner a member wants, in their game plan. Run this once: a column can't be added twice.
ALTER TABLE otw_plans ADD COLUMN partner_member TEXT REFERENCES members(id) ON DELETE SET NULL;
