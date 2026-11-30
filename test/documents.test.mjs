import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import { createApp } from '../src/worker.js';
import { PizZip } from '../src/document-dependencies.js';
import { amountWords } from '../src/document-data.js';
import { readOriginalLibrary } from '../src/document-originals.js';
import { checkedDocx, docxMime } from '../src/document-template.js';
import { openDatabase, databaseBinding, photoBucket } from '../scripts/node-runtime.mjs';
import { seedDemo } from '../scripts/demo.mjs';
import { readAssets } from '../scripts/assets.mjs';

const origin = 'https://nefio.test';
const base = '/api/documents';
const today = new Date().toISOString().slice(0, 10);
const paymentDate = '2026-01-03';
const parties = { name: 'Тестовый Исполнитель', npd_status: 'плательщик НПД', email: 'executor@example.test' };
const services = [
  { name: 'Настройка страницы <Тест>', quantity: '1,250', unit: 'усл.', price: '200,01' },
  { name: 'Графический макет', quantity: '2', unit: 'шт.', price: '27,50' },
];
const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const p = (content) => `<w:p><w:r><w:t>${content}</w:t></w:r></w:p>`;
function fixtureDocx(content, { external = false } = {}) {
  const zip = new PizZip();
  zip.file('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', `<w:document xmlns:w="${word}"><w:body>${content}<w:sectPr/></w:body></w:document>`);
  if (external) zip.file('word/_rels/document.xml.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" TargetMode="External" Target="https://example.test/"/></Relationships>');
  return zip.generate({ type: 'uint8array', compression: 'DEFLATE' });
}
const table = '<w:tbl><w:tr>' + ['{{#services}}{{service_name}}','{{service_quantity}}','{{service_total}}{{/services}}']
  .map(text => '<w:tc>' + p(text) + '</w:tc>').join('') + '</w:tr></w:tbl>';
function multipart(values, bytes, name = 'template.docx') {
  const form = new FormData();
  for (const [key, value] of Object.entries(values)) form.set(key, value);
  if (bytes) form.set('file', new File([bytes], name));
  return form;
}

function application() {
  const db = openDatabase(':memory:');
  seedDemo(db);
  const bucket = photoBucket();
  const app = createApp(readAssets());
  const env = {
    DB: databaseBinding(db), BUCKET: bucket, OWNER_EMAIL: 'owner@example.test',
    DOCUMENT_ENCRYPTION_KEY: randomBytes(32).toString('base64url'), TAP_PUBLIC_ORIGIN: origin,
  };
  const session = (email) => {
    const cookie = randomBytes(32).toString('base64url');
    db.prepare(`INSERT INTO google_sessions (token_hash,email,name,expires_at) VALUES (?,?,?,?)`).run(
      createHash('sha256').update(cookie).digest('base64url'), email, email, Math.floor(Date.now() / 1000) + 3600);
    return '__Host-tap-session=' + cookie;
  };
  const manager = 'manager@example.test';
  const site = db.prepare('SELECT id FROM sites ORDER BY id LIMIT 1').get().id;
  db.prepare('INSERT INTO site_admins (email,site_id) VALUES (?,?)').run(manager, site);
  const cookies = { owner: session(env.OWNER_EMAIL), manager: session(manager) };
  const req = (path, method = 'GET', body, role = 'owner', originOverride) => {
    const headers = { origin: originOverride ?? origin, ...(cookies[role] ? { cookie: cookies[role] } : {}) };
    if (body && !(body instanceof FormData)) headers['content-type'] = 'application/json';
    return app.fetch(new Request(origin + (path.startsWith('/admin') || path.startsWith('/assets') ? path : base + path), {
      method, headers, body: body && (body instanceof FormData ? body : JSON.stringify(body)),
    }), env);
  };
  const request = async (path, method, data, status = 200) => {
    const response = await req(path, method, data);
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify(result));
    return result;
  };
  return { db, bucket, env, req, request, site };
}

