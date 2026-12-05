import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/worker.js';
import { readAssets } from './assets.mjs';
import { seedDemo } from './demo.mjs';
import { databaseBinding, nodeServer, openDatabase, photoBucket } from './node-runtime.mjs';
import { makeDocumentPdf } from './document-pdf.mjs';
import { documentKey } from './document-key.mjs';

const folder = new URL('../.data/', import.meta.url);
const photosFolder = new URL('menu-photos/', folder);
const memoryOnly = process.env.TAP_TEST_MEMORY === '1';
mkdirSync(folder, { recursive: true });
if (!memoryOnly) mkdirSync(photosFolder, { recursive: true });
const db = openDatabase(memoryOnly ? ':memory:' : new URL('demo.sqlite', folder), { legacyDemo: true });
seedDemo(db);

const env = {
  DB: databaseBinding(db), BUCKET: photoBucket(memoryOnly ? null : fileURLToPath(photosFolder)),
  YANDEX_TRANSLATE_API_KEY: process.env.YANDEX_TRANSLATE_API_KEY,
  DEMO_MODE: true, TIP_ENCRYPTION_KEY: process.env.TIP_ENCRYPTION_KEY, BOOKINGS_ENABLED: process.env.BOOKINGS_ENABLED,
  DOCUMENT_ENCRYPTION_KEY: documentKey(memoryOnly ? null : new URL('demo-documents.key', folder), process.env.DOCUMENT_ENCRYPTION_KEY),
  DOCUMENT_PDF: await makeDocumentPdf(process.env.DOCUMENT_SOFFICE),
};
const port = Number(process.env.PORT || 4173);
nodeServer(() => createApp(readAssets()), env, (request) => 'http://' + request.headers.host)
  .listen(port, '127.0.0.1', () => console.log('Local: http://127.0.0.1:' + port));
