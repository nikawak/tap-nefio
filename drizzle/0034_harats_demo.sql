INSERT INTO sites (id, slug, name, type, description, theme, theme_background, theme_button,
  cover_url, status, nfc_key, created_at, menu_url, show_menu,
  appointment_url, website_url, show_website, instagram_url,
  contact_address, directions_url, guest_order)
SELECT 'demo-harats', 'harats', 'HARAT’S Pub', 'Ирландский паб · Гродно',
  'Демо от NEFIO. Меню паба, афиша и бронь столика в одном месте.',
  'custom', '#16251d', '#ddc58c',
  '/assets/harats/cover.svg', 'live', 'demo-harats-nfc', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
  'https://grodno.harats.com/grodno/menu/', 1,
  'tel:+375447625546', 'https://grodno.harats.com/grodno/', 1, 'https://www.instagram.com/haratsgrodno/',
  'Гродно, ул. Карла Маркса, 24',
  'https://yandex.by/maps/org/irlandskiy_bar_kharat_s/232051093122/',
  '["menu","appointment","instagram","directions","feedback","website","address"]'
WHERE EXISTS (SELECT 1 FROM sites WHERE slug='coffe1')
ON CONFLICT DO NOTHING;