async function setup(app) {
  const { request, site } = app;
  const customer = await request('/customers', 'POST', { kind: 'company', name: 'ООО Ёлки', address: 'Гродно',
    unp: '123456789', representative: 'Тестовый Директор', authority: 'Устав', site_ids: [site] }, 201);
  await request('/executor', 'PUT', parties);
  const source = { name: 'Пилотная сделка', customer_id: customer.id, site_id: site, currency: 'BYN',
    contract_date: today, due_date: '2026-01-03', discount: '5,01', services };
  const deal = await request('/deals', 'POST', source, 201);
  return { customer, deal, source };
}

test('access gates every document operation and the full deal stays consistent across versioning, payment and downloads', async () => {
  const app = application();
  const { db, bucket, req, request } = app;
  try {
    assert.equal((await req('/meta', 'GET', undefined, 'anonymous')).status, 401);
    assert.equal((await req('/meta', 'GET', undefined, 'manager')).status, 403);
    assert.equal((await req('/admin/documents/deals', 'GET', undefined, 'manager')).status, 303);
    assert.equal((await req('/executor', 'PUT', parties, 'owner', 'https://elsewhere.test')).status, 403);
    assert.equal((await req('/assets/documents.js')).status, 200);
    const { customer, deal, source } = await setup(app);
    const root = '/deals/' + deal.id;
    let card = await request(root);
    assert.equal(card.total_minor, 30000);
    assert.equal(card.status, 'lead');
    assert.equal(card.customer.details.unp, '123456789');
    assert.equal((await request('/customers?q=елки')).items[0].id, customer.id);
    assert.doesNotMatch(db.prepare('SELECT details FROM doc_customers WHERE id=?').get(customer.id).details, /123456789|Гродно/);
    await request(root, 'PUT', { ...source, ...{ name: 'Новый черновик', revision: card.revision } });
    await request(root, 'PUT', { ...source, revision: card.revision }, 409);

    await request('/templates/contract/check', 'POST', multipart({}, fixtureDocx(p('{{wrong_field}}'))), 400);
    await request('/templates/contract/check', 'POST', multipart({}, fixtureDocx(p('{{executor_name}}'), { external: true })), 400);
    const contractTemplate = fixtureDocx(p('{{contract_number}} {{executor_name}} {{customer_name}} {{total_amount_words}}') + table);
    await request('/templates/contract', 'POST', multipart({}, contractTemplate), 201);
    await request('/templates/invoice', 'POST', multipart({}, fixtureDocx(p('{{document_number}} {{contract_number}} {{total_amount}}') + table)), 201);
    await request(root + '/documents', 'POST', { type: 'invoice' }, 422);
    const docInput = { type: 'contract', request_id: randomUUID() };
    const contract = await request(root + '/documents', 'POST', docInput, 201);
    assert.equal((await request(root + '/documents', 'POST', docInput, 201)).id, contract.id);
    assert.match(contract.number, /^NF-\d{4}-0001$/);
    const invoice = await request(root + '/documents', 'POST', { type: 'invoice' }, 201);
    assert.match(invoice.number, /^INV-\d{4}-0001$/);
    card = await request(root);
    assert.equal(card.status, 'lead');
    assert.equal(card.invoice.balance_minor, 30000);
    const first = card.documents.find(item => item.id === contract.id).versions[0];
    const documentPath = '/versions/' + first.id;
    const download = await req(documentPath + '/docx');
    assert.equal(download.headers.get('content-type'), docxMime);
    assert.match(download.headers.get('cache-control'), /no-store/);
    const archive = new PizZip(await download.arrayBuffer());
    const xml = archive.file('word/document.xml').asText();
    assert.match(xml, /триста белорусских рублей 00 копеек/);
    assert.match(xml, /Настройка страницы &lt;Тест&gt;/);
    assert.match(xml, /Графический макет/);
    assert.equal(xml.match(/<w:tr>/g).length, 2);
    const files = db.prepare('SELECT file_key FROM doc_versions').all();
    for (const { file_key } of files) {
      assert.equal((await req('/assets/menu-photos/' + file_key)).status, 404);
      assert.notEqual((await bucket.get(file_key)).body[0], 80);
    }
    assert.equal((await req(documentPath + '/docx', 'GET', undefined, 'manager')).status, 403);
    const preview = await req(documentPath + '/preview');
    assert.match(await preview.text(), /&lt;Тест&gt;|&lt;Тест/);
    assert.equal((await req(documentPath + '/pdf')).status, 503);
    const pdfFixture = new TextEncoder().encode('%PDF-1.6\n%%EOF');
    let conversions = 0;
    app.env.DOCUMENT_PDF = async () => {
      conversions++;
      return pdfFixture;
    };
    const pdf = await req(documentPath + '/pdf');
    assert.equal(pdf.headers.get('content-type'), 'application/pdf');
    assert.deepEqual(new Uint8Array(await pdf.arrayBuffer()), pdfFixture);
    delete app.env.DOCUMENT_PDF;
    const pdfPreview = await req(documentPath + '/preview');
    assert.match(pdfPreview.headers.get('content-disposition'), /^inline/);
    assert.deepEqual(new Uint8Array(await pdfPreview.arrayBuffer()), pdfFixture);
    assert.equal(conversions, 1);
    assert.equal((await request('/records')).items.find(item => item.id === contract.id).pdf, 1);

    const before = (await request('/templates')).versions.find(item => item.type === 'contract');
    await request('/templates/contract', 'POST', multipart({}, fixtureDocx(p('НОВАЯ ВЕРСИЯ {{contract_number}}'))), 201);
    await request('/templates/contract/' + before.id + '/restore', 'PUT', {});
    await request('/executor', 'PUT', { ...parties, name: 'Другой Исполнитель' });
    const repeated = await request('/records/' + contract.id + '/regenerate', 'POST', { request_id: randomUUID() }, 201);
    const repeatBytes = await (await req('/versions/' + repeated.id + '/docx')).arrayBuffer();
    assert.match(new PizZip(repeatBytes).file('word/document.xml').asText(), /Тестовый Исполнитель/);

    const attachment = new TextEncoder().encode('%PDF-1.6\n%%EOF');
    const signed = await request(documentPath + '/signed', 'POST', multipart({}, attachment, 'Подписано.pdf'), 201);
    assert.deepEqual(new Uint8Array(await (await req('/signed/' + signed.id)).arrayBuffer()), attachment);
    const paid = multipart({ request_id: randomUUID(), amount: '50', paid_on: paymentDate, method: 'Перевод' });
    const payment = await request(root + '/payments', 'POST', paid, 201);
    const again = await request(root + '/payments', 'POST', paid, 201);
    assert.equal(again.id, payment.id);
    await request('/payments/' + payment.id + '/receipt', 'PUT', multipart({ receipt_number: 'НПД-001', receipt_sent: '1' }, attachment, 'Чек.pdf'));
    card = await request(root);
    assert.equal(card.paid_minor, 5000);
    assert.equal(card.invoice.balance_minor, 25000);
    assert.equal(card.payments[0].receipt_number, 'НПД-001');
    assert.equal(card.status, 'lead');
    assert.equal((await req('/payments/' + payment.id + '/receipt')).status, 200);
    const report = await request('/overview');
    assert.equal(report.revenue[0].amount, 5000);
    assert.equal(report.overdue, 1);
    await request(root + '/status', 'PUT', { revision: card.revision, status: 'contract_signed' }, 400);
    await request(root + '/status', 'PUT', { revision: card.revision, status: 'contract_signed', confirmed: true });
    const newReport = await request('/overview?customer=' + customer.id);
    assert.equal(newReport.signed[0].amount, 30000);
    assert.equal(newReport.revenue[0].amount, 5000);
    const bundle = new PizZip(await (await req(root + '/bundle')).arrayBuffer());
    assert.equal(Object.keys(bundle.files).length, 2);
    await request('/customers/' + customer.id + '/archive', 'PUT', { revision: customer.revision, archived: true });
    assert.equal((await request('/customers')).items.length, 0);
    assert.equal((await request('/customers?archived=1')).items[0].id, customer.id);
    assert.equal((await request(root)).documents.length, 2);
  } finally { db.close(); }
});

