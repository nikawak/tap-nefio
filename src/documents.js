import { currencies, customerFields, customerTypes, dateKey, dateValue, defaults, dealFields, documentFields, documentTypes,
  executorFields, fail, scaled, serviceVariables, statuses, str, templateData, variables } from './document-data.js';
import { activeDeal, archiveCustomer, basicDeal, changeDealDeletion, changeStatus, customerById, dealOverview, displayedSites, executorProfile, findCustomers,
  findDeals, saveCustomer, saveDeal, saveExecutor } from './document-deals.js';
import { all, audit, changed, documentStore, identifier, mustFind, q, timestamp, token } from './document-store.js';
import { attachment, checkRequired, docxMime, escapeHtml, fileLimit, inspectTemplate, previewDocx, renderDocx, zipFiles } from './document-template.js';
import { readOriginalLibrary } from './document-originals.js';

const noCache = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin' };
const maxBundle = 26 * 1024 * 1024;
const pdfLimit = 12 * 1024 * 1024;
const download = (bytes, mime, filename, inline = false) => new Response(bytes, { headers: {
  ...noCache, 'Content-Type': mime, 'Content-Disposition': (inline ? 'inline' : 'attachment') + "; filename*=UTF-8''" + encodeURIComponent(filename),
} });
const defaultFormat = (type) => documentTypes[type].prefix + '-{year}-{seq:4}';
const typeValue = (type) => {
  if (!Object.hasOwn(documentTypes, type)) fail(400, 'Выберите тип документа.');
  return type;
};
const idValue = (id) => {
  if (!identifier.test(id || '')) fail(404, 'Запись не найдена.');
  return id;
};
const fileInput = (form, key, required = true) => {
  const file = form.get(key);
  if (file == null && !required) return null;
  if (!file || typeof file === 'string' || !file.name || !file.size) fail(400, 'Выберите файл.');
  if (file.size > fileLimit) fail(413, 'Размер файла должен быть не больше 5 МБ.');
  return file;
};
const fileBytes = async (file) => new Uint8Array(await file.arrayBuffer());
const optionalInput = (form) => str(form.get('optional'), 'Необязательные переменные', 4000).split(/[\s,]+/).filter(Boolean);

async function listTemplates(db) {
  const rows = await all(db, `SELECT v.id,v.type,v.original_name,v.variables,v.created_at,v.actor,
    v.id=t.active_version AS active FROM doc_template_versions v JOIN doc_templates t ON t.type=v.type
    ORDER BY v.created_at DESC,v.rowid DESC`);
  return rows.map(({ variables: schema, ...row }) => ({ ...row, schema: JSON.parse(schema) }));
}

async function templateStatements(db, store, user, type, name, bytes, schema) {
  const id = token();
  const file = await store.put(bytes);
  return [
    q(db, 'INSERT INTO doc_template_versions (id,type,original_name,variables,created_at,actor,file_key) VALUES (?,?,?,?,?,?,?)',
      id, type, name, JSON.stringify(schema), timestamp(), user.email, file),
    q(db, 'INSERT INTO doc_templates (type,active_version) VALUES (?,?) ON CONFLICT(type) DO UPDATE SET active_version=excluded.active_version', type, id),
    audit(db, user, 'template_uploaded', { entity: id }),
  ];
}

async function importOriginals(db, store, user, form) {
  const upload = fileInput(form, 'file');
  if (!upload.name.toLowerCase().endsWith('.zip')) fail(400, 'Загрузите ZIP-архив с оригиналами.');
  const { templates, originalExecutor } = await readOriginalLibrary(await fileBytes(upload));
  const statements = form.get('executor') === '1' ? await saveExecutor(db, store, user, originalExecutor, true) : [];
  for (const { type, name, bytes, schema } of templates) statements.push(...await templateStatements(db, store, user, type, name, bytes, schema));
  await db.batch(statements);
  return { count: templates.length };
}

