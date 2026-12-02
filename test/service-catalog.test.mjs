import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { readAssets } from '../scripts/assets.mjs';
import { seedDemo } from '../scripts/demo.mjs';
import { databaseBinding, openDatabase } from '../scripts/node-runtime.mjs';
import { createApp } from '../src/worker.js';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const origin = 'https://tap.example.test';

function client(db, role = 'manager') {
  const env = { DB: databaseBinding(db), DEMO_MODE: true };
  const app = createApp(readAssets());
  return (path, method = 'GET', body, version) => app.fetch(new Request(origin + path, {
    method, headers: { Origin: origin, 'Content-Type': 'application/json', 'x-demo-role': role,
      ...(version === undefined ? {} : { 'If-Match': '"' + version + '"' }) },
    body: body && JSON.stringify(body),
  }), env);
}

const model = async (response) => JSON.parse((await response.text()).match(/id="page-data">([^<]*)<\/script>/)[1]);

test('the unified catalog has one item list, label, import and set of settings', async (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  seedDemo(db);
  const request = client(db);
  const base = '/api/sites/moka-coffee';
  const readCatalog = async () => (await request(base)).json();
  const initial = await readCatalog();
  const batch = JSON.parse(read('public/service-template.json'));
  assert.equal(initial.site.catalog_label, 'menu');
  assert.equal((await request('/api/sites/basilico/services/import', 'POST', batch)).status, 404);
  assert.equal((await request(base + '/services/import', 'POST', batch)).status, 201);
  assert.deepEqual(await (await request(base + '/services/import', 'POST', batch)).json(), { added: 0, skipped: 1 });
  assert.deepEqual(await (await request(base + '/items/import', 'POST', batch)).json(), { added: 0, skipped: 1 });
  const unified = await readCatalog();
  assert.equal(unified.items.length, initial.items.length + 1);
  assert.deepEqual((await (await request(base + '?catalog=services')).json()).items, unified.items);
  const setup = { menu_url: '', show_menu: true, previous_url: '', previous_show_menu: false, previous_catalog_label: 'menu' };
  assert.equal((await request(base + '/items/link', 'PUT', { ...setup, catalog_label: 'other' })).status, 400);
  assert.equal((await request(base + '/items/link', 'PUT', { ...setup, catalog_label: 'services' })).status, 200);
  assert.equal((await request(base + '/items/link', 'PUT', { ...setup, catalog_label: 'menu' })).status, 412);
  const home = await model(await request('/moka-coffee'));
  assert.equal(home.site.catalog_label, 'services');
  assert.equal(home.site.show_menu, 1);
  assert.equal((await model(await request('/moka-coffee/catalog'))).view, 'catalog');
  for (const path of ['services', 'menu']) {
    assert.equal((await request('/moka-coffee/' + path + '?nfc=moka-demo')).headers.get('Location'), '/moka-coffee/catalog?nfc=moka-demo');
  }
  const external = 'https://catalog.example.test/services';
  assert.equal((await request(base + '/services/link', 'PUT', { services_url: external, previous_url: '', previous_show_services: true })).status, 200);
  assert.equal((await request('/moka-coffee/services')).headers.get('Location'), external);
  assert.equal((await request('/moka-coffee/catalog')).headers.get('Location'), external);
});

test('guest tile choices can be saved independently of order and social display', async (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  seedDemo(db);
  const request = client(db);
  const base = '/api/sites/moka-coffee';
  const { site } = await (await request(base)).json();
  const save = (data, version = site.guest_version) => request(base + '/guest', 'PUT', data, version);
  assert.equal((await save({ guest_block_styles: { vk: 'tile' } })).status, 400);
  assert.equal((await save({ guest_block_styles: { wifi: 'wide' } })).status, 400);
  assert.equal((await save({ guest_block_styles: { menu: 'row', wifi: 'tile' } })).status, 200);
  assert.equal((await save({ guest_block_styles: { tips: 'row' } })).status, 409);
  assert.equal((await save({ guest_block_styles: { feedback: 'tile' }, guest_social_style: 'buttons' }, site.guest_version + 1)).status, 200);
  const home = await model(await request('/moka-coffee'));
  assert.deepEqual(home.site.guest_block_styles, { menu: 'row', wifi: 'tile', feedback: 'tile' });
  assert.deepEqual(home.site.guest_order, site.guest_order);
  assert.equal(home.site.guest_social_style, 'buttons');
});

