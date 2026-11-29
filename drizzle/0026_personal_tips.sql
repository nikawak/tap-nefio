CREATE TABLE site_tip_staff (
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('alpha', 'moneyapp', 'teacode')),
  url TEXT NOT NULL,
  enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (site_id, id),
  UNIQUE (site_id, url)
);
--> statement-breakpoint
CREATE INDEX site_tip_staff_enabled ON site_tip_staff(site_id, name, id) WHERE enabled=1;
