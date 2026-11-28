import { bookingsEnabled } from './features.js';

function senderSettings(env) {
  if (!bookingsEnabled(env) || env.DEMO_MODE) return null;
  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.BOOKING_EMAIL_FROM?.trim();
  try {
    const url = new URL(env.TAP_PUBLIC_ORIGIN);
    if (apiKey && from && url.protocol === 'https:' && url.href === url.origin + '/') {
      return { apiKey, from, origin: url.origin };
    }
  } catch { /* Email is optional. */ }
  return null;
}

export const bookingEmailReady = (env) => !!senderSettings(env);

async function sendBookingEmail(settings, job, slug) {
  const input = new TextEncoder().encode([job.site_id, job.booking_id, job.email].join('\n'));
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', input));
  const key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  const booking = new URL('/admin/bookings', settings.origin);
  booking.search = new URLSearchParams({ site: slug, id: job.booking_id });
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${settings.apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': `booking/${key}` },
      body: JSON.stringify({ from: settings.from, to: [job.email], subject: 'Новая заявка на столик',
        text: `Поступила новая заявка на бронирование. Откройте её в панели Nefio:\n${booking.href}` }),
    });
    if (response.ok) return { ok: true };
    const error = await response.json().catch(() => null);
    const status = response.status;
    const retry = status === 408 || status === 429 || status >= 500 || error?.name === 'concurrent_idempotent_requests';
    return { status, retry, retryAfter: Number(response.headers.get('retry-after')) || 0 };
  } catch {
    return { status: 0, retry: true, retryAfter: 0 };
  }
}

export async function deliverBookingEmails(env) {
  const settings = senderSettings(env);
  if (!settings) return;
  const db = env.DB;
  const now = () => Math.floor(Date.now() / 1000);
  await db.prepare('DELETE FROM booking_email_notifications WHERE expires_at<=?').bind(now()).run();
  for (let processed = 0; processed < 10; processed++) {
    const time = now();
    const job = await db.prepare(`UPDATE booking_email_notifications SET attempts=attempts+1, due_at=?+90
      WHERE rowid=(SELECT rowid FROM booking_email_notifications WHERE due_at<=? AND expires_at>?
        ORDER BY due_at, rowid LIMIT 1) RETURNING site_id, booking_id, email, attempts, expires_at`)
      .bind(time, time, time).first();
    if (!job) return;

    const site = await db.prepare(`SELECT s.slug FROM sites s JOIN site_admins a ON a.site_id=s.id
      WHERE s.id=? AND a.email=?`).bind(job.site_id, job.email).first();
    const result = site ? await sendBookingEmail(settings, job, site.slug) : { ok: true };
    const next = now() + Math.max(30 * 2 ** (job.attempts - 1), result.retryAfter || 0);
    const identity = [job.site_id, job.booking_id, job.email, job.attempts];
    if (result.retry && job.attempts < 5 && next < job.expires_at) {
      await db.prepare(`UPDATE booking_email_notifications SET due_at=? WHERE site_id=? AND booking_id=? AND email=? AND attempts=?`)
        .bind(next, ...identity).run();
    } else {
      await db.prepare('DELETE FROM booking_email_notifications WHERE site_id=? AND booking_id=? AND email=? AND attempts=?')
        .bind(...identity).run();
      if (!result.ok) console.warn('Could not deliver booking email', result.status);
    }
  }
}