test('only the owner can delete a deal, and restoration brings back its documents and reports', async () => {
  const app = application();
  try {
    const { request, req } = app;
    const { deal, source } = await setup(app);
    const keep = await request('/deals', 'POST', { ...source, name: 'Другая сделка' }, 201);
    const path = '/deals/' + deal.id;
    await request('/templates/contract', 'POST', multipart({}, fixtureDocx(p('{{contract_number}}'))), 201);
    await request('/templates/invoice', 'POST', multipart({}, fixtureDocx(p('{{document_number}}'))), 201);
    const contract = await request(path + '/documents', 'POST', { type: 'contract' }, 201);
    await request(path + '/documents', 'POST', { type: 'invoice' }, 201);
    await request(path + '/payments', 'POST', multipart({ amount: '50', paid_on: paymentDate, method: 'Перевод' }), 201);
    const original = await request(path);
    const initialReport = await request('/overview');
    assert.equal(initialReport.invoices, 1);
    assert.equal(initialReport.revenue[0].amount, 5000);
    const confirm = { revision: original.revision, confirmed: true };
    assert.equal((await req(path, 'DELETE', confirm, 'manager')).status, 403);
    await request(path, 'DELETE', { revision: original.revision }, 400);
    await request(path, 'DELETE', confirm);

    const deleted = await request(path);
    assert.ok(deleted.deleted_at);
    assert.equal(deleted.actions[0].kind, 'deal_deleted');
    assert.equal(deleted.paid_minor, original.paid_minor);
    assert.deepEqual((await request('/deals')).items.map(item => item.id), [keep.id]);
    assert.deepEqual((await request('/deals?deleted=1')).items.map(item => item.id), [deal.id]);
    assert.equal((await request('/records')).items.length, 0);
    const report = await request('/overview');
    assert.equal(report.active, 1);
    assert.equal(report.invoices, 0);
    assert.equal(report.revenue.length, 0);
    await request(path, 'PUT', { ...source, revision: deleted.revision }, 409);
    await request(path + '/documents', 'POST', { type: 'contract' }, 409);
    await request('/records/' + contract.id + '/regenerate', 'POST', {}, 409);
    await request(path + '/payments', 'POST', multipart({ amount: '5', paid_on: paymentDate, method: 'Перевод' }), 409);
    const version = original.documents.find(doc => doc.id === contract.id).versions[0].id;
    assert.equal((await req('/versions/' + version + '/docx')).status, 200);

    await request(path + '/restore', 'PUT', { revision: original.revision }, 409);
    await request(path + '/restore', 'PUT', { revision: deleted.revision });
    const restored = await request(path);
    assert.equal(restored.deleted_at, null);
    assert.equal(restored.actions[0].kind, 'deal_restored');
    assert.deepEqual(restored.documents, original.documents);
    assert.equal((await request('/deals?deleted=1')).items.length, 0);
    assert.equal((await request('/records')).items.length, 2);
    assert.equal((await request('/overview')).revenue[0].amount, 5000);
  } finally { app.db.close(); }
});

