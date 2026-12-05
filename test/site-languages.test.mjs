import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readAssets } from '../scripts/assets.mjs';
import { seedDemo } from '../scripts/demo.mjs';
import { databaseBinding, openDatabase } from '../scripts/node-runtime.mjs';
import { createApp } from '../src/worker.js';

const origin = 'https://tap.example.test';

test('an assigned manager can enable Chinese and localize guests without affecting other sites', async (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  seedDemo(db);
  const env = { DB: databaseBinding(db), DEMO_MODE: true };
  const app = createApp(readAssets());
  const request = (path, { role, method = 'GET', body, version } = {}) => app.fetch(new Request(origin + path, {
    method,
    headers: { Origin: origin, 'Content-Type': 'application/json', ...(role && { 'x-demo-role': role }),
      ...(version != null && { 'If-Match': '"' + version + '"' }) },
    body: body && JSON.stringify(body),
  }), role === 'guest' ? { ...env, DEMO_MODE: false } : env, { waitUntil: (promise) => promise.catch(() => {}) });

  const base = '/api/sites/moka-coffee';
  const unpack = async (response) => {
    assert.equal(response.status, 200);
    const html = await response.text();
    return { html, model: JSON.parse(html.match(/id="page-data">([^<]*)<\/script>/)[1]) };
  };
  const { site, languages, items } = await (await request(base, { role: 'manager' })).json();
  assert.equal(languages.enabled, false);
  assert.equal(languages.version, 1);
  assert.equal((await unpack(await request('/moka-coffee?lang=zh'))).model.chineseEnabled, undefined);
  const original = items[0];
  const content = {
    enabled: true, site: { name: '摩卡 <咖啡>', description: '欢迎！' },
    categories: { [original.category]: '饮品' },
    items: { [original.id]: { name: '卡布奇诺' } },
  };
  const save = (path = base, role = 'manager', body = content, version = 1) =>
    request(path + '/languages', { method: 'PUT', body, role, version });
  assert.equal((await save('/api/sites/basilico')).status, 404);
  assert.equal((await save(base, 'guest')).status, 401);
  assert.equal((await save(base, 'manager', { ...content, items: { 'foreign-item': { name: '不允许' } } })).status, 400);
  assert.equal((await save(base, 'manager', { ...content, site: { theme: 'dark' } })).status, 400);
  assert.equal((await save()).status, 200);
  assert.equal((await save()).status, 409);

  const russian = await unpack(await request('/moka-coffee'));
  assert.equal(russian.model.site.name, site.name);
  assert.equal(russian.model.language, 'ru');
  assert.equal(russian.model.chineseEnabled, true);
  assert.match(russian.html, /<html lang="ru">/);

  const chinese = await unpack(await request('/moka-coffee?lang=zh&nfc=moka-demo'));
  assert.equal(chinese.model.site.name, '摩卡 <咖啡>');
  assert.equal(chinese.model.site.description, '欢迎！');
  assert.equal(chinese.model.site.theme, site.theme);
  assert.equal(chinese.model.query, '?nfc=moka-demo&lang=zh');
  assert.equal(chinese.model.language, 'zh');
  assert.match(chinese.html, /<html lang="zh-Hans">/);
  assert.doesNotMatch(chinese.html, /摩卡 <咖啡>/);
  assert.equal((await request('/moka-coffee/menu?nfc=moka-demo&lang=zh')).headers.get('Location'),
    '/moka-coffee/catalog?nfc=moka-demo&lang=zh');
  const menu = await unpack(await request('/moka-coffee/catalog?lang=zh'));
  const translated = menu.model.items.find(({ id }) => id === original.id);
  assert.equal(translated.name, '卡布奇诺');
  assert.equal(translated.category, '饮品');
  assert.equal(translated.category_key, original.category);
  assert.equal(translated.description, original.description);
  assert.equal(translated.price, original.price);

  const elsewhere = await unpack(await request('/basilico?lang=zh'));
  assert.equal(elsewhere.model.chineseEnabled, undefined);
  assert.equal(elsewhere.model.site.name, 'Basilico');
  assert.equal((await save(base, 'manager', { ...content, enabled: false }, 2)).status, 200);
  assert.equal((await unpack(await request('/moka-coffee?lang=zh'))).model.chineseEnabled, undefined);
});

