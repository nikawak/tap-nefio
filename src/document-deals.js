import { bankFields, currencies, customerFields, customerTypes, dateKey, dateValue, defaults, dealFields, documentFields,
  executorFields, fail, fields, readServices, scaled, statuses, str } from './document-data.js';
import { all, audit, changed, identifier, mustFind, q, timestamp, token } from './document-store.js';

const editConflict = 'Запись уже изменили. Откройте её заново и проверьте данные.';
const documentInputs = Object.assign({}, ...Object.values(documentFields));
const customerSelect = 'c.id, c.kind, c.name, c.short_name, c.venue_name, c.archived, c.revision';
const dealSelect = 'd.id, d.name, d.status, d.currency, d.total_minor, d.contract_date, d.due_date, d.updated_at, c.name AS customer_name, s.name AS site_name';
const remaining = 'MAX(i.total_minor-COALESCE((SELECT SUM(p.amount_minor) FROM doc_payments p WHERE p.deal_id=i.deal_id AND p.currency=i.currency),0),0)';
const normalize = (text) => text.toLocaleLowerCase('ru').replace(/ё/g, 'е');
export const displayedSites = (db) => all(db, 'SELECT id, name, slug FROM sites ORDER BY name,id');

export async function customerById(db, store, id) {
  const { details, search_key, write_id, ...row } = await mustFind(q(db, 'SELECT * FROM doc_customers WHERE id=?', id), 'Контрагент');
  const [values, sites] = await Promise.all([store.open(details, 'customer:' + id),
    all(db, 'SELECT s.id,s.name,s.slug FROM doc_customer_sites cs JOIN sites s ON s.id=cs.site_id WHERE cs.customer_id=? ORDER BY s.name', id)]);
  return { ...row, details: values, sites };
}

function pageNumber(params) {
  const page = Number(params.get('page') || 1);
  if (!Number.isInteger(page) || page < 1 || page > 10000) fail(400, 'Проверьте номер страницы.');
  return page;
}

export async function findCustomers(db, params) {
  const page = pageNumber(params);
  const term = normalize(str(params.get('q'), 'Поиск', 150));
  const archive = params.get('archived') === '1' ? 1 : 0;
  const rows = await all(db, `SELECT ${customerSelect}, (SELECT group_concat(s.name, ', ') FROM doc_customer_sites cs JOIN sites s ON s.id=cs.site_id
    WHERE cs.customer_id=c.id) AS linked_sites FROM doc_customers c WHERE c.archived=? AND (?='' OR instr(c.search_key,?)>0)
    ORDER BY c.search_key,c.id LIMIT 31 OFFSET ?`, archive, term, term, (page - 1) * 30);
  return { items: rows.slice(0, 30), page, more: rows.length > 30 };
}

function revision(input) {
  if (!Number.isSafeInteger(input) || input < 1) fail(400, 'Обновите запись перед сохранением.');
  return input;
}
function createId(value) {
  if (value == null) return token();
  if (typeof value !== 'string' || !identifier.test(value)) fail(400, 'Откройте форму заново.');
  return value;
}

