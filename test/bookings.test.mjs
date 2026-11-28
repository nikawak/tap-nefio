import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readAssets } from '../scripts/assets.mjs';
import { seedDemo } from '../scripts/demo.mjs';
import { databaseBinding, openDatabase } from '../scripts/node-runtime.mjs';
import { createApp, todayOffset } from '../src/worker.js';

test('only enabled published venues accept bookings, and assigned staff can process them', async (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  seedDemo(db);
  const env = { DB: databaseBinding(db), DEMO_MODE: true, BOOKINGS_ENABLED: '1' };
  const app = createApp(readAssets());
  const origin = 'https://tap.example.test';
  const site = '/api/sites/moka-coffee';
  const inbox = site + '/bookings';
  const publicEndpoint = '/api/bookings/moka-coffee';
  const data = {
    id: crypto.randomUUID(), visit_date: todayOffset(1), visit_time: '20:00',
    party_size: 3, guest_name: 'Алина', phone: '+375 (29) 000-00-01', comment: 'Стол у окна',
  };
  const fetch = (path, { method = 'GET', body, role = 'manager', originHeader = origin } = {}) =>
    app.fetch(new Request(origin + path, { method, headers: {
      Origin: originHeader, 'Content-Type': 'application/json', 'x-demo-role': role,
    }, body: body && JSON.stringify(body) }), env);
  const configure = (enabled, previous, path = inbox, role = 'manager') => fetch(path, {
    method: 'PUT', role, body: { show_booking: enabled, previous_show_booking: previous },
  });
  const submit = (body = data, options = {}) => fetch(publicEndpoint, { method: 'POST', body, ...options });
  const model = async () => JSON.parse((await (await fetch('/moka-coffee')).text()).match(/id="page-data">([^<]*)<\/script>/)[1]);

  assert.equal((await model()).site.show_booking, 0);
  assert.equal((await submit()).status, 404);
  assert.equal((await configure(true, false, '/api/sites/basilico/bookings')).status, 404);
  assert.equal((await configure(true, false)).status, 200);
  assert.equal((await model()).site.show_booking, 1);
  assert.equal((await configure(false, false)).status, 409);
  assert.equal((await submit(data, { originHeader: 'https://other.example.test' })).status, 403);
  assert.equal((await fetch(publicEndpoint + '?preview=1', { method: 'POST', body: data })).status, 403);
  assert.equal((await submit({ ...data, visit_date: todayOffset(-1) })).status, 400);
  assert.equal((await submit({ ...data, visit_date: '2031-02-29' })).status, 400);
  assert.equal((await submit({ ...data, visit_time: '24:00' })).status, 400);
  assert.equal((await submit({ ...data, party_size: 0 })).status, 400);
  assert.equal((await submit({ ...data, phone: 'без номера' })).status, 400);
  assert.equal((await submit()).status, 201);
  assert.equal((await submit()).status, 200);
  assert.equal((await configure(true, false, '/api/sites/basilico/bookings', 'owner')).status, 200);
  const other = { ...data, id: crypto.randomUUID(), guest_name: 'Другой гость' };
  assert.equal((await fetch('/api/bookings/basilico', { method: 'POST', body: other })).status, 201);
  assert.deepEqual((await (await fetch('/api/bookings')).json()).bookings.map(({ id, site_slug }) => [id, site_slug]), [[data.id, 'moka-coffee']]);
  assert.deepEqual((await (await fetch('/api/bookings?site=basilico')).json()).bookings, []);
  assert.deepEqual((await (await fetch('/api/bookings?site=basilico', { role: 'owner' })).json()).bookings.map(({ id }) => id), [other.id]);
  const summary = async (role = 'manager') => (await fetch('/api/bookings/summary', { role })).json();
  const managerSummary = await summary();
  assert.equal(managerSummary.pending, 1);
  assert.ok(managerSummary.latest.endsWith('/' + data.id));
  assert.equal((await summary('owner')).pending, 2);
  assert.equal((await fetch('/admin/sites/moka-coffee/bookings')).headers.get('Location'), '/admin/bookings?site=moka-coffee');
  assert.ok(!JSON.stringify(await model()).includes(data.guest_name));
  assert.equal((await fetch('/api/sites/basilico/bookings')).status, 404);
  assert.deepEqual((await (await fetch(inbox + '?status=pending')).json()).bookings.map(({ id, phone }) => [id, phone]),
    [[data.id, '+375290000001']]);

  const update = (status, path = inbox, role = 'manager') => fetch(path + '/' + data.id, { method: 'PUT', body: { status }, role });
  assert.equal((await update('confirmed', '/api/sites/basilico/bookings', 'owner')).status, 404);
  assert.equal((await update(['confirmed'])).status, 400);
  assert.equal((await update('cancelled')).status, 409);
  assert.equal((await update('confirmed')).status, 200);
  assert.equal((await update('confirmed')).status, 200);
  assert.equal((await update('declined')).status, 409);
  assert.deepEqual((await (await fetch(inbox + '?status=pending')).json()).bookings, []);
  assert.deepEqual(await summary(), { pending: 0, latest: null });
  assert.equal((await summary('owner')).pending, 1);

  assert.equal((await configure(false, true)).status, 200);
  assert.equal((await model()).site.show_booking, 0);
  assert.equal((await submit({ ...data, id: crypto.randomUUID() })).status, 404);
  assert.equal((await update('cancelled')).status, 200);
  assert.equal((await (await fetch(inbox, { role: 'owner' })).json()).bookings[0].status, 'cancelled');

  assert.equal((await configure(true, false)).status, 200);
  db.prepare("UPDATE sites SET status='draft' WHERE slug='moka-coffee'").run();
  assert.equal((await submit({ ...data, id: crypto.randomUUID() })).status, 404);
});