test('document numbers remain unique when deals generate concurrently and support new formats', async () => {
  const app = application();
  try {
    const { request } = app;
    const { source } = await setup(app);
    await request('/templates/contract', 'POST', multipart({}, fixtureDocx(p('{{contract_number}}'))), 201);
    const formats = await request('/formats');
    await request('/formats', 'PUT', { ...formats, contract: 'NEF/{year}/{seq:6}' });
    const deals = await Promise.all(Array.from({ length: 10 }, (_, index) => request('/deals', 'POST', { ...source, name: 'Сделка ' + index }, 201)));
    const results = await Promise.all(deals.map(deal => request('/deals/' + deal.id + '/documents', 'POST', { type: 'contract' }, 201)));
    assert.equal(new Set(results.map(item => item.number)).size, deals.length);
    assert.ok(results.every(item => /^NEF\/\d{4}\/\d{6}$/.test(item.number)));
    assert.equal(amountWords(111102), 'одна тысяча сто одиннадцать белорусских рублей 02 копейки');
    assert.equal(amountWords(2101), 'двадцать один белорусский рубль 01 копейка');
    assert.equal(amountWords(2205), 'двадцать два белорусских рубля 05 копеек');
  } finally { app.db.close(); }
});

test('the seven supplied originals can produce real documents through the full workflow', { skip: !process.env.TAP_DOCUMENT_ORIGINALS }, async () => {
  const app = application();
  try {
    const { req, request, site } = app;
    const originals = await readFile(process.env.TAP_DOCUMENT_ORIGINALS);
    const input = new PizZip(originals);
    const prepared = await readOriginalLibrary(originals);
    assert.equal(prepared.templates.length, 7);
    assert.equal((await request('/templates/import', 'POST', multipart({ executor: '1' }, originals, 'NEFIO_templates_v3.zip'), 201)).count, 7);
    const settings = await request('/executor');
    assert.equal(settings.name, prepared.originalExecutor.name);
    const customer = await request('/customers', 'POST', { kind: 'company', name: 'Тестовая компания', venue_name: 'Тестовое заведение',
      unp: '123456789', address: 'Гродно', representative: 'Иванов Иван Иванович', authority: 'Устав', site_ids: [site] }, 201);
    const deal = await request('/deals', 'POST', {
      name: 'Тестовый заказ', customer_id: customer.id, site_id: site, currency: 'BYN', contract_date: today, services, discount: '5,01',
      description: 'Настройка страницы, передача макета.', act_period: '01.11.2026–04.11.2026', act_deliverables: 'Макет PDF',
      brief_materials: 'Меню заказчика', brief_access: 'Панель редактирования содержимого', layout_size: '100 × 100',
      layout_format: 'PDF', layout_design: 'Логотип и QR-код', layout_revisions: '1 вариант, 2 правки',
      amendment_changes: 'Уточнён состав материалов', amendment_work: 'Разработка макета', amendment_amount: '0,00',
      amendment_payment_terms: 'По основному договору.', proposal_valid_until: '2027-01-01',
    }, 201);
    for (const type of ['contract','brief','act','invoice','amendment','proposal','instructions']) {
      await request('/deals/' + deal.id + '/documents', 'POST', { type }, 201);
    }
    const card = await request('/deals/' + deal.id);
    for (const doc of card.documents) {
      const version = doc.versions[0].id;
      const bytes = new Uint8Array(await (await req('/versions/' + version + '/docx')).arrayBuffer());
      const generated = await checkedDocx(bytes);
      const template = prepared.templates.find(item => item.type === doc.type);
      const source = new PizZip(input.file(template.name).asUint8Array());
      for (const part of ['word/styles.xml','word/fontTable.xml','word/numbering.xml','word/header1.xml']) {
        assert.deepEqual(generated.file(part).asUint8Array(), source.file(part).asUint8Array(), part);
      }
      const main = generated.file('word/document.xml').asText();
      assert.doesNotMatch(main, /\{\{|\[___\]/);
      const documentNumber = doc.number.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      assert.match(main, new RegExp(documentNumber));
    }
  } finally { app.db.close(); }
});
