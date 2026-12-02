import { constants } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readdir, rename, rm, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const backupDay = /^\d{4}-\d{2}-\d{2}$/;
const backupStage = /^\.pending-[A-Za-z0-9]+$/;
const photoKey = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.(jpg|png|webp)$/;
const documentKey = /^private-doc-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const dayMs = 86400000;
const retention = 7;
const statIfPresent = (path) => stat(path).catch((error) => {
  if (error.code !== 'ENOENT') throw error;
  return null;
});

async function retainBackups(folder, now) {
  const entries = (await readdir(folder, { withFileTypes: true })).filter((entry) => entry.isDirectory());
  const days = entries.map(({ name }) => name).filter((name) => backupDay.test(name)).sort();
  for (const name of days.slice(0, Math.max(0, days.length - retention))) {
    await rm(join(folder, name), { recursive: true, force: true });
  }
  for (const { name } of entries.filter(({ name }) => backupStage.test(name))) {
    const path = join(folder, name);
    const info = await statIfPresent(path);
    if (info && info.mtimeMs < now.getTime() - 2 * dayMs) await rm(path, { recursive: true, force: true });
  }
}

function snapshotFiles(databasePath, snapshotPath) {
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    database.exec('PRAGMA busy_timeout=5000');
    database.prepare('VACUUM INTO ?').run(snapshotPath);
  } finally {
    database.close();
  }

  const snapshot = new DatabaseSync(snapshotPath, { readOnly: true });
  try {
    if (snapshot.prepare('PRAGMA quick_check').get()?.quick_check !== 'ok') throw new Error('Invalid SQLite snapshot.');
    const photos = snapshot.prepare(`SELECT photo_key AS key FROM items WHERE photo_key IS NOT NULL AND photo_key <> ''
      UNION SELECT logo_key FROM sites WHERE logo_key IS NOT NULL AND logo_key <> ''
      UNION SELECT cover_key FROM sites WHERE cover_key IS NOT NULL AND cover_key <> ''`).all().map(({ key }) => key);
    if (photos.some((key) => !photoKey.test(key))) throw new Error('Invalid photo key in snapshot.');
    const documents = snapshot.prepare("SELECT 1 FROM sqlite_schema WHERE name='doc_template_versions'").get()
      ? snapshot.prepare(`SELECT file_key AS key FROM doc_template_versions UNION SELECT file_key FROM doc_versions UNION SELECT file_key FROM doc_version_pdfs
        UNION SELECT file_key FROM doc_signed_files UNION SELECT receipt_file FROM doc_payments WHERE receipt_file IS NOT NULL`).all().map(({ key }) => key)
      : [];
    if (documents.some((key) => !documentKey.test(key))) throw new Error('Invalid document key in snapshot.');
    return [...photos, ...documents];
  } finally {
    snapshot.close();
  }
}

export async function createBackup(dataDir, backupDir, now = new Date()) {
  const folder = resolve(backupDir);
  const day = now.toISOString().slice(0, 10);
  const output = join(folder, day);
  await mkdir(folder, { recursive: true, mode: 0o700 });
  if (await statIfPresent(output)) return null;

  const stage = await mkdtemp(join(folder, '.pending-'));
  try {
    const photos = join(stage, 'menu-photos');
    const keys = snapshotFiles(join(dataDir, 'tap.sqlite'), join(stage, 'tap.sqlite'));
    await mkdir(photos, { mode: 0o700 });
    for (const key of keys) await copyFile(join(dataDir, 'menu-photos', key), join(photos, key), constants.COPYFILE_FICLONE);
    try {
      await rename(stage, output);
    } catch (error) {
      if (['EEXIST', 'ENOTEMPTY', 'EPERM'].includes(error.code) && await statIfPresent(output)) return null;
      throw error;
    }
    await retainBackups(folder, now);
    return day;
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}

export function startBackups(dataDir, backupDir) {
  let running;
  const run = () => {
    if (running) return;
    try {
      running = new Worker(new URL(import.meta.url), { workerData: { tapBackup: true, dataDir, backupDir } });
    } catch {
      console.error('Nefio backup worker could not start. The server will retry.');
      return;
    }
    running.on('message', (day) => console.log(`Nefio backup completed: ${day}`));
    running.on('error', () => console.error('Nefio backup worker failed.'));
    running.on('exit', (code) => {
      running = null;
      if (code !== 0) console.error('Nefio backup failed. The server will retry.');
    });
  };
  setInterval(run, 30 * 60000).unref();
  run();
}

if (!isMainThread && workerData?.tapBackup) {
  try {
    const day = await createBackup(workerData.dataDir, workerData.backupDir);
    if (day) parentPort.postMessage(day);
  } catch {
    process.exitCode = 1;
  }
}