async function setFormats(db, user, input) {
  const formats = Object.keys(documentTypes).map(type => {
    const format = str(input[type], documentTypes[type].title, 45, true);
    if (!/^[A-Z0-9._/-]*\{year\}[A-Z0-9._/-]*\{seq(?::[1-8])?\}[A-Z0-9._/-]*$/i.test(format) &&
      !/^[A-Z0-9._/-]*\{seq(?::[1-8])?\}[A-Z0-9._/-]*\{year\}[A-Z0-9._/-]*$/i.test(format)) {
      fail(400, 'Формат должен содержать {year} и {seq} или {seq:4}. Используйте латинские буквы, цифры и разделители, например NF-{year}-{seq:4}.');
    }
    return [type, format.replace(/\{(?:year|seq(?::[1-8])?)\}/gi, match => match.toLowerCase())];
  });
  const signatures = formats.map(([, pattern]) => pattern.toUpperCase().replace(/\{SEQ(?::[1-8])?\}/, '{SEQ}'));
  if (new Set(signatures).size !== formats.length) fail(400, 'Укажите разные форматы для разных типов документов.');
  await db.batch([
    ...formats.map(([type, format]) => q(db, 'INSERT INTO doc_formats (type,pattern) VALUES (?,?) ON CONFLICT(type) DO UPDATE SET pattern=excluded.pattern', type, format)),
    audit(db, user, 'formats_updated'),
  ]);
  return { ok: true };
}

const invoiceBalance = (invoice, paid) => ({ ...invoice, balance_minor: Math.max(0, invoice.total_minor - paid) });
async function history(db, id) {
  return all(db, 'SELECT kind,from_status,to_status,created_at,actor,entity_id FROM doc_actions WHERE deal_id=? ORDER BY created_at DESC,rowid DESC', id);
}
async function dealDocuments(db, id) {
  return all(db, `SELECT r.id,r.type,r.number,r.contract_id,r.contract_date,r.document_date,r.total_minor,r.currency,r.due_date,r.created_at,
    c.number AS contract_number FROM doc_records r LEFT JOIN doc_records c ON r.contract_id=c.id
    WHERE r.deal_id=? ORDER BY r.created_at DESC,r.rowid DESC`, id);
}
async function getDeal(db, store, id, origin) {
  const deal = await basicDeal(db, store, id, origin);
  const [customer, actions, documents, versions, signed, paymentRows] = await Promise.all([
    customerById(db, store, deal.customer_id), history(db, id), dealDocuments(db, id),
    all(db, `SELECT v.id,v.document_id,v.created_at,v.actor,EXISTS(SELECT 1 FROM doc_version_pdfs p WHERE p.version_id=v.id) AS pdf
      FROM doc_versions v JOIN doc_records d ON v.document_id=d.id
      WHERE d.deal_id=? ORDER BY v.created_at DESC,v.rowid DESC`, id),
    all(db, `SELECT f.id,f.version_id,f.original_name,f.created_at,f.actor FROM doc_signed_files f
      JOIN doc_versions v ON v.id=f.version_id JOIN doc_records d ON v.document_id=d.id WHERE d.deal_id=? ORDER BY f.created_at DESC`, id),
    all(db, `SELECT id,amount_minor,paid_on,currency,details,receipt_sent,receipt_name,created_at FROM doc_payments
      WHERE deal_id=? ORDER BY paid_on DESC,created_at DESC`, id),
  ]);
  const versionFiles = new Map();
  for (const file of signed) {
    if (!versionFiles.has(file.version_id)) versionFiles.set(file.version_id, []);
    versionFiles.get(file.version_id).push(file);
  }
  const documentVersions = new Map();
  for (const version of versions) {
    if (!documentVersions.has(version.document_id)) documentVersions.set(version.document_id, []);
    documentVersions.get(version.document_id).push({ ...version, signed: versionFiles.get(version.id) || [] });
  }
  const payments = await Promise.all(paymentRows.map(async ({ details, ...payment }) => ({ ...payment,
    ...(await store.open(details, 'payment:' + payment.id)) })));
  const paid = payments.reduce((sum, payment) => sum + payment.amount_minor, 0);
  const invoice = documents.find(document => document.type === 'invoice');
  return { ...deal, customer, actions, documents: documents.map(document => ({ ...document, versions: documentVersions.get(document.id) || [] })),
    payments, paid_minor: paid, balance_minor: Math.max(0, deal.total_minor - paid), invoice: invoice ? invoiceBalance(invoice, paid) : null };
}

