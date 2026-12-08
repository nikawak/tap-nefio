import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readAssets } from '../scripts/assets.mjs';
import { databaseBinding, openDatabase } from '../scripts/node-runtime.mjs';
import { createApp } from '../src/worker.js';

test('HARAT’S shareable demo uses verified pub destinations without changing existing sites', async (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  const migration = readFileSync(new URL('../drizzle/0034_harats_demo.sql', import.meta.url), 'utf8');
  db.exec(migration);
  assert.equal(db.prepare("SELECT count(*) AS n FROM sites WHERE slug='harats'").get().n, 0);
  db.exec(`INSERT INTO sites (id, slug, name, type, theme, status, nfc_key, created_at)
    VALUES ('existing-demo', 'coffe1', 'Кофе 01', 'Кофейня', 'coffee', 'live', 'local-coffee', '2026-12-08');`);
  db.exec(migration);
  db.exec(migration);
  assert.equal(db.prepare("SELECT count(*) AS n FROM sites WHERE slug='harats'").get().n, 1);
  const env = { DB: databaseBinding(db) };
  const app = createApp(readAssets());
  const get = (path) => app.fetch(new Request('https://nefio.site' + path), env,
    { waitUntil: (promise) => promise.catch(() => {}) });
  const response = await get('/harats');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-robots-tag'), 'noindex');
  const body = await response.text();
  const model = JSON.parse(body.match(/id="page-data">([^<]*)<\/script>/)[1]);
  assert.equal(model.site.name, 'HARAT’S Pub');
  assert.match(model.site.description, /Демо от NEFIO/);
  assert.equal(model.site.appointment_url, 'tel:+375447625546');
  assert.equal(model.site.appointment_label, 'Забронировать столик по телефону');
  assert.equal(model.site.website_url, 'https://grodno.harats.com/grodno/');
  assert.equal(model.site.instagram_label, 'Афиша в Instagram');
  assert.match(model.site.reviews_url, /232051093122\/reviews\/$/);
  assert.match(model.site.directions_url, /232051093122\/$/);
  assert.equal(model.site.cover_url, '/assets/harats/cover.svg');
  assert.equal((await get(model.site.cover_url)).headers.get('content-type'), 'image/svg+xml');
  assert.equal((await get('/harats/catalog')).headers.get('location'), 'https://grodno.harats.com/grodno/menu/');
  assert.equal((await get('/harats/go/instagram')).headers.get('location'), 'https://www.instagram.com/haratsgrodno/');
  assert.equal((await get('/coffe1')).headers.get('x-robots-tag'), null);
});
