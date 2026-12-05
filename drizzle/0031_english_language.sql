ALTER TABLE sites ADD COLUMN english_enabled INTEGER NOT NULL DEFAULT 0 CHECK (english_enabled IN (0, 1));
ALTER TABLE sites ADD COLUMN english_content TEXT NOT NULL DEFAULT '{}';
