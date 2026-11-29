WITH preferences AS MATERIALIZED (
  SELECT id, CASE
    WHEN show_menu=1 THEN 'menu'
    WHEN show_services=1 OR legacy_services=1 OR (menu_url='' AND services_url<>'') THEN 'services'
    WHEN NOT EXISTS (SELECT 1 FROM items WHERE site_id=sites.id AND catalog='menu') AND
      EXISTS (SELECT 1 FROM items WHERE site_id=sites.id AND catalog='services') THEN 'services'
    ELSE 'menu' END AS label
  FROM sites WHERE catalog_label IS NULL
), destinations AS MATERIALIZED (
  SELECT sites.id, preferences.label,
    CASE WHEN label='services' THEN services_url ELSE menu_url END AS primary_url,
    CASE WHEN label='services' THEN menu_url ELSE services_url END AS secondary_url,
    EXISTS (SELECT 1 FROM items WHERE site_id=sites.id AND catalog<>label AND available=1) AS has_other_items
  FROM sites JOIN preferences USING (id)
)
UPDATE sites SET catalog_label=d.label,
  show_menu=max(show_menu, show_services), show_services=0,
  menu_url=CASE WHEN d.has_other_items AND d.secondary_url='' THEN '' ELSE d.primary_url END,
  catalog_extra_url=CASE
    WHEN d.has_other_items AND d.secondary_url='' THEN d.primary_url
    WHEN d.secondary_url<>d.primary_url THEN d.secondary_url ELSE '' END,
  services_url='', guest_version=guest_version+(show_services=1 OR instr(guest_order, '"services"')>0),
  menu_order_version=menu_order_version+EXISTS (SELECT 1 FROM items WHERE site_id=sites.id AND catalog='services'),
  guest_order=(SELECT json_group_array(block) FROM (
    SELECT CASE WHEN value='services' THEN 'menu' ELSE value END AS block FROM json_each(sites.guest_order)
    WHERE NOT (value='services' AND d.label='menu' AND instr(sites.guest_order, '"menu"')>0)
      AND NOT (value='menu' AND d.label='services' AND instr(sites.guest_order, '"services"')>0)
    ORDER BY key
  ))
FROM destinations d WHERE sites.id=d.id;
--> statement-breakpoint
WITH combined AS MATERIALIZED (
  SELECT items.id, row_number() OVER (PARTITION BY items.site_id ORDER BY items.catalog<>sites.catalog_label,
    items.sort_order IS NULL, items.sort_order, items.created_at, items.name, items.id) AS position
  FROM items JOIN sites ON sites.id=items.site_id
  WHERE items.site_id IN (SELECT site_id FROM items WHERE catalog='services')
)
UPDATE items SET catalog='menu', sort_order=combined.position FROM combined WHERE items.id=combined.id;
