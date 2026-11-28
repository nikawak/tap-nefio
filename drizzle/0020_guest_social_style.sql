ALTER TABLE sites ADD COLUMN guest_social_style TEXT NOT NULL DEFAULT 'icons'
  CHECK (guest_social_style IN ('icons', 'buttons'));