async function holdNumber(db, type, year) {
  const format = await q(db, 'SELECT pattern FROM doc_formats WHERE type=?', type).first();
  const pattern = format?.pattern || defaultFormat(type);
  const series = await q(db, `INSERT INTO doc_sequences (type,year,sequence) VALUES (?,?,1)
    ON CONFLICT(type,year) DO UPDATE SET sequence=sequence+1 RETURNING sequence`, type, year).first();
  return pattern.replace('{year}', year).replace(/\{seq(?::([1-8]))?\}/, (_, width) => String(series.sequence).padStart(Number(width || 1), '0'));
}

async function generate(db, store, user, id, input, origin) {
  const type = typeValue(input.type);
  const documentId = input.request_id ? idValue(input.request_id) : token();
  const prior = await q(db, 'SELECT id,deal_id,type,number FROM doc_records WHERE id=?', documentId).first();
  if (prior) {
    if (prior.deal_id === id && prior.type === type) return prior;
    fail(409, 'Обновите страницу и повторите действие.');
  }
  const [deal, template, executor, documents] = await Promise.all([
    basicDeal(db, store, id, origin),
    q(db, 'SELECT v.* FROM doc_templates t JOIN doc_template_versions v ON v.id=t.active_version WHERE t.type=?', type).first(),
    executorProfile(db, store), dealDocuments(db, id),
  ]);
  activeDeal(deal);
  if (!template) fail(422, 'Активируйте DOCX-шаблон во вкладке «Шаблоны».');
  if (['contract', 'invoice'].includes(type) && documents.some(item => item.type === type)) fail(409, 'Документ уже создан. Откройте его в карточке сделки.');
  const contract = documents.find(item => item.type === 'contract');
  if (documentTypes[type].linked && !contract) fail(422, 'Сначала создайте договор для этой сделки.');
  const customer = await customerById(db, store, deal.customer_id);
  const today = dateKey();
  const schema = JSON.parse(template.variables);
  if (['contract','invoice','act','brief','proposal'].includes(type) && !deal.services.length) fail(422, 'Добавьте услуги в карточку сделки.');
  const context = { deal, customer, executor, type, contract, documents, today };
  checkRequired(templateData({ ...context, number: '0000' }), schema);
  const source = await store.get(template.file_key);
  const versionId = token();
  const statusChanged = 'Сделку изменили во время создания документа. Откройте карточку и повторите.';
  for (let attempt = 0; attempt < 12; attempt++) {
    const number = await holdNumber(db, type, today.slice(0, 4));
    if (await q(db, 'SELECT 1 FROM doc_records WHERE number=?', number).first()) continue;
    const variablesForDoc = templateData({ ...context, number });
    const rendered = renderDocx(source, variablesForDoc);
    const file = await store.put(rendered);
    const snapshot = await store.seal({ variables: variablesForDoc, deal, customer, executor }, 'snapshot:' + documentId);
    const result = await db.batch([
      q(db, `INSERT INTO doc_records (id,deal_id,type,number,contract_id,total_minor,currency,due_date,contract_date,document_date,template_id,snapshot,created_at)
        SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? FROM doc_deals WHERE id=? AND revision=? AND deleted_at IS NULL
        ON CONFLICT DO NOTHING`, documentId, id, type, number, contract?.id ?? null, deal.total_minor, deal.currency, deal.due_date,
      contract?.contract_date || deal.contract_date, today, template.id, snapshot, timestamp(), id, deal.revision),
      q(db, 'INSERT INTO doc_versions (id,document_id,file_key,created_at,actor) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM doc_records WHERE id=? AND snapshot=?)',
        versionId, documentId, file, timestamp(), user.email, documentId, snapshot),
      audit(db, user, 'document_created', { deal: id, entity: documentId,
        guard: { sql: 'SELECT 1 FROM doc_versions WHERE id=?', values: [versionId] } }),
    ]);
    if (changed(result[0])) return { id: documentId, number };
    await store.discard(file);
    const same = await q(db, 'SELECT id,deal_id,type,number FROM doc_records WHERE id=?', documentId).first();
    if (same?.deal_id === id && same.type === type) return same;
    if (same) fail(409, 'Обновите страницу и повторите действие.');
    if (['contract','invoice'].includes(type) && await q(db, 'SELECT 1 FROM doc_records WHERE deal_id=? AND type=?', id, type).first()) {
      fail(409, 'Документ уже создан. Откройте его в карточке сделки.');
    }
    if (!(await q(db, 'SELECT 1 FROM doc_deals WHERE id=? AND revision=?', id, deal.revision).first())) fail(409, statusChanged);
  }
  fail(409, 'Номера уже заняты. Проверьте формат нумерации во вкладке «Шаблоны».');
}

