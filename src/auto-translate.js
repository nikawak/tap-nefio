import { siteTranslationFields } from './site-languages.js';

export const autoTranslateAvailable = (env) => !!env.YANDEX_TRANSLATE_API_KEY?.trim();

export async function fillTranslations(env, sourceSite, items, existing, language, selection, charge, fail) {
  if (!autoTranslateAvailable(env)) fail(503, 'Автоперевод ещё не подключён.');
  if (!Array.isArray(selection) || !selection.length || selection.length > 20) fail(400, 'Проверьте список полей для перевода.');
  // Resolve only actual texts from this venue; never accept arbitrary client-supplied source text.
  const source = new Map();
  const add = (path, text, saved, limit) => {
    if (typeof text === 'string' && text.trim() && !saved) source.set(JSON.stringify(path), { text, limit });
  };
  for (const field of ['description', 'opening_hours', 'offer_title', 'offer_description']) {
    add(['site', field], sourceSite[field], existing.site[field], siteTranslationFields[field]);
  }
  for (const item of items) {
    add(['categories', item.category], item.category, Object.hasOwn(existing.categories, item.category), 160);
    for (const [field, limit] of [['name', 160], ['description', 1500]]) {
      add(['items', item.id, field], item[field], existing.items[item.id]?.[field], limit);
    }
  }
  const fields = [...new Set(selection.map((path) => JSON.stringify(path)))]
    .filter((key) => source.has(key));
  const texts = [...new Set(fields.map((key) => source.get(key).text))];
  if (!texts.length) return [];
  if (texts.reduce((sum, text) => sum + text.length, 0) > 9500) fail(400, 'Слишком большой объём текста для одного запроса.');
  await charge();
  let output;
  try {
    const response = await fetch('https://translate.api.cloud.yandex.net/translate/v2/translate', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
      headers: { Authorization: 'Api-Key ' + env.YANDEX_TRANSLATE_API_KEY.trim(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceLanguageCode: 'ru', targetLanguageCode: language, format: 'PLAIN_TEXT', texts }),
    });
    if (response.ok) output = (await response.json()).translations;
  } catch { /* Do not put content, credentials, or upstream error bodies in logs. */ }
  if (!Array.isArray(output) || output.length !== texts.length ||
      output.some((entry) => typeof entry?.text !== 'string')) fail(502, 'Переводчик не ответил. Попробуйте ещё раз.');
  const translated = new Map(texts.map((text, index) => [text, output[index].text.trim()]));
  return fields.flatMap((key) => {
    const { text, limit } = source.get(key);
    const value = translated.get(text);
    return value && value.length <= limit ? [{ path: JSON.parse(key), value }] : [];
  });
}
