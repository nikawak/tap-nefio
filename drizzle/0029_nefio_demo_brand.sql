UPDATE sites
SET description = CASE
      WHEN description = 'Кофе на каждый день, завтраки и свежая выпечка. Демо-меню «Тап.»'
        THEN 'Кофе на каждый день, завтраки и свежая выпечка. Демо-меню Nefio'
      ELSE description
    END,
    wifi_name = CASE WHEN wifi_name = 'Tap Coffee Demo' THEN 'Nefio Coffee Demo' ELSE wifi_name END,
    guest_version = guest_version + 1
WHERE slug = 'coffe1'
  AND (description = 'Кофе на каждый день, завтраки и свежая выпечка. Демо-меню «Тап.»'
       OR wifi_name = 'Tap Coffee Demo');