async function regenerate(db, store, user, id, input) {
  const versionId = input.request_id ? idValue(input.request_id) : token();
  const doc = activeDeal(await mustFind(q(db, `SELECT d.*,t.file_key,a.deleted_at FROM doc_records d JOIN doc_template_versions t ON t.id=d.template_id
    JOIN doc_deals a ON a.id=d.deal_id WHERE d.id=?`, id), 'Документ'));
  const existing = await q(db, 'SELECT document_id FROM doc_versions WHERE id=?', versionId).first();
  if (existing?.document_id === id) return { id: versionId };
  if (existing) fail(409, 'Обновите страницу и повторите действие.');
  const [template, snapshot] = await Promise.all([store.get(doc.file_key), store.open(doc.snapshot, 'snapshot:' + id)]);
  const file = await store.put(renderDocx(template, snapshot.variables));
  const updates = await db.batch([
    q(db, `INSERT INTO doc_versions (id,document_id,file_key,created_at,actor) SELECT ?,?,?,?,?
      FROM doc_deals WHERE id=? AND deleted_at IS NULL ON CONFLICT(id) DO NOTHING`,
      versionId, id, file, timestamp(), user.email, doc.deal_id),
    audit(db, user, 'document_regenerated', { deal: doc.deal_id, entity: id,
      guard: { sql: 'SELECT 1 FROM doc_versions WHERE id=? AND file_key=?', values: [versionId, file] } }),
  ]);
  if (!changed(updates[0])) {
    await store.discard(file);
    if (!(await q(db, 'SELECT 1 FROM doc_versions WHERE id=? AND document_id=?', versionId, id).first())) fail(409, 'Обновите страницу и повторите действие.');
  }
  return { id: versionId };
}

async function updateReceipt(db, store, user, id, form) {
  const payment = activeDeal(await mustFind(q(db, `SELECT p.id,p.deal_id,p.details,d.deleted_at FROM doc_payments p
    JOIN doc_deals d ON d.id=p.deal_id WHERE p.id=?`, id), 'Платёж'));
  const original = await store.open(payment.details, 'payment:' + id);
  const receiptNumber = str(form.get('receipt_number'), 'Идентификатор чека НПД', 200);
  const sent = form.get('receipt_sent') === '1';
  const file = fileInput(form, 'file', false);
  const data = await store.seal({ ...original, receipt_number: receiptNumber }, 'payment:' + id);
  let uploaded;
  if (file) {
    const bytes = await fileBytes(file);
    uploaded = { ...(await attachment(bytes, file.name)), key: await store.put(bytes) };
  }
  const result = await db.batch([
    q(db, `UPDATE doc_payments SET details=?,receipt_sent=?,receipt_file=COALESCE(?,receipt_file),receipt_type=COALESCE(?,receipt_type),receipt_name=COALESCE(?,receipt_name)
      WHERE id=? AND details=? AND EXISTS (SELECT 1 FROM doc_deals d WHERE d.id=doc_payments.deal_id AND d.deleted_at IS NULL)`,
      data, Number(sent), uploaded?.key ?? null, uploaded?.mime ?? null, uploaded?.name ?? null, id, payment.details),
    audit(db, user, 'receipt_updated', { deal: payment.deal_id, entity: id,
      guard: { sql: 'SELECT 1 FROM doc_payments WHERE id=? AND details=?', values: [id, data] } }),
  ]);
  if (!changed(result[0])) {
    if (uploaded) await store.discard(uploaded.key);
    fail(409, 'Чек уже изменили. Откройте его заново.');
  }
  return { ok: true };
}