test('merging existing catalogs preserves data, saved order, external links and NFC aliases', async (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const migrations = JSON.parse(read('drizzle/meta/_journal.json')).entries;
  const index = migrations.findIndex(({ tag }) => tag === '0023_catalog_settings');
  assert.ok(index > 0);
  for (const { tag } of migrations.slice(0, index)) db.exec(read('drizzle/' + tag + '.sql'));
  seedDemo(db);
  db.exec(`UPDATE sites SET status='live', show_services=1, legacy_services=1, guest_order='["services","wifi"]' WHERE id='forma';
    UPDATE items SET catalog='services' WHERE site_id='forma';
    UPDATE sites SET show_menu=1, show_services=1, guest_order='["wifi","menu","offer","services","telegram"]',
      menu_url='https://menu.example.test/list', services_url='https://services.example.test/list' WHERE id='moka';
    INSERT INTO items (id, site_id, catalog, name, category, price, available, created_at, sort_order, photo_key)
      VALUES ('other-item', 'moka', 'services', 'Услуга с фото', 'Уход', 2500, 0, '2026-11-01', 1, 'c297d66a-d0c7-4f7b-92f0-b887ac8d504d.png');`);
  for (const { tag } of migrations.slice(index)) db.exec(read('drizzle/' + tag + '.sql'));
  const request = client(db, 'owner');
  const { site, items } = await (await request('/api/sites/forma-studio')).json();
  assert.equal(site.show_menu, 1);
  assert.equal(site.catalog_label, 'services');
  assert.equal(site.guest_order.find((block) => block !== 'offer'), 'menu');
  assert.deepEqual(items.map(({ name }) => name), ['Стрижка и укладка']);
  assert.equal((await request('/forma-studio/menu?nfc=forma-demo')).headers.get('Location'), '/forma-studio/catalog?nfc=forma-demo');
  assert.equal((await model(await request('/forma-studio/catalog?nfc=forma-demo'))).query, '?nfc=forma-demo');
  const merged = await (await request('/api/sites/moka-coffee')).json();
  assert.deepEqual(merged.site.guest_order.slice(0, 4), ['wifi', 'menu', 'offer', 'telegram']);
  assert.equal(merged.items.at(-1).name, 'Услуга с фото');
  assert.equal(merged.items.at(-1).price, 2500);
  assert.match(merged.items.at(-1).photo_url, /c297d66a-d0c7-4f7b-92f0-b887ac8d504d/);
  const publicPage = await model(await request('/moka-coffee/catalog'));
  assert.deepEqual(publicPage.catalogLinks, ['https://menu.example.test/list', 'https://services.example.test/list']);
  assert.ok(!publicPage.items.some(({ id }) => id === 'other-item'));
});

test('the barbershop demo ships with a published service catalog next to the existing coffee demo', async (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  const request = client(db, 'owner');
  assert.equal((await request('/barbershop')).status, 404);
  db.exec(`INSERT INTO sites (id, slug, name, type, theme, status, nfc_key, created_at)
    VALUES ('coffee-demo', 'coffe1', 'Кофе 01', 'Кофейня', 'coffee', 'live', 'coffee-demo', '2026-01-01')`);
  const migration = read('drizzle/0017_barbershop_demo.sql');
  db.exec(migration);

  db.exec(read('drizzle/0022_venue_demos.sql'));
  db.exec(read('drizzle/0024_merge_catalogs.sql'));
  const home = await model(await request('/barbershop'));
  assert.equal(home.site.name, 'Контур');
  assert.equal(home.site.catalog_label, 'services');
  assert.equal(home.site.show_hours, 1);
  assert.equal(home.site.show_menu, 1);
  const services = await model(await request('/barbershop/catalog'));
  assert.equal(services.view, 'catalog');
  assert.equal(services.items.length, 12);
  assert.deepEqual([...new Set(services.items.map(({ category }) => category))], ['Стрижки', 'Борода', 'Комплексы', 'Уход']);
  assert.equal(services.site.currency, 'BYN');
  assert.equal((await request(new URL(home.site.cover_url).pathname)).headers.get('Content-Type'), 'image/jpeg');
  assert.equal((await model(await request('/coffe1'))).site.name, 'Кофе 01');

  const kontur = await model(await request('/barbershop'));
  assert.equal(kontur.site.wifi_name, 'KONTUR_GUEST');
  assert.equal(kontur.site.show_reviews, 1);
  assert.ok(kontur.site.contact_address && kontur.site.appointment_url && kontur.site.offer_title);
  for (const [slug, theme, count] of [['barbershop', 'graphite', 12], ['orangery', 'garden', 6], ['krug', 'clay', 6]]) {
    const { site } = await model(await request('/' + slug));
    assert.equal(site.theme, theme);
    assert.equal((await request(new URL(site.logo_url).pathname)).headers.get('Content-Type'), 'image/png');
    assert.equal((await request(new URL(site.cover_url).pathname)).headers.get('Content-Type'), 'image/jpeg');
    assert.equal((await model(await request('/' + slug + '/catalog'))).items.length, count);
  }

  db.prepare('UPDATE items SET price=? WHERE id=?').run(5200, services.items[0].id);
  db.exec(migration);
  const updated = await model(await request('/barbershop/catalog'));
  assert.equal(updated.items.length, 12);
  assert.equal(updated.items[0].price, 5200);
});

