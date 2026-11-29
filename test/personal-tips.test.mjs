import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { readAssets } from '../scripts/assets.mjs';
import { seedDemo } from '../scripts/demo.mjs';
import { databaseBinding, openDatabase } from '../scripts/node-runtime.mjs';
import { createApp } from '../src/worker.js';

function fixture(t) {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  seedDemo(db);
  const assets = readAssets();
  const app = createApp(assets);
  const env = { DB: databaseBinding(db), DEMO_MODE: true };
  const origin = 'https://tap.example.test';
  const request = (path, { method = 'GET', data, version, role = 'owner' } = {}) => app.fetch(new Request(origin + path, {
    method, headers: { origin, 'x-demo-role': role, ...(data && { 'content-type': 'application/json' }),
      ...(version && { 'if-match': '"' + version + '"' }) },
    body: data && JSON.stringify(data),
  }), env);
  const staffPath = '/api/sites/moka-coffee/tip-staff';
  const save = (data, options) => request(staffPath, { method: 'POST', data, ...options });
  return { assets, request, save, staffPath };
}

const guestTips = '/moka-coffee/tips';
const publicModel = async (response) => JSON.parse((await response.text()).match(/id="page-data">([^<]*)<\/script>/)[1]);
const person = (name, handle, enabled = true) => ({ name, enabled, provider: 'alpha', url: 'https://pay.netmonet.alfabank.by/' + handle });

test('personal links at the same bank lead to the selected employee and preserve shared tips', async (t) => {
  const { assets, request, save } = fixture(t);
  const anna = person('Анна П.', 'anna');
  const maria = person('Мария <М.>', 'maria');
  assert.equal((await save(anna)).status, 201);
  const home = await publicModel(await request('/moka-coffee'));
  assert.equal(home.hasPersonalTips, true);
  const single = await publicModel(await request(guestTips));
  assert.equal(single.recipients[0].name, anna.name);
  assert.equal((await save(maria)).status, 201);
  const sharedUrl = 'https://pay.netmonet.alfabank.by/coffee-team';
  assert.equal((await request('/api/sites/moka-coffee/tips', { method: 'PUT', data: {
    links: { alpha: { enabled: true, recipient: 'Команда', url: sharedUrl } }, checkout: {},
  } })).status, 200);
  const page = await publicModel(await request(guestTips + '?nfc=moka-demo'));
  assert.deepEqual(page.recipients.map(({ name }) => name), [anna.name, maria.name]);
  assert.ok(page.recipients.every((person) => Object.keys(person).sort().join(',') === 'id,name'));
  assert.equal(page.methods[0].recipient, 'Команда');

  const app = { innerHTML: '' };
  const elements = { '#app': app, '#modal': { addEventListener() {} }, '#page-data': { textContent: JSON.stringify(page) } };
  runInNewContext(assets['app.js'].text, { document: { querySelector: (selector) => elements[selector], body: { classList: { add() {} } } } });
  assert.match(app.innerHTML, /Кому оставить чаевые\?/);
  assert.match(app.innerHTML, /Мария &lt;М\.&gt;/);
  assert.match(app.innerHTML, new RegExp('/tips/staff/' + page.recipients[0].id + '\\?nfc=moka-demo'));
  assert.doesNotMatch(app.innerHTML, /pay\.netmonet/);

  for (const [index, data] of [anna, maria].entries()) {
    const path = guestTips + '/staff/' + page.recipients[index].id;
    assert.equal((await request(path + '?nfc=moka-demo')).headers.get('location'), data.url);
    assert.equal((await request('/basilico/tips/staff/' + page.recipients[index].id)).status, 404);
  }
  assert.equal((await request(guestTips + '/alpha')).headers.get('location'), sharedUrl);
  const report = await (await request('/api/tips?site=moka-coffee')).json();
  assert.equal(report.settings.staff.length, 2);
  assert.deepEqual(report.tips.counts, [{ method: 'alpha', source: 'direct', count: 1 }, { method: 'alpha', source: 'nfc', count: 2 }]);
  assert.deepEqual(report.tips.paid, { count: 0, amount: 0 });
});

test('only the owner manages links and disabling or deleting a recipient closes their guest link', async (t) => {
  const { request, save, staffPath } = fixture(t);
  const anna = person('Анна', 'anna');
  assert.equal((await save(anna, { role: 'manager' })).status, 403);
  assert.equal((await request(staffPath, { role: 'manager' })).status, 403);
  assert.equal((await save({ ...anna, url: 'https://example.invalid/payment' })).status, 400);
  const saved = await (await save(anna)).json();
  assert.equal((await save({ ...anna, name: 'Мария' })).status, 409);
  const [{ id, version }] = saved.staff;
  const staffPathFor = staffPath + '/' + id;
  const guestPathFor = guestTips + '/staff/' + id;
  const preview = await request(guestPathFor + '?preview=1');
  assert.equal(preview.status, 200);
  assert.equal(preview.headers.get('x-robots-tag'), 'noindex');
  assert.equal((await publicModel(preview)).chosen.recipient, anna.name);

  const update = (data, version) => request(staffPathFor, { method: 'PUT', data, version });
  const replacement = person(anna.name, 'new-anna');
  assert.equal((await update(replacement, version)).status, 200);
  assert.equal((await request(guestPathFor)).headers.get('location'), replacement.url);
  assert.equal((await update({ ...anna, enabled: false }, version)).status, 412);
  assert.equal((await update({ ...replacement, enabled: false }, version + 1)).status, 200);
  assert.equal((await request(guestPathFor)).status, 404);
  assert.equal((await request(guestTips)).status, 404);
  assert.equal((await publicModel(await request('/moka-coffee'))).hasPersonalTips, undefined);
  assert.equal((await request(staffPathFor, { method: 'DELETE', version: version + 2 })).status, 200);
  assert.deepEqual((await (await request(staffPath)).json()).staff, []);
});