async function addPayment(db, store, user, id, form) {
  const payment = idValue(form.get('request_id') || token());
  const prior = await q(db, 'SELECT deal_id FROM doc_payments WHERE id=?', payment).first();
  if (prior?.deal_id === id) return { id: payment };
  if (prior) fail(409, 'Обновите форму платежа.');
  const { currency } = activeDeal(await mustFind(q(db, 'SELECT currency,deleted_at FROM doc_deals WHERE id=?', id), 'Сделка'));
  const amount = scaled(form.get('amount'), 'Сумма оплаты');
  const day = dateValue(form.get('paid_on'), 'Дата оплаты', true);
  if (!amount || day > dateKey()) fail(400, 'Укажите положительную сумму и дату оплаты не позднее сегодняшней.');
  const method = str(form.get('method'), 'Способ оплаты', 180, true);
  const receiptNumber = str(form.get('receipt_number'), 'Идентификатор чека НПД', 200);
  const receiptSent = form.get('receipt_sent') === '1';
  const uploaded = fileInput(form, 'file', false);
  const details = await store.seal({ method, receipt_number: receiptNumber }, 'payment:' + payment);
  let receipt;
  if (uploaded) {
    const bytes = await fileBytes(uploaded);
    receipt = { ...(await attachment(bytes, uploaded.name)), key: await store.put(bytes) };
  }
  const results = await db.batch([
    q(db, `INSERT INTO doc_payments (id,deal_id,currency,amount_minor,paid_on,details,receipt_sent,receipt_file,receipt_name,receipt_type,created_at)
      SELECT ?,?,?,?,?,?,?,?,?,?,? FROM doc_deals WHERE id=? AND currency=? AND deleted_at IS NULL ON CONFLICT(id) DO NOTHING`,
    payment, id, currency, amount, day, details, Number(receiptSent), receipt?.key ?? null, receipt?.name ?? null, receipt?.mime ?? null, timestamp(), id, currency),
    audit(db, user, 'payment_added', { deal: id, entity: payment, guard: { sql: 'SELECT 1 FROM doc_payments WHERE id=? AND details=?', values: [payment, details] } }),
  ]);
  if (!changed(results[0])) {
    if (receipt) await store.discard(receipt.key);
    if (!(await q(db, 'SELECT 1 FROM doc_payments WHERE id=? AND deal_id=?', payment, id).first())) fail(409, 'Сделку изменили. Откройте её заново.');
  }
  return { id: payment };
}

async function addSigned(db, store, user, version, form) {
  const doc = activeDeal(await mustFind(q(db, `SELECT d.deal_id,d.id,a.deleted_at FROM doc_versions v JOIN doc_records d ON v.document_id=d.id
    JOIN doc_deals a ON a.id=d.deal_id WHERE v.id=?`, version), 'Документ'));
  const input = fileInput(form, 'file');
  const id = idValue(form.get('request_id') || token());
  const current = await q(db, 'SELECT version_id FROM doc_signed_files WHERE id=?', id).first();
  if (current?.version_id === version) return { id };
  if (current) fail(409, 'Откройте форму загрузки заново.');
  const bytes = await fileBytes(input);
  const { name, mime } = await attachment(bytes, input.name);
  const file = await store.put(bytes);
  const results = await db.batch([
    q(db, `INSERT INTO doc_signed_files (id,version_id,file_key,original_name,mime_type,created_at,actor) SELECT ?,?,?,?,?,?,?
      FROM doc_deals WHERE id=? AND deleted_at IS NULL ON CONFLICT(id) DO NOTHING`,
      id, version, file, name, mime, timestamp(), user.email, doc.deal_id),
    audit(db, user, 'signed_uploaded', { deal: doc.deal_id, entity: doc.id,
      guard: { sql: 'SELECT 1 FROM doc_signed_files WHERE id=? AND file_key=?', values: [id, file] } }),
  ]);
  if (!changed(results[0])) {
    await store.discard(file);
    if (!(await q(db, 'SELECT 1 FROM doc_signed_files WHERE id=? AND version_id=?', id, version).first())) fail(409, 'Откройте форму загрузки заново.');
  }
  return { id };
}

