import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readAssets } from '../scripts/assets.mjs';
import { databaseBinding, openDatabase } from '../scripts/node-runtime.mjs';
import { createApp } from '../src/worker.js';

test('UNIKA demo is publicly shareable but not indexable and uses salon links', async (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  db.exec(`INSERT INTO sites (id, slug, name, type, theme, status, nfc_key, created_at)
    VALUES ('existing-demo', 'coffe1', 'Кофе 01', 'Кофейня', 'coffee', 'live', 'local-coffee', '2026-12-07');`);
  const migration = readFileSync(new URL('../drizzle/0033_unika_demo.sql', import.meta.url), 'utf8');
  db.exec(migration);
  db.exec(migration);
  const env = { DB: databaseBinding(db) };
  const app = createApp(readAssets());
  const get = (path) => app.fetch(new Request('https://nefio.site' + path), env,
    { waitUntil: (promise) => promise.catch(() => {}) });
  const response = await get('/unika');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-robots-tag'), 'noindex');
  const body = await response.text();
  const model = JSON.parse(body.match(/id="page-data">([^<]*)<\/script>/)[1]);
  assert.equal(model.site.name, 'UNIKA');
  assert.match(model.site.description, /Демо-страница NEFIO/);
  assert.equal(model.site.appointment_url, 'https://b1828416.yclients.ru/');
  assert.equal(model.site.appointment_label, 'Записаться');
  assert.equal(model.site.website_url, 'https://unika.by/');
  assert.equal(model.site.catalog_label, 'services');
  assert.equal(model.externalCatalogRedirect, true);
  assert.deepEqual(model.site.guest_order.slice(1, 4), ['appointment', 'menu', 'website']);
  assert.equal((await get('/unika/catalog')).headers.get('location'), 'https://unika.by/services');
  assert.equal((await get('/unika/go/telegram')).headers.get('location'), 'https://t.me/unikahrodno');
  assert.equal((await get('/unika/go/instagram')).headers.get('location'), 'https://www.instagram.com/unika_grodno/');
});
