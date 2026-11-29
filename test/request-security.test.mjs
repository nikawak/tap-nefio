import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { test } from 'node:test';
import { readAssets } from '../scripts/assets.mjs';
import { seedDemo } from '../scripts/demo.mjs';
import { databaseBinding, openDatabase } from '../scripts/node-runtime.mjs';
import { createApp, todayOffset } from '../src/worker.js';

const origin = 'https://tap.example.test';
const venue = 'moka-coffee';
const pageData = async (response) => JSON.parse((await response.text()).match(/id="page-data">([^<]*)<\/script>/)[1]);

function fixture(t) {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  seedDemo(db);
  const env = { DB: databaseBinding(db), DEMO_MODE: true, BOOKINGS_ENABLED: '1' };
  const app = createApp(readAssets());
  const request = (path, { method = 'GET', data, requestOrigin = origin, contentType = 'application/json' } = {}) => {
    const headers = { origin: requestOrigin, 'content-type': contentType };
    const body = data === undefined || typeof data === 'string' ? data : JSON.stringify(data);
    return app.fetch(new Request(origin + path, { method, headers, body }), env);
  };
  return { db, env, request };
}

test('guest HTML exposes only fields needed by each view', async (t) => {
  const { db, request } = fixture(t);
  db.exec(`ALTER TABLE sites ADD COLUMN internal_note TEXT DEFAULT 'Internal data';
    UPDATE sites SET name='Coffee & <Friends>', show_wifi=1, wifi_password='Guest access', show_website=0,
    website_url='https://private.example.test/', hidden_links='["instagram_url"]',
    telegram_url='mailto:hello@example.test', instagram_url='https://instagram.com/example' WHERE id='moka';`);
  const home = await request('/' + venue);
  const markup = await home.clone().text();
  const { site } = await pageData(home);
  assert.match(markup, /<title>Coffee &amp; &lt;Friends&gt;<\/title>/);
  assert.equal(site.name, 'Coffee & <Friends>');
  assert.equal(site.wifi_password, 'Guest access');
  assert.equal(site.telegram_url, '');
  for (const field of ['id', 'created_at', 'internal_note', 'nfc_key', 'website_url', 'instagram_url', 'menu_url']) {
    assert.equal(Object.hasOwn(site, field), false, field);
  }
  assert.equal((await request(`/${venue}/go/telegram`)).status, 404);
  const catalog = await pageData(await request('/' + venue + '/catalog'));
  assert.equal(catalog.site.wifi_password, undefined);
  assert.equal((await (await request('/api/sites/' + venue)).json()).site.website_url, 'https://private.example.test/');
  assert.equal((await request('/api/session')).headers.get('cache-control'), 'no-store');
  assert.equal((await request('/api/session')).headers.get('cross-origin-resource-policy'), 'same-origin');
  assert.equal((await request('/admin')).headers.get('x-robots-tag'), 'noindex');
  assert.equal((await request('/' + venue + '?preview=1')).headers.get('x-robots-tag'), 'noindex');
});

test('guest submissions share durable budgets and saved submissions remain safe to retry', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-29T09:04:00Z') });
  const { db, request } = fixture(t);
  db.exec("UPDATE sites SET show_reviews=1, show_booking=1 WHERE slug IN ('moka-coffee', 'basilico')");
  const data = { id: crypto.randomUUID(), rating: 1, comment: 'Service feedback' };
  const submit = (data, path = '/api/feedback/' + venue, options) => request(path, { method: 'POST', data, ...options });
  assert.equal((await submit(data, undefined, { requestOrigin: 'https://other.example.test' })).status, 403);
  assert.equal((await submit(data, undefined, { contentType: 'application/json-other' })).status, 415);
  assert.equal((await submit(data, `/api/feedback/${venue}?preview=1`)).status, 403);
  assert.equal(db.prepare('SELECT count(*) AS total FROM request_budgets').get().total, 0);

  const jobs = [data, ...Array.from({ length: 20 }, () => ({ ...data, id: crypto.randomUUID() }))];
  const responses = await Promise.all(jobs.map((entry) => submit(entry)));
  assert.equal(responses.filter(({ status }) => status === 201).length, 20);
  const rejected = responses.find(({ status }) => status === 429);
  assert.ok(Number(rejected?.headers.get('retry-after')) > 0);
  const saved = jobs[responses.findIndex(({ status }) => status === 201)];
  assert.equal((await submit(saved)).status, 201);
  assert.equal(db.prepare("SELECT COUNT(*) AS total FROM site_feedback WHERE site_id='moka'").get().total, 20);
  assert.equal((await submit(data, '/api/feedback/basilico')).status, 201);

  const form = { id: crypto.randomUUID(), visit_date: todayOffset(1), visit_time: '20:00', party_size: 2,
    guest_name: 'Guest', phone: '+375291234567' };
  const book = (data) => request('/api/bookings/' + venue, { method: 'POST', data });
  assert.equal((await book(form)).status, 201);
  db.exec("UPDATE request_budgets SET used=20 WHERE kind='booking' AND scope='moka'");
  assert.equal((await book({ ...form, id: crypto.randomUUID() })).status, 429);
  assert.equal((await book(form)).status, 200);

  db.exec("UPDATE request_budgets SET window_start=window_start-600 WHERE kind='feedback' AND scope='moka'");
  assert.equal((await submit({ ...data, id: crypto.randomUUID() })).status, 201);
});

test('checkout budget blocks new provider calls and preserves a completed checkout retry', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-29T09:04:00Z') });
  const { db, env, request } = fixture(t);
  env.TIP_ENCRYPTION_KEY = 'A'.repeat(43);
  const { publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const settings = await request(`/api/sites/${venue}/tips`, { method: 'PUT', data: { links: {}, checkout: {
    enabled: true, test: true, shop_id: '100', recipient: 'Venue', secret: 'fixture-secret',
    public_key: publicKey.export({ type: 'spki', format: 'pem' }),
  } } });
  assert.equal(settings.status, 200);
  const checkout = `/${venue}/tips/bepaid`;
  const nextIntent = async () => (await pageData(await request(checkout))).intent;
  const submit = (intent) => request(checkout, { method: 'POST', contentType: 'application/x-www-form-urlencoded',
    data: new URLSearchParams({ amount: '5', intent }).toString() });
  const destination = 'https://checkout.bepaid.by/v2/checkout?token=fixture';
  const provider = t.mock.method(globalThis, 'fetch', async () => Response.json({ checkout: { token: 'fixture', redirect_url: destination } }));
  const intent = await nextIntent();
  assert.equal((await submit(intent)).headers.get('location'), destination);
  db.exec("UPDATE request_budgets SET used=20 WHERE kind='checkout'");
  const rejected = await submit(await nextIntent());
  assert.equal(rejected.status, 429);
  assert.ok(Number(rejected.headers.get('retry-after')) > 0);
  assert.equal((await submit(intent)).headers.get('location'), destination);
  assert.equal(provider.mock.callCount(), 1);
});