async function documentsList(db, url) {
  const page = Number(url.searchParams.get('page') || '1');
  if (!Number.isInteger(page) || page < 1 || page > 10000) fail(400, 'Проверьте номер страницы.');
  const type = url.searchParams.get('type') || '';
  if (type) typeValue(type);
  const search = str(url.searchParams.get('q'), 'Поиск по номеру', 90).toUpperCase();
  const rows = await all(db, `SELECT r.id,r.type,r.number,r.deal_id,d.name AS deal_name,d.status,r.created_at,
    v.id AS version,EXISTS(SELECT 1 FROM doc_version_pdfs p WHERE p.version_id=v.id) AS pdf
    FROM doc_records r JOIN doc_deals d ON d.id=r.deal_id LEFT JOIN doc_versions v ON v.id=
      (SELECT id FROM doc_versions WHERE document_id=r.id ORDER BY created_at DESC,rowid DESC LIMIT 1)
    WHERE d.deleted_at IS NULL AND (?='' OR r.type=?) AND (?='' OR instr(upper(r.number),?)>0) ORDER BY r.created_at DESC,r.rowid DESC LIMIT 31 OFFSET ?`,
  type, type, search, search, (page - 1) * 30);
  return { items: rows.slice(0, 30), page, more: rows.length > 30 };
}

const safeNumber = (number) => number.replace(/[^\w.-]/g, '_');
async function dealBundle(db, store, id) {
  const docs = await all(db, `SELECT d.number,d.type,
    (SELECT file_key FROM doc_versions WHERE document_id=d.id ORDER BY created_at DESC,rowid DESC LIMIT 1) AS file_key
    FROM doc_records d WHERE d.deal_id=? ORDER BY d.created_at,d.rowid LIMIT 51`, id);
  if (!docs.length) fail(404, 'В сделке пока нет сформированных документов.');
  if (docs.length > 50) fail(413, 'В комплекте больше 50 документов. Скачайте нужные версии по отдельности.');
  let size = 0;
  const files = [];
  const filenames = new Set();
  for (const doc of docs) {
    const content = await store.get(doc.file_key);
    size += content.byteLength;
    if (size > maxBundle) fail(413, 'Комплект превышает 26 МБ. Скачайте нужные версии по отдельности.');
    const stem = safeNumber(doc.number) + '-' + doc.type;
    let filename = stem + '.docx';
    for (let suffix = 2; filenames.has(filename); suffix++) filename = stem + '-' + suffix + '.docx';
    filenames.add(filename);
    files.push([filename, content]);
  }
  return download(zipFiles(files), 'application/zip', 'NEFIO-' + id.slice(0, 8) + '.zip');
}

