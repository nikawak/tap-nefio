import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readAssets } from '../scripts/assets.mjs';
import { seedDemo } from '../scripts/demo.mjs';
import { databaseBinding, openDatabase } from '../scripts/node-runtime.mjs';
import { createApp } from '../src/worker.js';

test('custom colors are per venue, validated, preserved across presets and protected against stale saves', async (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  seedDemo(db);
  const env = { DB: databaseBinding(db), DEMO_MODE: true };
  const app = createApp(readAssets());
  const origin = 'https://tap.example.test';
  const base = '/api/sites/moka-coffee';
  const request = (path, method = 'GET', body, role) => app.fetch(new Request(origin + path, {
    method, headers: { Origin: origin, 'Content-Type': 'application/json', ...(role && { 'x-demo-role': role }) },
    body: body && JSON.stringify(body),
  }), env, { waitUntil: (promise) => promise.catch(() => {}) });
  const guest = async (path) => {
    const response = await request(path);
    assert.equal(response.status, 200);
    return JSON.parse((await response.text()).match(/id="page-data">([^<]*)<\/script>/)[1]).site;
  };
  const read = async () => (await (await request(base)).json()).site;
  const appearance = { theme: 'custom', theme_background: '#102030', theme_button: '#FFDD00' };
  const original = await read();
  const update = (patch, path = base, role = 'manager') => request(path + '/theme', 'PUT', {
    previous_theme: original.theme, previous_theme_version: String(original.theme_version), ...appearance, ...patch,
  }, role);

  assert.equal((await update({}, '/api/sites/basilico')).status, 404);
  assert.equal((await update({ theme_background: 'red' })).status, 400);
  assert.equal((await update({ theme_button: null })).status, 400);
  assert.equal((await update({})).status, 200);
  assert.equal((await update({})).status, 409);
  for (const path of ['/moka-coffee', '/moka-coffee/catalog']) {
    const site = await guest(path);
    assert.equal(site.theme, 'custom');
    assert.equal(site.theme_background, '#102030');
    assert.equal(site.theme_button, '#ffdd00');
    assert.equal(site.theme_version, undefined);
  }
  assert.notEqual((await guest('/basilico')).theme, 'custom');
  const current = await read();
  assert.equal((await update({ previous_theme: 'custom', previous_theme_version: String(current.theme_version), theme_button: '#002244' })).status, 200);
  assert.equal((await update({ previous_theme: 'custom', previous_theme_version: String(current.theme_version), theme_button: '#337799' })).status, 409);

  const revised = await read();
  assert.equal((await request(base, 'PUT', { ...revised, theme: 'coffee', previous_theme: 'custom',
    previous_theme_version: String(revised.theme_version) })).status, 200);
  assert.equal((await guest('/moka-coffee')).theme_background, undefined);
  assert.equal((await read()).theme_button, '#002244');

  const created = await request('/api/sites', 'POST', {
    ...appearance, slug: 'custom-test', name: 'Своя кофейня', type: 'Кофейня', currency: 'BYN', status: 'live',
  });
  assert.equal(created.status, 201);
  assert.equal((await guest('/custom-test')).theme_button, '#ffdd00');
});
