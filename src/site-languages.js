export const siteTranslationFields = {
  name: 100, type: 100, description: 1200, opening_hours: 500,
  contact_address: 350, offer_title: 120, offer_description: 1500,
};
const itemFields = { name: 160, description: 1500 };
const isRecord = (value) => value && typeof value === 'object' && !Array.isArray(value);

export const languageColumns = { zh: 'chinese', en: 'english' };
export const enabledLanguages = (site) => ['ru', ...Object.keys(languageColumns).filter((lang) => !!site[languageColumns[lang] + '_enabled'])];

export function readTranslation(site, language = 'zh') {
  const column = languageColumns[language];
  const stored = JSON.parse(site[column + '_content'] || '{}');
  return { enabled: !!site[column + '_enabled'], version: site.languages_version ?? 1,
    site: stored.site ?? {}, categories: stored.categories ?? {}, items: stored.items ?? {} };
}

export function cleanTranslation(value, items, invalid) {
  if (!isRecord(value) || typeof value.enabled !== 'boolean' || !isRecord(value.site)
    || !isRecord(value.categories) || !isRecord(value.items)) invalid();
  const cleanText = (value, limit) => {
    if (typeof value !== 'string' || value.length > limit) invalid();
    return value.trim();
  };
  const names = new Set(items.map(({ category }) => category));
  const ids = new Set(items.map(({ id }) => id));
  const fields = (data, spec) => {
    if (!isRecord(data) || Object.keys(data).some((key) => !Object.hasOwn(spec, key))) invalid();
    return Object.fromEntries(Object.entries(data).map(([key, text]) => [key, cleanText(text, spec[key])])
      .filter(([, text]) => text));
  };
  const categories = Object.entries(value.categories).map(([key, text]) => {
    if (!names.has(key)) invalid();
    return [key, cleanText(text, 160)];
  }).filter(([, text]) => text);
  const translations = Object.entries(value.items).map(([key, data]) => {
    if (!ids.has(key)) invalid();
    return [key, fields(data, itemFields)];
  }).filter(([, data]) => Object.keys(data).length);
  return { site: fields(value.site, siteTranslationFields), categories: Object.fromEntries(categories),
    items: Object.fromEntries(translations) };
}

const own = (data, key) => Object.hasOwn(data, key) ? data[key] : undefined;

export function translateSite(site, language) {
  // Translate only fields already exposed by the corresponding public view.
  return Object.fromEntries(Object.entries(site).map(([key, value]) => [key, own(language.site, key) || value]));
}

export function translateItem(item, language) {
  const translation = own(language.items, item.id) ?? {};
  return { ...item, category_key: item.category, category: own(language.categories, item.category) || item.category,
    name: own(translation, 'name') || item.name, description: own(translation, 'description') || item.description };
}