test('bookings are hidden and inaccessible by default while existing configuration and requests are retained', async (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  seedDemo(db);
  db.prepare("UPDATE sites SET show_booking=1, guest_order='[\"menu\",\"booking\",\"hours\"]' WHERE id='moka'").run();
  const env = { DB: databaseBinding(db), DEMO_MODE: true };
  const app = createApp(readAssets());
  const origin = 'https://tap.example.test';
  const detail = '/api/sites/moka-coffee';
  const submitPath = '/api/bookings/moka-coffee';
  const request = (path, method = 'GET', body, version) => app.fetch(new Request(origin + path, {
    method, body: body && JSON.stringify(body), headers: {
      Origin: origin, 'Content-Type': 'application/json', 'x-demo-role': 'manager',
      ...(version && { 'If-Match': `"${version}"` }),
    },
  }), env);
  const booking = { id: crypto.randomUUID(), visit_date: todayOffset(1), visit_time: '20:00',
    party_size: 2, guest_name: 'Алина', phone: '+375290000001' };
  const model = async () => JSON.parse((await (await request('/moka-coffee')).text()).match(/id="page-data">([^<]*)<\/script>/)[1]);

  assert.equal((await (await request('/api/session')).json()).bookingsEnabled, false);
  assert.equal((await request(submitPath, 'POST', booking)).status, 404);
  env.BOOKINGS_ENABLED = '1';
  assert.equal((await model()).site.show_booking, 1);
  assert.equal((await request(submitPath, 'POST', booking)).status, 201);
  const original = (await (await request(detail)).json()).site;
  assert.match(await (await request('/about')).text(), /Принимайте заявки на столик/);

  delete env.BOOKINGS_ENABLED;
  assert.equal((await model()).site.show_booking, undefined);
  assert.equal((await model()).bookingTelegramAvailable, undefined);
  const paused = (await (await request(detail)).json()).site;
  assert.equal(paused.show_booking, undefined);
  assert.ok(!paused.guest_order.includes('booking'));
  const reportSite = (await (await request('/api/overview')).json()).sites.find(({ slug }) => slug === 'moka-coffee');
  assert.equal(reportSite.show_booking, undefined);
  assert.ok(!reportSite.guest_order.includes('booking'));
  const about = await (await request('/about')).text();
  assert.match(about, /Онлайн-запись/);
  assert.doesNotMatch(about, /бронирован|столик/i);
  for (const path of ['/api/bookings', '/api/bookings/summary', detail + '/bookings']) {
    assert.equal((await request(path)).status, 404);
  }
  assert.equal((await request(detail + '/bookings', 'PUT', { show_booking: false })).status, 404);
  assert.equal((await request(detail + '/bookings/' + booking.id, 'PUT', { status: 'confirmed' })).status, 404);
  for (const path of ['/admin/bookings', '/admin/sites/moka-coffee/bookings']) {
    assert.equal((await request(path)).headers.get('Location'), '/admin');
  }
  assert.equal((await request(detail + '/guest', 'PUT', { guest_order: [...paused.guest_order].reverse() }, paused.guest_version)).status, 200);

  env.BOOKINGS_ENABLED = '1';
  const restored = (await (await request(detail)).json()).site;
  assert.equal(restored.show_booking, 1);
  assert.equal(restored.guest_order.indexOf('booking'), original.guest_order.indexOf('booking'));
  assert.deepEqual((await (await request(detail + '/bookings')).json()).bookings.map(({ id, status }) => [id, status]), [[booking.id, 'pending']]);
});
