-- Retire only the two preloaded demo records; never match a manually created site by slug.
DELETE FROM sites
WHERE (id = 'demo-unika' AND slug = 'unika')
   OR (id = 'demo-harats' AND slug = 'harats');