test('guest contacts and appointment links appear independently and older editor requests preserve them', async (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  seedDemo(db);
  const request = client(db, 'owner');
  const { site } = await (await request('/api/sites/moka-coffee')).json();
  const fields = { ...site, contact_address: 'г. Минск, Тестовая улица, 1 <этаж 2>', contact_phone: '+375 (29) 000-00-01',
    directions_url: 'https://maps.example.test/venue', appointment_url: 'https://booking.example.test/venue' };
  assert.equal((await request('/api/sites/moka-coffee', 'PUT', { ...fields, appointment_url: 'javascript:alert(1)' })).status, 400);
  assert.equal((await request('/api/sites/moka-coffee', 'PUT', { ...fields, contact_phone: 'новый телефон' })).status, 400);
  const created = await request('/api/sites', 'POST', { ...fields, slug: 'demo-contacts' });
  assert.equal(created.status, 201);
  const home = await model(await request('/demo-contacts'));
  const services = await model(await request('/demo-contacts/catalog'));
  const app = { innerHTML: '', querySelector: () => null, addEventListener() {} };
  const elements = { '#app': app, '#modal': { addEventListener() {} }, '#page-data': { textContent: '{}' } };
  const landing = runInNewContext(read('public/app.js').replace(/\bstart\(\);\s*$/, '') + '\nlanding', {
    document: { querySelector: (selector) => elements[selector], body: { classList: { add() {} } } },
  });
  landing(home);
  assert.match(app.innerHTML, /&lt;этаж 2&gt;/);
  assert.match(app.innerHTML, /href="tel:\+375290000001"/);
  assert.match(app.innerHTML, /href="https:\/\/maps\.example\.test\/venue".*Построить маршрут/);
  assert.match(app.innerHTML, /href="https:\/\/booking\.example\.test\/venue".*Бронирование/);
  db.prepare('UPDATE sites SET guest_order=? WHERE slug=?').run('["appointment","contacts","offer"]', 'demo-contacts');
  const legacy = (await (await request('/api/sites/demo-contacts')).json()).site;
  assert.deepEqual(legacy.guest_order.slice(0, 5), ['appointment', 'address', 'phone', 'directions', 'offer']);
  const newOrder = ['directions', 'appointment', ...legacy.guest_order.filter((key) => !['directions', 'appointment', 'phone'].includes(key)), 'phone'];
  assert.equal((await request('/api/sites/demo-contacts/guest', 'PUT', { guest_order: newOrder }, legacy.guest_version)).status, 200);
  const rearranged = await model(await request('/demo-contacts'));
  assert.deepEqual(rearranged.site.guest_order, newOrder);
  landing(rearranged);
  assert.match(app.innerHTML, /Построить маршрут[\s\S]*Бронирование[\s\S]*Адрес[\s\S]*Позвонить/);
  landing(services);
  assert.match(app.innerHTML, /href="https:\/\/booking\.example\.test\/venue".*Бронирование/);
  const basic = { name: 'Мока', type: 'Кофейня', theme: 'coffee', currency: 'BYN', status: 'live' };

  assert.equal((await request('/api/sites/demo-contacts', 'PUT', { ...basic, appointment_url: 'tel:+2324' })).status, 400);
  assert.equal((await request('/api/sites/demo-contacts', 'PUT', { ...basic, directions_url: 'tel:+375290000002' })).status, 400);
  for (const appointment_url of ['+375 (29) 000-00-02', 'tel:+375290000002']) {
    assert.equal((await request('/api/sites/demo-contacts', 'PUT', { ...basic, appointment_url })).status, 200);
    for (const path of ['/demo-contacts', '/demo-contacts/catalog']) {
      landing(await model(await request(path)));
      assert.match(app.innerHTML, /href="tel:\+375290000002"><span>.*Бронирование/);
    }
  }
  assert.equal((await request('/api/sites/demo-contacts', 'PUT', basic)).status, 200);
  landing(await model(await request('/demo-contacts')));
  assert.match(app.innerHTML, /Позвонить/);
  assert.match(app.innerHTML, /href="tel:\+375290000002"><span>.*Бронирование/);
  assert.equal((await request('/api/sites/demo-contacts', 'PUT', { ...basic, appointment_url: '', contact_phone: '' })).status, 200);
  landing(await model(await request('/demo-contacts')));
  assert.doesNotMatch(app.innerHTML, /Бронирование|Позвонить/);
  assert.match(app.innerHTML, /Построить маршрут/);
});
