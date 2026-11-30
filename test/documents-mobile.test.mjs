import assert from 'node:assert/strict';
import test from 'node:test';
import { createDocumentPanel } from '../public/documents.js';
import { statuses } from '../src/document-data.js';

test('documents keep all six destinations and expose report filters on narrow screens', (t) => {
  const startingLocation = globalThis.location;
  const startingMatchMedia = globalThis.matchMedia;
  t.after(() => {
    if (startingLocation === undefined) delete globalThis.location;
    else globalThis.location = startingLocation;
    if (startingMatchMedia === undefined) delete globalThis.matchMedia;
    else globalThis.matchMedia = startingMatchMedia;
  });

  globalThis.location = new URL('https://nefio.test/admin/documents');
  globalThis.matchMedia = (query) => ({ matches: query === '(max-width: 720px)' });
  const docs = createDocumentPanel({});
  const result = {
    meta: { customers: [], statuses },
    data: { active: 0, completed: 0, customers: 0, signed: [], revenue: [], invoices: 0, overdue: 0, outstanding: [], attention: [] },
  };
  const render = () => docs.content({ tab: 'overview' }, result);
  const mobile = render();
  const navigation = mobile.match(/<nav class="tabs doc-tabs"[^>]*>[\s\S]*?<\/nav>/)[0];
  assert.equal((navigation.match(/<a href=/g) || []).length, 6);
  assert.match(navigation, /aria-label="Реквизиты исполнителя"/);
  assert.match(mobile, /<details class="doc-report-filters"\s*>/);
  assert.match(mobile, /<h1>Обзор<\/h1>[\s\S]*?data-doc-action="new-customer"/);

  globalThis.location.searchParams.set('status', 'lead');
  assert.match(render(), /<details class="doc-report-filters" open>/);
  assert.match(render(), /name="status"[\s\S]*?<option value="lead" selected>/);

  globalThis.location.search = '';
  globalThis.matchMedia = () => ({ matches: false });
  assert.match(render(), /<details class="doc-report-filters" open>/);
});

test('a deal card offers confirmed deletion and a deleted card offers restoration', async () => {
  let modal;
  const docs = createDocumentPanel({ showModal: (title, content) => { modal = { title, content }; } });
  const current = { tab: 'deals', id: 'test-deal' };
  const meta = { statuses, customerTypes: { person: 'Физическое лицо' }, customerFields: {}, dealFields: {}, activeTemplates: [], types: {} };
  const deal = {
    id: current.id, revision: 1, name: 'Пробная сделка', status: 'lead', total_minor: 0, currency: 'BYN',
    customer: { name: 'Тестовый клиент', kind: 'person', details: {} },
    details: {}, documents: [], services: [], actions: [], payments: [], paid_minor: 0, balance_minor: 0, discount_minor: 0,
  };
  assert.match(docs.content(current, { meta, data: deal }), /data-doc-action="delete-deal"/);
  await docs.onClick({ dataset: { docAction: 'delete-deal' } }, current, { meta, data: deal });
  assert.equal(modal.title, 'Удалить сделку');
  assert.match(modal.content, /data-doc-form="delete-deal"[\s\S]*?class="button danger-button" type="submit"/);
  const deleted = docs.content(current, { meta, data: { ...deal, deleted_at: '2026-12-01T04:00:00Z' } });
  assert.match(deleted, /data-doc-action="restore-deal"/);
  assert.doesNotMatch(deleted, /data-doc-action="delete-deal"/);
});
