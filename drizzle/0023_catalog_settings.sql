ALTER TABLE sites ADD COLUMN catalog_label TEXT CHECK (catalog_label IN ('menu', 'services'));
--> statement-breakpoint
ALTER TABLE sites ADD COLUMN catalog_extra_url TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE sites ADD COLUMN guest_block_styles TEXT NOT NULL DEFAULT '{}';