export async function saveCustomer(db, store, user, input, id = null) {
  if (!Object.hasOwn(customerTypes, input.kind)) fail(400, 'Выберите тип контрагента.');
  const name = str(input.name, input.kind === 'company' ? 'Полное наименование' : 'ФИО', 250, true);
  const shortName = input.kind === 'company' ? str(input.short_name, 'Сокращённое наименование', 250) : '';
  const venueName = str(input.venue_name, 'Название заведения', 250);
  const values = bankFields(input, customerFields);
  if (input.kind !== 'company') for (const key of ['representative', 'position', 'authority']) values[key] = '';
  if (!Array.isArray(input.site_ids) || input.site_ids.length > 100 || input.site_ids.some(value => typeof value !== 'string' || value.length > 150)) {
    fail(400, 'Проверьте список заведений.');
  }
  const linked = [...new Set(input.site_ids)];
  const linkedJson = JSON.stringify(linked);
  const sites = await all(db, 'SELECT id,name FROM sites WHERE id IN (SELECT value FROM json_each(?))', linkedJson);
  if (sites.length !== linked.length) fail(400, 'Одно из выбранных заведений недоступно.');
  const search = normalize([name, shortName, venueName, ...sites.map(site => site.name)].join(' '));
  const write = token();
  const customerId = id || createId(input.request_id);
  const encrypted = await store.seal(values, 'customer:' + customerId);
  const guard = { sql: 'SELECT 1 FROM doc_customers WHERE id=? AND write_id=?', values: [customerId, write] };
  const args = [input.kind, name, shortName, venueName, search, encrypted, write];
  const statements = [id
    ? q(db, 'UPDATE doc_customers SET kind=?,name=?,short_name=?,venue_name=?,search_key=?,details=?,write_id=?,revision=revision+1 WHERE id=? AND revision=?',
      ...args, id, revision(input.revision))
    : q(db, 'INSERT INTO doc_customers (kind,name,short_name,venue_name,search_key,details,write_id,id) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING', ...args, customerId),
  q(db, `DELETE FROM doc_customer_sites WHERE customer_id=? AND EXISTS (${guard.sql})`, customerId, ...guard.values),
  q(db, `INSERT INTO doc_customer_sites (customer_id,site_id) SELECT ?, value FROM json_each(?) WHERE EXISTS (${guard.sql})`, customerId, linkedJson, ...guard.values),
  audit(db, user, id ? 'customer_updated' : 'customer_created', { entity: customerId, guard })];
  if (!changed((await db.batch(statements))[0]) && id) fail(409, editConflict);
  return customerById(db, store, customerId);
}

export async function archiveCustomer(db, user, id, input) {
  if (typeof input.archived !== 'boolean') fail(400, 'Укажите действие.');
  const write = token();
  const results = await db.batch([
    q(db, 'UPDATE doc_customers SET archived=?,revision=revision+1,write_id=? WHERE id=? AND revision=?',
      Number(input.archived), write, id, revision(input.revision)),
    audit(db, user, input.archived ? 'customer_archived' : 'customer_restored', { entity: id,
      guard: { sql: 'SELECT 1 FROM doc_customers WHERE id=? AND write_id=?', values: [id, write] } }),
  ]);
  if (!changed(results[0])) fail(409, editConflict);
  return { ok: true };
}

export async function executorProfile(db, store) {
  const row = await q(db, 'SELECT details FROM doc_executor WHERE id=1').first();
  return row ? store.open(row.details, 'executor:1') : {};
}

export async function saveExecutor(db, store, user, input, onlyNew = false) {
  const values = bankFields(input, executorFields);
  if (!values.name) fail(400, 'Укажите ФИО исполнителя.');
  const encrypted = await store.seal(values, 'executor:1');
  return [
    q(db, 'INSERT INTO doc_executor (id,details) VALUES (1,?) ON CONFLICT(id) DO ' + (onlyNew ? 'NOTHING' : 'UPDATE SET details=excluded.details'), encrypted),
    audit(db, user, 'executor_saved', { guard: { sql: 'SELECT 1 FROM doc_executor WHERE id=1 AND details=?', values: [encrypted] } }),
  ];
}

export function filters(params, deleted = false) {
  const from = dateValue(params.get('from'), 'С даты');
  const to = dateValue(params.get('to'), 'По дату');
  if (from && to && from > to) fail(400, 'Начальная дата должна быть раньше конечной.');
  const status = params.get('status') || '';
  const customer = params.get('customer') || '';
  if (status && !Object.hasOwn(statuses, status)) fail(400, 'Выберите существующий статус.');
  if (customer && !identifier.test(customer)) fail(400, 'Выберите существующего контрагента.');
  const date = (field) => ({ sql: `(?='' OR ${field}>=?) AND (?='' OR ${field}<=?)`, args: [from, from, to, to] });
  const visibility = deleted ? 'd.deleted_at IS NOT NULL' : 'd.deleted_at IS NULL';
  return { base: { sql: visibility + " AND (?='' OR d.status=?) AND (?='' OR d.customer_id=?)", args: [status, status, customer, customer] }, date, customer };
}

