-- Pop-up alerts for the staff, sent through their browser.
-- alert_devices: one row for each phone or computer a staff member said yes on.
-- alert_keys: the site's own key pair, made the first time it's needed.
CREATE TABLE IF NOT EXISTS alert_devices (endpoint TEXT PRIMARY KEY, member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS alert_devices_member ON alert_devices(member);
CREATE TABLE IF NOT EXISTS alert_keys (id INTEGER PRIMARY KEY CHECK (id = 1), public TEXT NOT NULL, private TEXT NOT NULL);
