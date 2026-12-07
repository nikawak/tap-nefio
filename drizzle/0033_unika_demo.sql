INSERT INTO sites (id, slug, name, type, description, theme, theme_background, theme_button,
  logo_url, cover_url, status, nfc_key, created_at, menu_url, show_menu, catalog_label,
  appointment_url, website_url, show_website, telegram_url, instagram_url,
  contact_address, contact_phone, directions_url, opening_hours, show_hours, guest_order)
SELECT 'demo-unika', 'unika', 'UNIKA', 'Салон красоты · Гродно',
  'Демо-страница NEFIO. Услуги и онлайн-запись открываются в сервисах салона.',
  'custom', '#121212', '#f25d1a',
  'https://unika.by/assets/images/logo.png', 'https://unika.by/assets/images/hero/hero.webp',
  'live', 'demo-unika-nfc', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
  'https://unika.by/services', 1, 'services',
  'https://b1828416.yclients.ru/', 'https://unika.by/', 1,
  'https://t.me/unikahrodno', 'https://www.instagram.com/unika_grodno/',
  'Гродно, просп. Янки Купалы, 16А, ТЦ «Корона»', '+375333975353',
  'https://yandex.by/maps/org/unika/51619268807/', 'Ежедневно 09:00–21:00', 1,
  '["appointment","menu","website","directions","phone","address","hours","instagram","telegram"]'
WHERE EXISTS (SELECT 1 FROM sites WHERE slug='coffe1')
ON CONFLICT DO NOTHING;