export async function findDeals(db, params) {
  const deleted = params.get('deleted') === '1';
  const { base, date } = filters(params, deleted);
  const range = date('d.contract_date');
  const page = pageNumber(params);
  const rows = await all(db, `SELECT ${dealSelect},d.deleted_at FROM doc_deals d JOIN doc_customers c ON c.id=d.customer_id LEFT JOIN sites s ON s.id=d.site_id
    WHERE ${base.sql} AND ${range.sql} ORDER BY d.updated_at DESC,d.id LIMIT 31 OFFSET ?`, ...base.args, ...range.args, (page - 1) * 30);
  return { items: rows.slice(0, 30), page, more: rows.length > 30, deleted };
}

export async function dealOverview(db, params) {
  const { base, date, customer } = filters(params);
  const rows = (select, join, field, suffix = '', values = []) => {
    const range = date(field);
    return all(db, `SELECT ${select} FROM doc_deals d ${join} WHERE ${base.sql} AND ${range.sql} ${suffix}`, ...base.args, ...range.args, ...values);
  };
  const today = dateKey();
  const [
    [counts], [counterparties], signed, revenue, invoices, attention,
  ] = await Promise.all([
    rows("COUNT(CASE WHEN d.status NOT IN ('completed','rejected') THEN 1 END) AS active,COUNT(CASE WHEN d.status='completed' THEN 1 END) AS completed",
      '', 'd.contract_date'),
    all(db, "SELECT COUNT(*) AS count FROM doc_customers WHERE archived=0 AND (?='' OR id=?)", customer, customer),
    rows('SUM(d.signed_total_minor) AS amount,d.signed_currency AS currency', '', 'd.signed_date',
      'AND d.signed_date IS NOT NULL GROUP BY d.signed_currency'),
    rows('SUM(p.amount_minor) AS amount,p.currency', 'JOIN doc_payments p ON p.deal_id=d.id', 'p.paid_on', 'GROUP BY p.currency'),
    rows(`i.currency, COUNT(*) AS count, SUM(${remaining}) AS amount,
      SUM(CASE WHEN i.due_date<>'' AND i.due_date<'${today}' THEN 1 ELSE 0 END) AS overdue`,
      "JOIN doc_records i ON i.deal_id=d.id AND i.type='invoice'", 'i.document_date', 'AND ' + remaining + '>0 GROUP BY i.currency'),
    rows(`${dealSelect}, EXISTS(SELECT 1 FROM doc_records i WHERE i.deal_id=d.id AND i.type='invoice'
      AND i.due_date<>'' AND i.due_date<'${today}' AND ${remaining}>0) AS overdue`,
      'JOIN doc_customers c ON c.id=d.customer_id LEFT JOIN sites s ON s.id=d.site_id', 'd.contract_date',
      "AND d.status NOT IN ('completed','rejected') AND (d.status IN ('lead','terms','awaiting_payment') OR overdue) ORDER BY overdue DESC,d.updated_at LIMIT 15"),
  ]);
  return { ...counts, customers: counterparties.count, signed, revenue,
    invoices: invoices.reduce((sum, invoice) => sum + invoice.count, 0), overdue: invoices.reduce((sum, invoice) => sum + invoice.overdue, 0),
    outstanding: invoices.map(({ currency, amount }) => ({ currency, amount })), attention };
}

export async function basicDeal(db, store, id, publicOrigin) {
  const { details, write_id, slug, ...row } = await mustFind(q(db, `SELECT d.*,s.name AS site_name,s.slug FROM doc_deals d
    LEFT JOIN sites s ON s.id=d.site_id WHERE d.id=?`, id), 'Сделка');
  const [data, services] = await Promise.all([store.open(details, 'deal:' + id),
    all(db, 'SELECT * FROM doc_services WHERE deal_id=? ORDER BY position', id)]);
  return { ...row, details: data, services, site_url: slug ? publicOrigin + '/' + slug : '' };
}

