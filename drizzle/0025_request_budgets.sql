CREATE TABLE request_budgets (
  kind TEXT NOT NULL,
  scope TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  used INTEGER NOT NULL CHECK (used > 0),
  PRIMARY KEY (kind, scope)
);
--> statement-breakpoint
CREATE TRIGGER count_admitted_phone_code AFTER INSERT ON phone_login_codes
BEGIN
  INSERT INTO request_budgets (kind, scope, window_start, used)
  VALUES ('phone', '', NEW.created_at / 3600 * 3600, 1)
  ON CONFLICT (kind, scope) DO UPDATE SET
    used = CASE WHEN window_start = excluded.window_start THEN used + 1 ELSE 1 END,
    window_start = excluded.window_start;
END;