async function documentFile(db, store, env, version, url, format) {
  const doc = await mustFind(q(db, `SELECT d.number,d.type,v.file_key,p.file_key AS pdf_key
    FROM doc_versions v JOIN doc_records d ON d.id=v.document_id LEFT JOIN doc_version_pdfs p ON p.version_id=v.id
    WHERE v.id=?`, version), 'Версия документа');
  const filename = safeNumber(doc.number);
  if (format === 'docx') return download(await store.get(doc.file_key), docxMime, filename + '.docx');
  const inline = format === 'preview' || url.searchParams.get('inline') === '1';
  if (doc.pdf_key) return download(await store.get(doc.pdf_key, pdfLimit), 'application/pdf', filename + '.pdf', inline);
  const available = typeof env.DOCUMENT_PDF === 'function';
  if (!available && format === 'pdf') {
    fail(503, 'Серверная конвертация PDF здесь недоступна. Откройте DOCX в Word или LibreOffice для печати с исходной разметкой.');
  }
  const bytes = await store.get(doc.file_key);
  if (available) {
    let pdf;
    try { pdf = await env.DOCUMENT_PDF(bytes); }
    catch { if (format === 'pdf') fail(503, 'Не удалось создать PDF. Скачайте DOCX или повторите попытку.'); }
    if (pdf) {
      if (pdf.byteLength > pdfLimit) fail(413, 'PDF превышает 12 МБ.');
      const key = await store.put(pdf);
      const saved = await q(db, 'INSERT INTO doc_version_pdfs (version_id,file_key,created_at) VALUES (?,?,?) ON CONFLICT(version_id) DO NOTHING RETURNING file_key',
        version, key, timestamp()).first();
      if (!saved) {
        await store.discard(key);
        const winner = await mustFind(q(db, 'SELECT file_key FROM doc_version_pdfs WHERE version_id=?', version), 'PDF');
        pdf = await store.get(winner.file_key, pdfLimit);
      }
      return download(pdf, 'application/pdf', filename + '.pdf', inline);
    }
  }
  const title = documentTypes[doc.type].title + ' · ' + doc.number;
  return new Response(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(title)}</title><link rel="stylesheet" href="/assets/document-preview.css"><script src="/assets/document-print.js" defer></script>
    <nav aria-label="Действия с документом"><strong>${escapeHtml(title)}</strong><a href="./docx">Скачать DOCX</a><button type="button" id="print-document">Печать</button>
    <small>Предпросмотр текста и таблиц. Для печати с исходной разметкой откройте DOCX.</small></nav>${previewDocx(bytes)}</html>`, { headers: {
    ...noCache, 'Content-Type': 'text/html; charset=utf-8', 'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    'X-Robots-Tag': 'noindex, nofollow',
  } });
}

export async function documentsAPI(request, url, env, user, { body, readBodyBytes, json }) {
  if (user.role !== 'owner') fail(403, 'Документы доступны только владельцу NEFIO.');
  const db = env.DB;
  const store = documentStore(env);
  const [, , , section, id, action, extra, ...other] = url.pathname.split('/');
  if (other.length) fail(404, 'Раздел не найден.');
  const get = request.method === 'GET';
  const post = request.method === 'POST';
  const put = request.method === 'PUT';
  const input = () => body(request, 150000);
  const form = async () => {
    if (!request.headers.get('content-type')?.toLowerCase().startsWith('multipart/form-data;')) fail(415, 'Ожидалась форма с файлом.');
    const bytes = await readBodyBytes(request, fileLimit + 32768, 'Размер файла должен быть не больше 5 МБ.');
    try { return await new Response(bytes, { headers: { 'Content-Type': request.headers.get('content-type') } }).formData(); }
    catch { fail(400, 'Не удалось прочитать форму.'); }
  };
  if (section === 'meta' && !id && get) return json({
    types: documentTypes, statuses, customerTypes, customerFields, executorFields, dealFields, documentFields, variables, serviceVariables,
    currencies, defaults, today: dateKey(), pdf: typeof env.DOCUMENT_PDF === 'function',
    customers: await all(db, 'SELECT id,name,archived FROM doc_customers ORDER BY archived,name'),
    sites: await displayedSites(db), activeTemplates: await all(db, 'SELECT type FROM doc_templates'),
  });
  if (section === 'overview' && !id && get) return json(await dealOverview(db, url.searchParams));
  if (section === 'audit' && !id && get) return json(await all(db,
    'SELECT kind,created_at,actor,entity_id FROM doc_actions WHERE deal_id IS NULL ORDER BY created_at DESC,rowid DESC LIMIT 50'));
  if (section === 'customers') {
    if (!id && get) return json(await findCustomers(db, url.searchParams));
    if (!id && post) return json(await saveCustomer(db, store, user, await input()), 201);
    if (id && !action && get) return json(await customerById(db, store, idValue(id)));
    if (id && !action && put) return json(await saveCustomer(db, store, user, await input(), idValue(id)));
    if (action === 'archive' && !extra && put) return json(await archiveCustomer(db, user, idValue(id), await input()));
  }
  if (section === 'deals') {
    const origin = env.TAP_PUBLIC_ORIGIN || url.origin;
    if (!id && get) return json(await findDeals(db, url.searchParams));
    if (!id && post) return json(await saveDeal(db, store, user, await input()), 201);
    if (id && !action && get) return json(await getDeal(db, store, idValue(id), origin));
    if (id && !action && put) return json(await saveDeal(db, store, user, await input(), idValue(id)));
    if (id && !action && request.method === 'DELETE') return json(await changeDealDeletion(db, user, idValue(id), await input(), true));
    if (action === 'restore' && !extra && put) return json(await changeDealDeletion(db, user, idValue(id), await input(), false));
    if (action === 'status' && !extra && put) return json(await changeStatus(db, user, idValue(id), await input()));
    if (action === 'documents' && !extra && post) return json(await generate(db, store, user, idValue(id), await input(), origin), 201);
    if (action === 'payments' && !extra && post) return json(await addPayment(db, store, user, idValue(id), await form()), 201);
    if (action === 'bundle' && !extra && get) return dealBundle(db, store, idValue(id));
  }
  if (section === 'executor' && !id) {
    if (get) return json(await executorProfile(db, store));
    if (put) {
      await db.batch(await saveExecutor(db, store, user, await input()));
      return json({ ok: true });
    }
  }
  if (section === 'templates') {
    if (!id && get) return json({ versions: await listTemplates(db) });
    if (id === 'import' && !action && post) return json(await importOriginals(db, store, user, await form()), 201);
    if (id && !action && post) {
      const type = typeValue(id);
      const uploadForm = await form();
      const file = fileInput(uploadForm, 'file');
      if (!file.name.toLowerCase().endsWith('.docx')) fail(400, 'Выберите файл DOCX.');
      const bytes = await fileBytes(file);
      const schema = await inspectTemplate(bytes, optionalInput(uploadForm));
      const name = file.name.split(/[/\\]/).pop().slice(0, 200);
      await db.batch(await templateStatements(db, store, user, type, name, bytes, schema));
      return json({ schema }, 201);
    }
    if (id && action === 'check' && !extra && post) {
      typeValue(id);
      const checkForm = await form();
      const bytes = await fileBytes(fileInput(checkForm, 'file'));
      return json({ schema: await inspectTemplate(bytes, optionalInput(checkForm)) });
    }
    if (id && action && extra === 'restore' && put) {
      const version = await mustFind(q(db, 'SELECT id FROM doc_template_versions WHERE id=? AND type=?', idValue(action), typeValue(id)), 'Версия шаблона');
      await db.batch([
        q(db, 'UPDATE doc_templates SET active_version=? WHERE type=?', version.id, id),
        audit(db, user, 'template_restored', { entity: version.id }),
      ]);
      return json({ ok: true });
    }
    if (id && action && extra === 'docx' && get) {
      const version = await mustFind(q(db, 'SELECT file_key,original_name FROM doc_template_versions WHERE id=? AND type=?', idValue(action), typeValue(id)), 'Версия шаблона');
      return download(await store.get(version.file_key), docxMime, version.original_name);
    }
  }
  if (section === 'formats' && !id) {
    if (get) return json({ ...Object.fromEntries(Object.keys(documentTypes).map(type => [type, defaultFormat(type)])),
      ...Object.fromEntries((await all(db, 'SELECT type,pattern FROM doc_formats')).map(row => [row.type, row.pattern])) });
    if (put) return json(await setFormats(db, user, await input()));
  }
  if (section === 'records') {
    if (!id && get) return json(await documentsList(db, url));
    if (id && action === 'regenerate' && !extra && post) return json(await regenerate(db, store, user, idValue(id), await input()), 201);
  }
  if (section === 'versions' && id && !extra) {
    if (get && ['docx','pdf','preview'].includes(action)) return documentFile(db, store, env, idValue(id), url, action);
    if (post && action === 'signed') return json(await addSigned(db, store, user, idValue(id), await form()), 201);
  }
  if (section === 'signed' && id && !action && get) {
    const file = await mustFind(q(db, 'SELECT file_key,original_name,mime_type FROM doc_signed_files WHERE id=?', idValue(id)), 'Подписанный файл');
    return download(await store.get(file.file_key), file.mime_type, file.original_name);
  }
  if (section === 'payments' && id && action === 'receipt' && !extra) {
    if (put) return json(await updateReceipt(db, store, user, idValue(id), await form()));
    if (get) {
      const file = await mustFind(q(db, 'SELECT receipt_file,receipt_name,receipt_type FROM doc_payments WHERE id=? AND receipt_file IS NOT NULL', idValue(id)), 'Файл чека');
      return download(await store.get(file.receipt_file), file.receipt_type, file.receipt_name);
    }
  }
  fail(404, 'Раздел не найден.');
}
