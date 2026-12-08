import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readAssets } from '../scripts/assets.mjs';
import { databaseBinding, openDatabase } from '../scripts/node-runtime.mjs';
import { createApp } from '../src/worker.js';

test('Demo cleanup removes seeded sites and lets the owner recreate both addresses', async (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  const sql = (tag) => readFileSync(new URL('../drizzle/' + tag + '.sql', import.meta.url), 'utf8');
  const insert = db.prepare(`INSERT INTO sites (id,slug,name,type,theme,status,nfc_key,created_at)
    VALUES (?,?,?,'Кафе','coffee','live',?,'2026-12-08')`);
  insert.run('existing-coffee', 'coffe1', 'Кофе 01', 'existing-nfc');
  db.exec(sql('0033_unika_demo'));
  db.exec(sql('0034_harats_demo'));
  const env = { DB: databaseBinding(db) };
  const assets = readAssets();
  assert.equal(assets['harats/cover.svg'], undefined);
  const app = createApp(assets);
  const get = (path) => app.fetch(new Request('https://nefio.site' + path), env,
    { waitUntil: (promise) => promise.catch(() => {}) });
  const targets = ['/harats', '/unika'];
  for (const path of targets) assert.equal((await get(path)).status, 200);
  const migration = sql('0035_remove_prospect_demos');
  db.exec(migration);
  for (const path of targets) {
    for (const suffix of ['', '/catalog', '/go/instagram']) {
      assert.equal((await get(path + suffix)).status, 404);
    }
    const slug = path.slice(1);
    insert.run('owner-' + slug, slug, 'Новая страница ' + slug, 'nfc-' + slug);
  }
  db.exec(migration);
  for (const path of ['/coffe1', ...targets]) assert.equal((await get(path)).status, 200);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});