export function activeDeal(row) {
  if (row.deleted_at) fail(409, 'Сделка удалена. Восстановите её, чтобы внести изменения.');
  return row;
}

export async function changeDealDeletion(db, user, id, input, deleted) {
  if (deleted && input.confirmed !== true) fail(400, 'Подтвердите удаление сделки.');
  const current = await mustFind(q(db, 'SELECT revision,deleted_at FROM doc_deals WHERE id=?', id), 'Сделка');
  if (revision(input.revision) !== current.revision) fail(409, editConflict);
  if (Boolean(current.deleted_at) === deleted) return { ok: true };
  const write = token();
  const now = timestamp();
  const result = await db.batch([
    q(db, 'UPDATE doc_deals SET deleted_at=?,updated_at=?,write_id=?,revision=revision+1 WHERE id=? AND revision=?',
      deleted ? now : null, now, write, id, input.revision),
    audit(db, user, deleted ? 'deal_deleted' : 'deal_restored', { deal: id,
      guard: { sql: 'SELECT 1 FROM doc_deals WHERE id=? AND write_id=?', values: [id, write] } }),
  ]);
  if (!changed(result[0])) fail(409, editConflict);
  return { ok: true };
}

export async function saveDeal(db, store, user, input, id = null) {
  const name = str(input.name, 'Название сделки', 250, true);
  if (!currencies.includes(input.currency)) fail(400, 'Выберите валюту.');
  const customer = str(input.customer_id, 'Контрагент', 36, true);
  if (!identifier.test(customer)) fail(400, 'Выберите контрагента.');
  const site = str(input.site_id, 'Заведение', 150) || null;
  const contractDate = dateValue(input.contract_date, 'Дата договора', true);
  const due = dateValue(input.due_date, 'Дата оплаты по счёту');
  const services = readServices(input.services);
  const discount = scaled(input.discount || '0', 'Скидка');
  const total = services.reduce((sum, service) => sum + service.total, 0) - discount;
  if (total < 0) fail(400, 'Скидка превышает стоимость услуг.');
  if (total > 1000000000) fail(400, 'Итоговая стоимость должна быть не больше 10 000 000.');
  const data = fields({ ...defaults, ...input }, { ...dealFields, ...documentInputs });
  data.proposal_valid_until = dateValue(data.proposal_valid_until, 'Предложение действительно до');
  if (data.site_url) {
    let url;
    try { url = new URL(data.site_url); } catch { fail(400, 'Укажите ссылку на страницу NEFIO.'); }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) fail(400, 'Укажите ссылку на страницу NEFIO.');
  }
  const dealId = id || createId(input.request_id);
  const write = token();
  const encrypted = await store.seal(data, 'deal:' + dealId);
  const current = id ? activeDeal(await mustFind(q(db, 'SELECT customer_id,site_id,currency,revision,deleted_at FROM doc_deals WHERE id=?', id), 'Сделка')) : null;
  const account = await mustFind(q(db, 'SELECT archived FROM doc_customers WHERE id=?', customer), 'Контрагент');
  if (account.archived && current?.customer_id !== customer) fail(400, 'Восстановите контрагента из архива или выберите действующего.');
  if (site && (current?.customer_id !== customer || current.site_id !== site) &&
    !await q(db, 'SELECT 1 FROM doc_customer_sites WHERE site_id=? AND customer_id=?', site, customer).first()) fail(400, 'Привяжите заведение к контрагенту.');
  if (current && revision(input.revision) !== current.revision) fail(409, editConflict);
  const changesIdentity = current && (current.customer_id !== customer || current.currency !== input.currency);
  if (changesIdentity && await q(db, 'SELECT 1 FROM doc_records WHERE deal_id=? UNION ALL SELECT 1 FROM doc_payments WHERE deal_id=? LIMIT 1', id, id).first()) {
    fail(409, 'После оформления документа или оплаты сменить контрагента или валюту можно в новой сделке.');
  }
  const guard = { sql: 'SELECT 1 FROM doc_deals WHERE id=? AND write_id=?', values: [dealId, write] };
  const args = [customer, site, name, input.currency, discount, total, contractDate, due, encrypted, timestamp(), write];
  const identityGuard = changesIdentity ? ' AND NOT EXISTS (SELECT 1 FROM doc_records WHERE deal_id=doc_deals.id) AND NOT EXISTS (SELECT 1 FROM doc_payments WHERE deal_id=doc_deals.id)' : '';
  const result = await db.batch([
    id ? q(db, 'UPDATE doc_deals SET customer_id=?,site_id=?,name=?,currency=?,discount_minor=?,total_minor=?,contract_date=?,due_date=?,details=?,updated_at=?,write_id=?,revision=revision+1 WHERE id=? AND revision=? AND deleted_at IS NULL' + identityGuard,
      ...args, id, input.revision)
      : q(db, "INSERT INTO doc_deals (customer_id,site_id,name,currency,discount_minor,total_minor,contract_date,due_date,details,updated_at,write_id,id,status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'lead') ON CONFLICT(id) DO NOTHING", ...args, dealId),
    q(db, `DELETE FROM doc_services WHERE deal_id=? AND EXISTS (${guard.sql})`, dealId, ...guard.values),
    q(db, `INSERT INTO doc_services (deal_id,position,name,description,unit,quantity_milli,price_minor,total_minor)
      SELECT ?,json_extract(value,'$.position'),json_extract(value,'$.name'),json_extract(value,'$.description'),
      json_extract(value,'$.unit'),json_extract(value,'$.quantity'),json_extract(value,'$.price'),json_extract(value,'$.total') FROM json_each(?) WHERE EXISTS (${guard.sql})`,
    dealId, JSON.stringify(services), ...guard.values),
    audit(db, user, id ? 'deal_updated' : 'deal_created', { deal: dealId, to: id ? null : 'lead', guard }),
  ]);
  if (!changed(result[0]) && id) fail(409, editConflict);
  return { id: dealId };
}

