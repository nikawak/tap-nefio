UPDATE sites SET
  logo_url=CASE WHEN logo_key IS NULL AND logo_url='' THEN 'https://nefio.site/assets/barbershop/logo.png' ELSE logo_url END,
  description=CASE WHEN description IN ('', 'Мужские стрижки, оформление бороды и уход. Демонстрационная страница Nefio.')
    THEN 'Мужские стрижки, оформление бороды и бритьё горячим полотенцем. Демонстрационная витрина Nefio.' ELSE description END,
  contact_address=COALESCE(NULLIF(contact_address, ''), 'Минск, ул. Октябрьская, 16 (демо-адрес)'),
  directions_url=COALESCE(NULLIF(directions_url, ''), 'https://www.google.com/maps/search/?api=1&query=Minsk%2C+Oktyabrskaya+16'),
  appointment_url=COALESCE(NULLIF(appointment_url, ''), 'https://nefio.site/about#booking'),
  show_wifi=CASE WHEN wifi_name='' AND wifi_password='' THEN 1 ELSE show_wifi END,
  wifi_name=CASE WHEN wifi_name='' AND wifi_password='' THEN 'KONTUR_GUEST' ELSE wifi_name END,
  wifi_password=CASE WHEN wifi_name='' AND wifi_password='' THEN 'kontur-demo' ELSE wifi_password END,
  show_reviews=1,
  show_offer=CASE WHEN offer_title='' AND offer_description='' THEN 1 ELSE show_offer END,
  offer_title=CASE WHEN offer_title='' AND offer_description='' THEN 'Стрижка и борода одним визитом' ELSE offer_title END,
  offer_description=CASE WHEN offer_title='' AND offer_description=''
    THEN 'Демо-предложение. Стрижка, укладка и моделирование бороды за 67 BYN. Продолжительность 75 минут.' ELSE offer_description END,
  guest_order=CASE WHEN guest_order='["services","hours"]' THEN '["services","appointment","offer","contacts","hours","wifi","feedback"]' ELSE guest_order END,
  guest_version=guest_version+1
WHERE id='8482eb88-6c5a-4703-a349-56aa24a012c0' AND slug='barbershop';
--> statement-breakpoint
WITH demos (id, slug, name, type, description, theme, nfc_key, hours, address, directions, appointment, offer, terms, layout) AS (VALUES
  ('demo-orangery', 'orangery', 'Оранжерея', 'Цветочная студия', 'Собираем сезонные букеты, оформляем небольшие события и доставляем цветы по Минску. Демонстрационная витрина Nefio.',
   'garden', 'demo-orangery-nfc', 'Пн–сб 09:00–20:00, вс 10:00–18:00', 'Минск, ул. Зыбицкая, 4 (демо-адрес)',
   'https://www.google.com/maps/search/?api=1&query=Minsk%2C+Zybitskaya+4', '', 'Открытка к букету в подарок',
   'Демо-предложение. Флорист подпишет открытку и вложит её в упаковку по вашей просьбе.', '["offer","services","hours","contacts","feedback"]'),
  ('demo-krug', 'krug', 'Круг', 'Керамическая мастерская', 'Лепим посуду руками, пробуем гончарный круг и обжигаем работы в мастерской. Занятия подходят новичкам. Демонстрационная витрина Nefio.',
   'clay', 'demo-krug-nfc', 'Вт–пт 12:00–21:00, сб–вс 10:00–19:00', 'Минск, ул. Октябрьская, 23 (демо-адрес)',
   'https://www.google.com/maps/search/?api=1&query=Minsk%2C+Oktyabrskaya+23', 'https://nefio.site/about#booking', 'Первое занятие на гончарном круге',
   'Демо-предложение. В стоимость занятия входят глина, глазурь и обжиг одной работы. Забрать изделие можно после обжига.', '["appointment","services","offer","contacts","hours","feedback"]')
)
INSERT INTO sites (id, slug, name, type, description, theme, logo_url, cover_url, status, nfc_key, created_at,
  show_services, show_hours, opening_hours, contact_address, directions_url, appointment_url, show_reviews,
  show_offer, offer_title, offer_description, guest_order)
SELECT id, slug, name, type, description, theme, 'https://nefio.site/assets/' || slug || '/logo.png',
  'https://nefio.site/assets/' || slug || '/cover.jpg', 'live', nfc_key, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
  1, 1, hours, address, directions, appointment, 1, 1, offer, terms, layout
FROM demos WHERE EXISTS (SELECT 1 FROM sites WHERE slug='coffe1')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
WITH services (slug, position, name, category, description, price) AS (VALUES
  ('orangery', 1, 'Утро в саду', 'Сезонные букеты', 'Белые и кремовые цветы с зеленью в бумажной упаковке', 6800),
  ('orangery', 2, 'Лавандовый час', 'Сезонные букеты', 'Лиловые сезонные цветы в свободной естественной форме', 8200),
  ('orangery', 3, 'Тёплый свет', 'Сезонные букеты', 'Жёлтые и абрикосовые оттенки с ветками эвкалипта', 9500),
  ('orangery', 4, 'Букет по палитре', 'На заказ', 'Флорист подбирает состав под выбранную гамму', 10500),
  ('orangery', 5, 'Композиция для стола', 'На заказ', 'Низкая композиция в чаше для ужина или события', 12000),
  ('orangery', 6, 'Доставка по Минску', 'Доставка', 'Доставим букет в согласованный двухчасовой интервал', 1400),
  ('krug', 1, 'Гончарный круг для начинающих', 'Мастер-классы', 'Сделаете свою первую чашу · 90 мин', 6800),
  ('krug', 2, 'Ручная лепка кружки', 'Мастер-классы', 'Слепите кружку и выберете цвет глазури · 120 мин', 6200),
  ('krug', 3, 'Керамика для двоих', 'Мастер-классы', 'Два места и по одному изделию для каждого · 120 мин', 12500),
  ('krug', 4, 'Открытая мастерская', 'Абонементы', 'Самостоятельная работа с рабочим местом и инструментами · 2 часа', 3100),
  ('krug', 5, 'Цикл из четырёх занятий', 'Абонементы', 'Четыре занятия по лепке, декору и глазуровке', 21500),
  ('krug', 6, 'Сертификат на мастер-класс', 'Подарки', 'Подарочное занятие на гончарном круге для одного гостя', 6800)
)
INSERT INTO items (id, site_id, catalog, name, category, description, price, created_at, sort_order)
SELECT s.id || '-service-' || services.position, s.id, 'services', services.name, services.category,
  services.description, services.price, s.created_at, services.position
FROM services JOIN sites s ON s.id='demo-' || services.slug AND s.slug=services.slug
WHERE 1
ON CONFLICT(id) DO NOTHING;