test('English is per-site and translates permitted fields to editable drafts without replacing existing translations', async (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  seedDemo(db);
  const env = { DB: databaseBinding(db), DEMO_MODE: true };
  const app = createApp(readAssets());
  const request = (path, method, data, version) => app.fetch(new Request(origin + path, {
    method,
    headers: { Origin: origin, 'Content-Type': 'application/json', 'x-demo-role': 'manager',
      ...(version != null && { 'If-Match': '"' + version + '"' }) },
    body: data && JSON.stringify(data),
  }), env, { waitUntil: (promise) => promise.catch(() => {}) });
  const base = '/api/sites/moka-coffee';
  const fields = [['site', 'name'], ['site', 'description'], ['categories', 'Кофе'], ['items', 'demo-item-0', 'name'],
    ['items', 'demo-item-6', 'name'], ['site', 'wifi_password']];
  assert.equal((await request(base + '/languages/translate', 'POST', { language: 'en', fields })).status, 503);

  env.YANDEX_TRANSLATE_API_KEY = 'mock-key';
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://translate.api.cloud.yandex.net/translate/v2/translate');
    assert.equal(options.headers.Authorization, 'Api-Key mock-key');
    const data = JSON.parse(options.body);
    assert.deepEqual([data.sourceLanguageCode, data.targetLanguageCode, data.format], ['ru', 'en', 'PLAIN_TEXT']);
    calls.push(data.texts);
    return Response.json({ translations: data.texts.map((text) => ({ text: 'EN: ' + text })) });
  });
  const english = { enabled: true, site: { name: 'Moka Coffee (verified)' }, categories: {}, items: {} };
  assert.equal((await request(base + '/languages/en', 'PUT', english, 1)).status, 200);
  assert.equal((await request('/api/sites/basilico/languages/translate', 'POST', { language: 'en', fields })).status, 404);
  const response = await request(base + '/languages/translate', 'POST', { language: 'en', fields });
  assert.equal(response.status, 200);
  const drafts = (await response.json()).fields;
  assert.deepEqual(drafts.map(({ path }) => path), fields.slice(1, 4));
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], ['Спешелти-кофе, теплая выпечка и место для своих.', 'Кофе', 'Капучино']);
  const before = await (await request(base, 'GET')).json();
  assert.equal(before.languages.english.site.description, undefined);
  assert.equal(before.languages.autoTranslateAvailable, true);
  english.site.description = 'Fresh coffee and pastries.';
  english.items['demo-item-0'] = { name: 'Cappuccino' };
  assert.equal((await request(base + '/languages/en', 'PUT', english, 2)).status, 200);
  const html = await (await request('/moka-coffee/catalog?lang=en&nfc=moka-demo', 'GET')).text();
  const model = JSON.parse(html.match(/id="page-data">([^<]*)<\/script>/)[1]);
  assert.match(html, /<html lang="en">/);
  assert.deepEqual(model.guestLanguages, ['ru', 'en']);
  assert.equal(model.query, '?nfc=moka-demo&lang=en');
  assert.equal(model.items.find(({ id }) => id === 'demo-item-0').name, 'Cappuccino');
  assert.equal((await request(base + '/languages/zh', 'PUT', { enabled: true, site: {}, categories: {}, items: {} }, 3)).status, 200);
  const published = await (await request(base, 'GET')).json();
  assert.equal(published.languages.enabled, true);
  assert.equal(published.languages.english.site.name, 'Moka Coffee (verified)');
});