export async function changeStatus(db, user, id, input) {
  if (!Object.hasOwn(statuses, input.status)) fail(400, 'Выберите статус сделки.');
  const current = activeDeal(await mustFind(q(db, 'SELECT status,revision,deleted_at FROM doc_deals WHERE id=?', id), 'Сделка'));
  if (revision(input.revision) !== current.revision) fail(409, editConflict);
  if (current.status === input.status) return { ok: true };
  if (['contract_signed','act_signed','paid'].includes(input.status) && input.confirmed !== true) fail(400, 'Подтвердите изменение статуса.');
  const signed = input.status === 'contract_signed';
  const write = token();
  const amounts = q(db, `UPDATE doc_deals SET status=?,updated_at=?,write_id=?,revision=revision+1,
    signed_date=CASE WHEN ?=1 THEN COALESCE(signed_date,?) ELSE signed_date END,
    signed_total_minor=CASE WHEN ?=1 THEN COALESCE(signed_total_minor,(SELECT total_minor FROM doc_records WHERE deal_id=? AND type='contract'),total_minor) ELSE signed_total_minor END,
    signed_currency=CASE WHEN ?=1 THEN COALESCE(signed_currency,(SELECT currency FROM doc_records WHERE deal_id=? AND type='contract'),currency) ELSE signed_currency END
    WHERE id=? AND revision=? AND deleted_at IS NULL`, input.status, timestamp(), write, Number(signed), dateKey(), Number(signed), id, Number(signed), id, id, input.revision);
  const result = await db.batch([amounts, audit(db, user, 'status_changed', { deal: id, from: current.status, to: input.status,
    guard: { sql: 'SELECT 1 FROM doc_deals WHERE id=? AND write_id=?', values: [id, write] } })]);
  if (!changed(result[0])) fail(409, editConflict);
  return { ok: true };
}
