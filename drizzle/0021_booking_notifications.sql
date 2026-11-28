DROP TRIGGER telegram_booking_updates;
--> statement-breakpoint
DELETE FROM telegram_notifications WHERE kind='guest_reminder';
--> statement-breakpoint
CREATE TRIGGER telegram_booking_updates AFTER UPDATE OF status, telegram_chat_id ON site_bookings
WHEN NEW.telegram_chat_id <> '' AND NEW.status <> 'pending' AND NEW.visit_at > unixepoch()
  AND (NEW.status <> OLD.status OR NEW.telegram_chat_id <> OLD.telegram_chat_id)
  AND EXISTS (SELECT 1 FROM site_notifications WHERE site_id=NEW.site_id AND guest_enabled=1)
BEGIN
  INSERT INTO telegram_notifications (site_id, subject_id, kind, due_at, expires_at)
  VALUES (NEW.site_id, NEW.id, 'guest_' || NEW.status, unixepoch(), NEW.visit_at)
  ON CONFLICT(site_id, subject_id, kind) DO NOTHING;
END;
--> statement-breakpoint
CREATE INDEX site_bookings_pending ON site_bookings(site_id, created_at DESC, id DESC) WHERE status='pending';
--> statement-breakpoint
CREATE TABLE booking_email_notifications (
  site_id TEXT NOT NULL,
  booking_id TEXT NOT NULL,
  email TEXT NOT NULL,
  due_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (site_id, booking_id, email),
  FOREIGN KEY (site_id, booking_id) REFERENCES site_bookings(site_id, id) ON DELETE CASCADE,
  FOREIGN KEY (site_id, email) REFERENCES site_admins(site_id, email) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX booking_email_due ON booking_email_notifications(due_at);
--> statement-breakpoint
CREATE INDEX booking_email_expiry ON booking_email_notifications(expires_at);
--> statement-breakpoint
CREATE TRIGGER email_new_booking AFTER INSERT ON site_bookings
WHEN unixepoch(NEW.created_at)>unixepoch()-86400
BEGIN
  DELETE FROM booking_email_notifications WHERE expires_at<=unixepoch();
  INSERT INTO booking_email_notifications (site_id, booking_id, email, due_at, expires_at)
  SELECT NEW.site_id, NEW.id, a.email, unixepoch(), unixepoch(NEW.created_at)+86400
  FROM site_admins a WHERE a.site_id=NEW.site_id;
END;
