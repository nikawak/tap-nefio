ALTER TABLE sites ADD COLUMN theme_background TEXT;
--> statement-breakpoint
ALTER TABLE sites ADD COLUMN theme_button TEXT;
--> statement-breakpoint
ALTER TABLE sites ADD COLUMN theme_version INTEGER NOT NULL DEFAULT 1;
