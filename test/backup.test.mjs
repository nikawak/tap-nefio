import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { readAssets } from '../scripts/assets.mjs';
import { createBackup } from '../scripts/backup.mjs';
import { seedDemo } from '../scripts/demo.mjs';
import { databaseBinding, openDatabase, photoBucket } from '../scripts/node-runtime.mjs';
import { createApp } from '../src/worker.js';

test('a daily backup restores a published page, catalog, and photo on an isolated copy', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'tap-backup-test-'));
  let db;
  let snapshot;
  t.after(async () => {
    snapshot?.close();
    db?.close();
    await rm(root, { recursive: true, force: true });
  });
  const data = join(root, 'data');
  const backups = join(root, 'backups');
  const photos = join(data, 'menu-photos');
  await mkdir(photos, { recursive: true });
  db = openDatabase(join(data, 'tap.sqlite'));
  db.exec('PRAGMA journal_mode=WAL');
  seedDemo(db);
  const key = '12345678-1234-1234-1234-123456789abc.png';
  const photo = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X50sAAAAASUVORK5CYII=', 'base64');
  await writeFile(join(photos, key), photo);
  db.prepare('UPDATE sites SET logo_key=? WHERE slug=?').run(key, 'moka-coffee');

  const date = new Date('2026-11-29T12:00:00Z');
  assert.equal(await createBackup(data, backups, date), '2026-11-29');
  assert.equal(await createBackup(data, backups, date), null);
  await unlink(join(photos, key));
  await assert.rejects(createBackup(data, backups, new Date('2026-11-30T12:00:00Z')), { code: 'ENOENT' });
  assert.deepEqual(await readdir(backups), ['2026-11-29']);

  const restoredFolder = join(backups, '2026-11-29');
  snapshot = openDatabase(join(restoredFolder, 'tap.sqlite'));
  const env = { DB: databaseBinding(snapshot), BUCKET: photoBucket(join(restoredFolder, 'menu-photos')) };
  const worker = createApp(readAssets());
  const request = (path) => worker.fetch(new Request('https://tap.example.test' + path, { method: 'HEAD' }), env);
  assert.equal((await request('/moka-coffee')).status, 200);
  assert.equal((await request('/moka-coffee/catalog')).status, 200);
  const response = await worker.fetch(new Request('https://tap.example.test/assets/site-photos/' + key), env);
  assert.equal(response.status, 200);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), photo);
});
