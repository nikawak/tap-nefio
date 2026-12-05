import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createApp } from '../src/worker.js';
import { deliverTelegramNotifications, telegramNotificationsReady } from '../src/telegram-notifications.js';
import { bookingEmailReady, deliverBookingEmails } from '../src/booking-email.js';
import { readAssets } from './assets.mjs';
import { startBackups } from './backup.mjs';
import { databaseBinding, nodeServer, openDatabase, photoBucket } from './node-runtime.mjs';
import { makeDocumentPdf } from './document-pdf.mjs';
import { documentKey } from './document-key.mjs';

const {
  TAP_PUBLIC_ORIGIN, TAP_DATA_DIR, TAP_BACKUP_DIR, OWNER_EMAIL, OWNER_SECOND_EMAIL, OWNER_PHONE, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, TIP_ENCRYPTION_KEY,
  TELEGRAM_CLIENT_ID, TELEGRAM_CLIENT_SECRET, PHONE_CODE_SECRET, MESSAGGIO_LOGIN, MESSAGGIO_SMS_SENDER, MESSAGGIO_VIBER_SENDER,
  TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_USERNAME, TELEGRAM_WEBHOOK_SECRET, RESEND_API_KEY, BOOKING_EMAIL_FROM, BOOKINGS_ENABLED,
  DOCUMENT_ENCRYPTION_KEY, DOCUMENT_SOFFICE, YANDEX_TRANSLATE_API_KEY,
} = process.env;
if (!TAP_PUBLIC_ORIGIN?.trim() || !TAP_DATA_DIR?.trim()) {
  throw new Error('Set TAP_PUBLIC_ORIGIN and TAP_DATA_DIR.');
}
const googleConfigured = GOOGLE_CLIENT_ID?.trim() || GOOGLE_CLIENT_SECRET?.trim();
if (googleConfigured && ![OWNER_EMAIL, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET].every((value) => value?.trim())) {
  throw new Error('Google sign-in requires OWNER_EMAIL, GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.');
}
const publicUrl = new URL(TAP_PUBLIC_ORIGIN);
if (publicUrl.protocol !== 'https:' || publicUrl.href !== publicUrl.origin + '/') {
  throw new Error('TAP_PUBLIC_ORIGIN must be an HTTPS origin without a path.');
}

const folder = resolve(TAP_DATA_DIR);
const photos = resolve(folder, 'menu-photos');
process.umask(0o077);
mkdirSync(photos, { recursive: true, mode: 0o700 });
const db = openDatabase(resolve(folder, 'tap.sqlite'));
db.exec('PRAGMA journal_mode=WAL;');
const env = {
  DB: databaseBinding(db), BUCKET: photoBucket(photos), SELF_HOSTED: true, YANDEX_TRANSLATE_API_KEY,
  OWNER_EMAIL, OWNER_SECOND_EMAIL, OWNER_PHONE, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, TIP_ENCRYPTION_KEY,
  DOCUMENT_ENCRYPTION_KEY: documentKey(resolve(folder, 'documents.key'), DOCUMENT_ENCRYPTION_KEY, TIP_ENCRYPTION_KEY),
  DOCUMENT_PDF: await makeDocumentPdf(DOCUMENT_SOFFICE),
  TELEGRAM_CLIENT_ID, TELEGRAM_CLIENT_SECRET, PHONE_CODE_SECRET, MESSAGGIO_LOGIN, MESSAGGIO_SMS_SENDER, MESSAGGIO_VIBER_SENDER,
  TAP_PUBLIC_ORIGIN: publicUrl.origin, TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_USERNAME, TELEGRAM_WEBHOOK_SECRET, RESEND_API_KEY, BOOKING_EMAIL_FROM, BOOKINGS_ENABLED,
};
if (telegramNotificationsReady(env) || bookingEmailReady(env)) {
  let processing;
  const poll = () => {
    processing ??= Promise.all([
      deliverTelegramNotifications(env).catch(() => console.error('Could not process the Telegram notification queue')),
      deliverBookingEmails(env).catch(() => console.error('Could not process the booking email queue')),
    ])
      .finally(() => { processing = null; });
  };
  setInterval(poll, 20000).unref();
  poll();
}
const app = createApp(readAssets());
const port = Number(process.env.PORT || 4173);
nodeServer(() => app, env, () => publicUrl.origin)
  .listen(port, '127.0.0.1', () => {
    console.log('Nefio: http://127.0.0.1:' + port);
    startBackups(folder, TAP_BACKUP_DIR?.trim() || resolve(folder, 'backups'));
  });
