const base = '/api/documents';
const panel = '/admin/documents';
const tabs = { overview: 'Обзор', customers: 'Контрагенты', deals: 'Сделки', records: 'Документы', templates: 'Шаблоны', executor: 'Реквизиты исполнителя' };
const logLabels = {
  deal_created: 'Создана сделка', deal_updated: 'Сделка отредактирована', status_changed: 'Изменён статус',
  deal_deleted: 'Сделка удалена', deal_restored: 'Сделка восстановлена',
  document_created: 'Сформирован документ', document_regenerated: 'Повторно сформирован документ', signed_uploaded: 'Загружен подписанный экземпляр',
  payment_added: 'Зафиксирована оплата', receipt_updated: 'Обновлён чек',
  customer_created: 'Создан контрагент', customer_updated: 'Обновлён контрагент', customer_archived: 'Контрагент архивирован',
  customer_restored: 'Контрагент восстановлен', executor_saved: 'Сохранены реквизиты исполнителя', template_uploaded: 'Загружен шаблон',
  template_restored: 'Восстановлен шаблон', formats_updated: 'Изменён формат нумерации',
};
const html = (value) => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const numeric = new Intl.NumberFormat('ru', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const quantityFormat = new Intl.NumberFormat('ru', { maximumFractionDigits: 3 });
const dateTime = new Intl.DateTimeFormat('ru', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Minsk' });
const date = (value) => value ? value.split('-').reverse().join('.') : '—';
const when = (value) => value ? dateTime.format(new Date(value)) : '—';
const amount = (minor, currency) => numeric.format(minor / 100) + ' ' + currency;
const amountInput = (minor) => minor == null ? '' : (minor / 100).toFixed(2);
const href = (tab, id = '') => panel + (tab === 'overview' ? '' : '/' + tab) + (id ? '/' + id : '');
const deletedDealsPath = href('deals') + '?deleted=1';
const pageUrl = (tab, params) => href(tab) + (String(params) ? '?' + String(params) : '');
const attr = (name, value) => value ? ` ${name}="${html(value)}"` : '';
const link = (label, url, type = 'secondary', options = 'data-nav') => `<a class="button ${type}" href="${html(url)}" ${options}>${html(label)}</a>`;
const action = (label, name, id = '', type = 'secondary', extra = '') => `<button class="button ${type}" type="button" data-doc-action="${name}"${attr('data-id', id)} ${extra}>${html(label)}</button>`;
const alert = '<p class="form-error" data-doc-error role="alert"></p>';
const submitButton = (label = 'Сохранить', style = 'primary') => `<button class="button ${style}" type="submit">${html(label)}</button>`;
const footer = (label, style) => alert + '<div class="form-footer"><button class="button secondary" type="button" data-action="close-dialog">Отмена</button>' + submitButton(label, style) + '</div>';
const badge = (status, meta) => `<span class="doc-status" data-status="${html(status)}">${html(meta.statuses[status])}</span>`;
const options = (values, selected) => Object.entries(values).map(([key, label]) => `<option value="${html(key)}" ${key === (selected ?? '') ? 'selected' : ''}>${html(label)}</option>`).join('');
const formLayout = (content) => `<div class="form-grid doc-fields">${content}</div>`;
const blank = (message) => `<p class="doc-empty">${html(message)}</p>`;
const fileInput = (label = 'Файл', accept = '.docx,.pdf,.jpg,.jpeg,.png', required = true) => `<label>${label}<input type="file" name="file" accept="${accept}" ${required ? 'required' : ''}></label>`;
const row = (title, subtitle, controls) => `<li class="doc-row"><div><strong>${title}</strong>${subtitle ? `<p>${subtitle}</p>` : ''}</div>${controls ? `<div class="doc-actions">${controls}</div>` : ''}</li>`;
const rows = (items, fallback) => items ? `<ul class="doc-rows">${items}</ul>` : blank(fallback);
const section = (title, content, controls = '') => `<section class="panel doc-panel"><div class="doc-heading"><h2>${title}</h2>${controls}</div>${content}</section>`;
function tabsMarkup(active) {
  const links = Object.entries(tabs).map(([tab, title]) => {
    const current = active === tab ? ' class="selected" aria-current="page"' : '';
    const executor = tab === 'executor';
    const label = executor ? '<span>Реквизиты<span class="doc-tab-extension"> исполнителя</span></span>' : title;
    return `<a href="${href(tab)}" data-nav${current}${executor ? attr('aria-label', title) : ''}>${label}</a>`;
  });
  return `<nav class="tabs doc-tabs" aria-label="Документы">${links.join('')}</nav>`;
}
const input = ([label, max], name, value = '', opts = {}) => {
  const attributes = `name="${name}"${max ? ` maxlength="${max}"` : ''}${opts.required ? ' required' : ''}`;
  const control = opts.area || max > 500
    ? `<textarea ${attributes} rows="2">${html(value)}</textarea>`
    : `<input ${attributes} type="${opts.type || 'text'}"${attr('inputmode', opts.mode)}${attr('placeholder', opts.placeholder)} value="${html(value)}">`;
  return `<label${opts.area || max > 500 ? ' class="doc-full"' : ''}>${html(label)}${control}</label>`;
};
const fields = (schema, values, excludes = []) => Object.entries(schema).filter(([key]) => !excludes.includes(key))
  .map(([key, def]) => input(def, key, values[key], { type: key === 'email' ? 'email' : key === 'proposal_valid_until' ? 'date' : 'text' })).join('');
const select = (label, name, values, selected) => `<label>${label}<select name="${name}">${options(values, selected)}</select></label>`;

export function documentRoute(tab, id) {
  return { tab: Object.hasOwn(tabs, tab) ? tab : 'overview', id: tab === 'deals' ? id : '' };
}

export function createDocumentPanel({ api, navigate, load, showModal: openModal, modal, toast, currentRoute }) {
  const call = (path, method, body) => api(base + path, { method, body });
  const showModal = (title, content, wide = false) => openModal(title, content, wide ? 'doc-dialog wide' : 'doc-dialog');
  let dealCustomerRequest = 0;
  const here = () => currentRoute().name === 'documents';
  const save = async (label, destination) => {
    if (modal.open) modal.close();
    toast(label);
    if (!here()) return;
    if (destination) navigate(destination);
    else await load();
  };
  const reportCustomers = (meta) => Object.fromEntries(meta.customers.map(customer => [customer.id, customer.name + (customer.archived ? ' (архив)' : '')]));

  function filterForm(tab, meta) {
    const params = new URLSearchParams(location.search);
    const report = ['overview','deals'].includes(tab);
    const customer = tab === 'customers';
    const search = customer || tab === 'records';
    const deleted = tab === 'deals' && params.get('deleted') === '1';
    const canReset = Array.from(params.keys()).some(key => key !== 'deleted');
    const activeFilters = ['from', 'to', 'status', 'customer'].filter(key => params.get(key)).length;
    const showReportFilters = activeFilters || !globalThis.matchMedia?.('(max-width: 720px)').matches;
    const form = `<form class="form-stack doc-filter ${report ? 'doc-filter-report' : 'doc-filter-search'}" data-doc-form="filter" data-tab="${tab}">${report ? [
      input(['С даты', 10], 'from', params.get('from'), { type: 'date' }),
      input(['По дату', 10], 'to', params.get('to'), { type: 'date' }),
      select('Статус', 'status', { '': 'Все статусы', ...meta.statuses }, params.get('status')),
      select('Контрагент', 'customer', { '': 'Все контрагенты', ...reportCustomers(meta) }, params.get('customer')),
    ].join('') : ''}${search ? input([customer ? 'Контрагент или заведение' : 'Номер документа', 150], 'q', params.get('q'),
      { type: 'search', placeholder: customer ? 'Поиск по названию' : 'Поиск по номеру' }) : ''}
    ${tab === 'records' ? select('Тип документа', 'type', { '': 'Все типы', ...Object.fromEntries(Object.entries(meta.types).map(([key, item]) => [key, item.title])) }, params.get('type')) : ''}
    ${customer ? select('Записи', 'archived', { '': 'Действующие', 1: 'Архив' }, params.get('archived')) : ''}
    ${deleted ? '<input type="hidden" name="deleted" value="1">' : ''}
    <div class="doc-filter-actions"><button class="button secondary" type="submit">${search ? 'Найти' : 'Применить'}</button>
    ${canReset ? link('Сбросить', deleted ? deletedDealsPath : href(tab)) : ''}</div></form>`;
    return report ? `<details class="doc-report-filters" ${showReportFilters ? 'open' : ''}><summary>Фильтры${activeFilters ? ` <span class="doc-filter-count">${activeFilters}</span>` : ''}</summary>${form}</details>` : form;
  }

  function pagination(tab, data) {
    if (data.page === 1 && !data.more) return '';
    const pageLink = (offset, label) => {
      const params = new URLSearchParams(location.search);
      params.set('page', data.page + offset);
      return link(label, pageUrl(tab, params));
    };
    return `<nav class="doc-actions doc-pages" aria-label="Страницы результатов">${data.page > 1 ? pageLink(-1, 'Назад') : ''}<span>Страница ${data.page}</span>
      ${data.more ? pageLink(1, 'Дальше') : ''}</nav>`;
  }

  function dealRows(items, meta) {
    return items.map(deal => row(`<a class="doc-record-link" href="${href('deals', deal.id)}" data-nav>${html(deal.name)}</a>`,
      [html(deal.customer_name), html(deal.site_name), html(date(deal.contract_date))].filter(Boolean).join(' · '),
      (deal.deleted_at ? `<span class="doc-overdue">Удалена ${html(when(deal.deleted_at))}</span>` : badge(deal.status, meta))
      + `<strong>${html(amount(deal.total_minor, deal.currency))}</strong>`
      + (deal.overdue ? '<span class="doc-overdue">Просрочка</span>' : ''))).join('');
  }

  function overview(data, meta) {
    const totals = (items) => (items.length ? items : [{ amount: 0, currency: 'BYN' }]).map(item =>
      `<span class="doc-metric-amount">${html(numeric.format(item.amount / 100))} <small>${html(item.currency)}</small></span>`).join('');
    const metrics = [
      ['Заключённые договоры', totals(data.signed), '', true], ['Полученная выручка', totals(data.revenue), '', true],
      ['Активные сделки', data.active], ['Завершённые сделки', data.completed],
      ['Неоплаченные счета', data.invoices, totals(data.outstanding)], ['Просроченные платежи', data.overdue],
      ['Контрагенты', data.customers],
    ].map(([label, value, note, finance]) => `<article class="panel metric${finance ? ' doc-finance-metric' : ''}"><span class="metric-head">${label}</span>
      <strong class="metric-number">${finance ? value : html(value)}</strong>${note ? `<span class="metric-foot">${note}</span>` : ''}</article>`).join('');
    return `<div class="doc-stack"><header class="doc-title doc-overview-title"><h1>Обзор</h1>
      ${action(data.customers ? 'Новая сделка' : 'Добавить контрагента', data.customers ? 'new-deal' : 'new-customer', '', 'primary')}</header>
      ${filterForm('overview', meta)}<div class="metrics doc-metrics">${metrics}</div>
      ${section('Сделки, требующие внимания', rows(dealRows(data.attention, meta), 'В выбранном периоде таких сделок нет.'))}
      ${data.customers ? '' : section('Подготовка', '<div class="doc-actions">' + link('Реквизиты исполнителя', href('executor')) + link('Шаблоны', href('templates')) + '</div>')}</div>`;
  }

  function customers(data, meta) {
    return section('Контрагенты', filterForm('customers', meta) + rows(data.items.map(item => row(html(item.name),
      [meta.customerTypes[item.kind], item.short_name, item.venue_name, item.linked_sites].filter(Boolean).map(html).join(' · '),
      action('Открыть', 'edit-customer', item.id) + (item.archived ? '' : action('Новая сделка', 'new-deal', item.id)))).join(''),
    'Контрагенты по этому запросу не найдены.') + pagination('customers', data), action('Добавить контрагента', 'new-customer', '', 'primary'));
  }

  function documentLinks(version, meta, pdf = false) {
    const path = base + '/versions/' + version;
    return link('Просмотр', path + '/preview', 'secondary', 'target="_blank" rel="noopener" aria-label="Предпросмотр и печать"') +
      link('DOCX', path + '/docx', 'secondary', 'download') + (meta.pdf || pdf ? link('PDF', path + '/pdf', 'secondary', 'download') : '');
  }

  function documentIndex(data, meta) {
    return section('Сформированные документы', filterForm('records', meta) + rows(data.items.map(item => row(
      `<a class="doc-record-link" href="${href('deals', item.deal_id)}#document-${item.id}" data-nav>${html(item.number)}</a>`,
      [meta.types[item.type].title, item.deal_name, when(item.created_at)].map(html).join(' · '),
      item.version ? documentLinks(item.version, meta, item.pdf) : '')).join(''), 'Сформированные документы пока не найдены.') + pagination('records', data));
  }

  function templatePage(data, meta) {
    const grouped = Object.keys(meta.types).map(type => {
      const versions = data.versions.filter(version => version.type === type);
      return `<div class="doc-template"><div>${html(meta.types[type].title)}<small>${versions.length ? html(versions.find(v => v.active)?.original_name || '') : 'Шаблон не загружен'}</small></div>
        ${action(versions.length ? 'Заменить' : 'Загрузить DOCX', 'upload-template', type)}
        ${versions.length ? `<details class="doc-full"><summary>Версии и переменные (${versions.length})</summary>${rows(versions.map(version => row(
          html(version.original_name), html(when(version.created_at) + ' · ' + version.actor + (version.active ? ' · Активная версия' : '')),
          action('Переменные', 'template-vars', version.id) + link('DOCX', base + '/templates/' + type + '/' + version.id + '/docx', 'secondary', 'download') +
          (version.active ? '' : action('Восстановить', 'restore-template', version.id)))).join(''), '')}</details>` : ''}</div>`;
    }).join('');
    return `<div class="doc-stack">
      ${section('Шаблоны DOCX', '<p class="doc-muted">Загрузите комплект NEFIO v3 или подготовьте свой DOCX. После замены шаблона готовые документы сохранят свои версии.</p>' + grouped,
        '<div class="doc-actions">' + action('Загрузить оригиналы ZIP', 'import-templates', '', 'primary') + action('Список переменных', 'all-vars') + '</div>')}
      ${section('Нумерация', `<form class="form-stack" data-doc-form="formats">
        <p class="doc-muted">Используйте <code>{year}</code> для года и <code>{seq:4}</code> для номера из четырёх цифр, например <code>NF-{year}-{seq:4}</code>.</p>
        ${formLayout(Object.entries(meta.types).map(([key, item]) => input([item.title, 45], key, data.formats[key], { required: true })).join(''))}
        ${alert}<div class="doc-actions">${submitButton('Сохранить форматы')}</div></form>`)}
      ${section('Действия в разделе', rows(data.audit.map(event => row(html(logLabels[event.kind] || event.kind), html(when(event.created_at) + ' · ' + event.actor))).join(''), 'Действий пока нет.'))}
      </div>`;
  }

  function executor(data, meta) {
    return section('Реквизиты исполнителя', `<form class="form-stack" data-doc-form="executor">
      ${formLayout(input(meta.executorFields.name, 'name', data.name, { required: true }) + fields(meta.executorFields, data, ['name']))}
      ${alert}<div class="doc-actions">${submitButton('Сохранить реквизиты')}</div></form>`);
  }

  function detailsList(entries) {
    return `<dl class="doc-details">${entries.filter(([, value]) => value).map(([label, value]) => `<div><dt>${html(label)}</dt><dd>${html(value)}</dd></div>`).join('')}</dl>`;
  }

  function dealPage(deal, meta) {
    const { customer, payments, documents, services } = deal;
    if (deal.deleted_at) {
      return `<div class="doc-stack">
        <div class="doc-title"><div><a class="doc-record-link" href="${deletedDealsPath}" data-nav>Удалённые сделки</a>
        <h1>${html(deal.name)}</h1><p class="doc-muted">${html(customer.name)} · Удалена ${html(when(deal.deleted_at))}</p></div>
        <div class="doc-actions">${action('Восстановить сделку', 'restore-deal', '', 'primary')}</div></div>
        </div>`;
    }
    const active = new Set(meta.activeTemplates.map(item => item.type));
    const contract = documents.find(item => item.type === 'contract');
    const haveOnce = new Set(documents.filter(item => ['contract','invoice'].includes(item.type)).map(item => item.type));
    const creation = Object.entries(meta.types).filter(([type]) => !haveOnce.has(type)).map(([type, definition]) => {
      const reason = !active.has(type) ? 'Загрузите шаблон' : definition.linked && !contract ? 'Сначала создайте договор' : '';
      return action(definition.create, 'generate', type, type === 'contract' ? 'primary' : 'secondary', reason ? `disabled title="${reason}"` : '');
    }).join('');
    const versionRow = (version, latest = false) => row(
      (latest ? 'Последняя версия · ' : 'Версия от ') + html(when(version.created_at)), html(version.actor),
      documentLinks(version.id, meta, version.pdf) + action('Подписанный файл', 'sign', version.id, 'secondary', 'aria-label="Загрузить подписанный документ"')
      + version.signed.map(file => link(file.original_name, base + '/signed/' + file.id, 'secondary', 'download')).join(''));
    const docFiles = documents.map(doc => `<section class="doc-template doc-document" id="document-${doc.id}">
      <div><h3>${html(meta.types[doc.type].title)} <span>${html(doc.number)}</span></h3>
      <small>${html(date(doc.document_date))}${doc.contract_id ? ` · Договор <a class="doc-record-link" href="#document-${doc.contract_id}">${html(doc.contract_number)}</a>` : ''}</small></div>
      <div class="doc-actions">${action('Повторная генерация', 'regenerate', doc.id)}</div>
      ${doc.versions.length ? `<ul class="doc-rows doc-full">${versionRow(doc.versions[0], true)}</ul>` : ''}
      ${doc.versions.length > 1 ? `<details class="doc-full doc-older-versions"><summary>Предыдущие версии (${doc.versions.length - 1})</summary>
        <ul class="doc-rows">${doc.versions.slice(1).map(version => versionRow(version)).join('')}</ul></details>` : ''}</section>`).join('');
    return `<div class="doc-stack">
      <div class="doc-title"><div><a class="doc-record-link" href="${href('deals')}" data-nav>Все сделки</a><h1>${html(deal.name)}</h1>
      <div class="doc-actions">${badge(deal.status, meta)}<strong>${html(amount(deal.total_minor, deal.currency))}</strong></div></div>
      <div class="doc-actions">${action('Изменить статус', 'status', '', 'secondary')}${action('Редактировать', 'edit-deal', '', 'primary')}
      ${action('Удалить сделку', 'delete-deal', '', 'secondary doc-delete-action')}</div></div>
      <div class="doc-columns">
      ${section('Клиент', detailsList([['Контрагент', customer.name], ['Тип', meta.customerTypes[customer.kind]],
        ['Заведение', deal.site_name || customer.venue_name], ...Object.entries(customer.details).filter(([key]) => key !== 'notes').map(([key, value]) => [meta.customerFields[key]?.[0], value])]),
      action('Карточка контрагента', 'edit-customer', customer.id))}
      ${section('Услуги и сроки', rows(services.map(service => row(html(service.name),
        html([service.description, quantityFormat.format(service.quantity_milli / 1000) + ' ' + service.unit + ' × ' + amount(service.price_minor, deal.currency)].filter(Boolean).join(' · ')),
        '<strong>' + html(amount(service.total_minor, deal.currency)) + '</strong>')).join(''), 'Услуги ещё не добавлены.') +
        detailsList([['Скидка', amount(deal.discount_minor, deal.currency)], ['Дата договора', date(deal.contract_date)],
          ['Оплатить до', date(deal.due_date)], ...Object.entries(meta.dealFields).filter(([key]) => !['notes','hosting_period_genitive'].includes(key)).map(([key, [label]]) => [label, deal.details[key]])]))}
      </div>
      ${section('Документы сделки', '<div class="doc-actions doc-generation">' + creation + '</div><p class="form-error" data-generation-error role="alert"></p>' +
        (!contract && active.size ? '<p class="doc-muted">Для ТЗ, акта, счёта, допсоглашения и инструкции сначала оформите договор.</p>' : '') +
        (!active.size ? '<p class="doc-muted">Для генерации загрузите <a class="doc-record-link" data-nav href="' + href('templates') + '">шаблоны DOCX</a>.</p>' : '') +
        (docFiles || blank('Документы ещё не сформированы.')),
      documents.length ? link('Скачать комплект ZIP', base + '/deals/' + deal.id + '/bundle', 'secondary', 'download') : '')}
      ${section('Оплата', detailsList([['Получено', amount(deal.paid_minor, deal.currency)], ['Остаток по сделке', amount(deal.balance_minor, deal.currency)],
        ...(deal.invoice ? [['Остаток по счёту ' + deal.invoice.number, amount(deal.invoice.balance_minor, deal.invoice.currency)]] : [])]) +
        rows(payments.map(payment => row(html(amount(payment.amount_minor, payment.currency)),
          html([date(payment.paid_on), payment.method, payment.receipt_number, payment.receipt_sent ? 'Чек передан' : 'Чек не передан'].filter(Boolean).join(' · ')),
          action('Изменить данные чека', 'receipt', payment.id) + (payment.receipt_name
            ? link('Скачать чек', base + '/payments/' + payment.id + '/receipt', 'secondary', 'download') : ''))).join(''), 'Платежи ещё не внесены.'),
        action('Отметить оплату', 'payment', '', 'primary'))}
      ${section('Внутренние заметки', deal.details.notes ? '<p class="doc-note">' + html(deal.details.notes) + '</p>' : blank('Заметок пока нет.'))}
      ${section('История действий', rows(deal.actions.map(event => row(html(logLabels[event.kind] || event.kind),
        [when(event.created_at), event.actor, meta.statuses[event.from_status], meta.statuses[event.to_status]].filter(Boolean).map(html).join(' · '))).join(''), 'Действий пока нет.'))}
      </div>`;
  }

  function content(current, result) {
    const { meta, data } = result;
    let markup;
    if (current.tab === 'overview') markup = overview(data, meta);
    if (current.tab === 'customers') markup = customers(data, meta);
    if (current.tab === 'deals') markup = current.id ? dealPage(data, meta) : section(data.deleted ? 'Удалённые сделки' : 'Сделки', filterForm('deals', meta) +
      rows(dealRows(data.items, meta), data.deleted ? 'Удалённые сделки по этому запросу не найдены.' : 'Сделки по этому запросу не найдены.') + pagination('deals', data),
      data.deleted ? link('Все сделки', href('deals')) : '<div class="doc-actions">' + link('Удалённые', deletedDealsPath) + action('Новая сделка', 'new-deal', '', 'primary') + '</div>');
    if (current.tab === 'records') markup = documentIndex(data, meta);
    if (current.tab === 'templates') markup = templatePage(data, meta);
    if (current.tab === 'executor') markup = executor(data, meta);
    return '<div class="doc-area">' + tabsMarkup(current.tab) + markup + '</div>';
  }

  function customerDialog(meta, item = {}) {
    const company = !item.kind || item.kind === 'company';
    const linked = new Set(item.sites?.map(site => site.id));
    const siteChecks = meta.sites.map(site => `<label class="check-label"><input type="checkbox" name="site_ids" value="${html(site.id)}" ${linked.has(site.id) ? 'checked' : ''}>
      ${html(site.name)} <small>/${html(site.slug)}</small></label>`).join('');
    showModal(item.id ? item.name : 'Новый контрагент', `<form class="form-stack" data-doc-form="customer"${attr('data-id', item.id)}${attr('data-revision', item.revision)}>
      ${formLayout(select('Тип контрагента', 'kind', meta.customerTypes, item.kind || 'company') +
        `<label><span data-customer-name>${company ? 'Полное наименование' : 'ФИО'}</span><input name="name" required maxlength="250" value="${html(item.name)}"></label>` +
        '<div data-company' + (company ? '' : ' hidden') + '>' + input(['Сокращённое наименование', 250], 'short_name', item.short_name) + '</div>' +
        input(['Название заведения', 250], 'venue_name', item.venue_name) + fields(meta.customerFields, item.details || {}, ['representative','position','authority','notes']) +
        ['representative','position','authority'].map(key => '<div data-company' + (company ? '' : ' hidden') + '>' + input(meta.customerFields[key], key, item.details?.[key]) + '</div>').join(''))}
      ${siteChecks ? '<fieldset class="doc-site-checks"><legend>Мини-сайты NEFIO</legend>' + siteChecks + '</fieldset>' : ''}
      ${input(meta.customerFields.notes, 'notes', item.details?.notes)}
      ${alert}<div class="form-footer doc-form-footer">${item.id
        ? action(item.archived ? 'Восстановить' : 'В архив', 'archive', item.id, 'secondary', 'data-revision="' + item.revision + '" data-archived="' + item.archived + '"')
        : '<button type="submit" class="button secondary" value="deal">Сохранить и создать сделку</button>'}
      ${submitButton()}</div></form>`);
  }

  function servicesRow(item = {}) {
    return `<div class="doc-service" data-doc-service>
      ${input(['Услуга', 250], 'service_name', item.name, { required: true })}${input(['Количество', 14], 'service_quantity', item.quantity_milli == null ? '1' : item.quantity_milli / 1000, { mode: 'decimal', required: true })}
      ${input(['Ед.', 30], 'service_unit', item.unit || 'усл.')}${input(['Цена', 14], 'service_price', amountInput(item.price_minor), { mode: 'decimal', placeholder: '0,00' })}
      ${action('Убрать', 'remove-service')}${input(['Описание услуги', 1500], 'service_description', item.description)}</div>`;
  }
  const starterServices = [{ name: 'Создание, настройка и размещение страницы NEFIO' }, { name: 'Разработка графического макета' }];
  const siteOptions = (customer, current = '') => {
    const sites = customer?.sites || [];
    return { '': 'Выбрать позже', ...Object.fromEntries(sites.map(site => [site.id, site.name])),
      ...(current && !sites.some(site => site.id === current) ? { [current]: 'Ранее выбранное заведение' } : {}) };
  };

  function updateTotal(form) {
    const asInteger = (value, places) => {
      const source = value.trim().replace(',', '.');
      if (!new RegExp(`^\\d{1,10}(?:\\.\\d{1,${places}})?$`).test(source)) return 0;
      const [whole, fraction = ''] = source.split('.');
      return Number(whole) * 10 ** places + Number(fraction.padEnd(places, '0'));
    };
    const total = [...form.querySelectorAll('[data-doc-service]')].reduce((sum, item) => {
      const quantity = asInteger(item.querySelector('[name="service_quantity"]').value, 3);
      const price = asInteger(item.querySelector('[name="service_price"]').value, 2);
      return sum + Math.floor((quantity * price + 500) / 1000);
    }, 0) - asInteger(form.elements.discount.value, 2);
    form.querySelector('output').textContent = total < 0 ? 'Проверьте размер скидки' : amount(total, form.elements.currency.value);
  }

  function dealDialog(meta, deal = {}, customer) {
    const data = { ...meta.defaults, ...deal.details };
    const ids = meta.customers.filter(item => !item.archived || deal.customer_id === item.id);
    const selected = deal.customer_id || customer?.id || '';
    const selectedSite = deal.id ? deal.site_id || '' : customer?.sites.length === 1 ? customer.sites[0].id : '';
    showModal(deal.id ? 'Редактировать сделку' : 'Новая сделка', `<form class="form-stack" data-doc-form="deal"${attr('data-id', deal.id)}${attr('data-revision', deal.revision)}>
      ${formLayout(select('Контрагент', 'customer_id', { '': 'Выберите контрагента', ...Object.fromEntries(ids.map(item => [item.id, item.name])) }, selected) +
        select('Заведение', 'site_id', siteOptions(customer, selectedSite), selectedSite) +
        input(['Название сделки', 250], 'name', deal.name || customer?.venue_name || customer?.name, { required: true }) +
        select('Валюта', 'currency', Object.fromEntries(meta.currencies.map(key => [key, key])), deal.currency || meta.defaults.currency) +
        input(['Дата договора', 10], 'contract_date', deal.contract_date || meta.today, { type: 'date', required: true }) +
        input(['Дата оплаты по счёту', 10], 'due_date', deal.due_date, { type: 'date' }))}
      <fieldset class="doc-fieldset"><legend>Услуги</legend><div class="doc-stack" data-doc-services>${(deal.services || starterServices).map(servicesRow).join('')}</div>
      <div class="doc-actions">${action('Добавить услугу', 'add-service')}</div>
      ${formLayout(input(['Скидка', 14], 'discount', amountInput(deal.discount_minor), { mode: 'decimal', placeholder: '0,00' }) +
        '<div class="doc-total"><span>Итого</span><output aria-live="polite"></output></div>')}</fieldset>
      <details class="doc-form-details" ${deal.id ? '' : 'open'}><summary>Работы, сроки и условия оплаты</summary>
      ${formLayout(fields(meta.dealFields, data, ['notes','hosting_period_genitive']) + input(meta.dealFields.hosting_period_genitive,
        'hosting_period_genitive', data.hosting_period_genitive, { placeholder: 'Например, 3 лет' }))}</details>
      ${Object.entries(meta.documentFields).map(([type, definitions]) => `<details class="doc-form-details"><summary>${html(meta.types[type].title)}</summary>
        ${formLayout(fields(definitions, type === 'act' ? { ...data, site_url: undefined } : data, type === 'act' ? ['site_url'] : []))}</details>`).join('')}
      ${input(meta.dealFields.notes, 'notes', data.notes)}${footer(deal.id ? 'Сохранить' : 'Сохранить черновик')}</form>`, true);
    updateTotal(modal.querySelector('form'));
  }

  function variableTable(entries, optional = []) {
    return `<dl class="doc-variables">${Object.entries(entries).map(([key, label]) => `<div><dt><code>{{${html(key)}}}</code></dt>
      <dd>${html(label)}${optional.includes(key) ? ' · Необязательная' : ''}</dd></div>`).join('')}</dl>`;
  }

  function paymentDialog(deal, meta, payment) {
    showModal(payment ? 'Данные чека НПД' : 'Отметить оплату', `<form class="form-stack" data-doc-form="${payment ? 'receipt' : 'payment'}"${attr('data-id', payment?.id || deal.id)}>
      ${payment ? '' : formLayout(input(['Полученная сумма, ' + deal.currency, 14], 'amount', amountInput(deal.balance_minor), { mode: 'decimal', required: true }) +
        input(['Дата оплаты', 10], 'paid_on', meta.today, { type: 'date', required: true }) + input(['Способ оплаты', 180], 'method', 'Банковский перевод', { required: true }))}
      ${input(['Идентификатор чека НПД', 200], 'receipt_number', payment?.receipt_number)}
      ${fileInput(payment?.receipt_name ? 'Заменить файл чека' : 'Файл чека', undefined, false)}
      <label class="check-label"><input type="checkbox" name="receipt_sent" value="1" ${payment?.receipt_sent ? 'checked' : ''}>Чек НПД передан заказчику</label>
      <p class="doc-muted">Загрузите чек, сформированный в «Профдоходе».</p>${footer()}</form>`);
  }

  async function onClick(trigger, current, result) {
    if (!result) return;
    const { meta, data } = result;
    const { docAction: name, id } = trigger.dataset;
    try {
      if (name === 'new-customer') return customerDialog(meta);
      if (name === 'edit-customer') {
        trigger.disabled = true;
        const customer = await call('/customers/' + id);
        if (trigger.isConnected) customerDialog(meta, customer);
        return;
      }
      if (name === 'archive') return showModal(trigger.dataset.archived === '1' ? 'Восстановить контрагента' : 'Архивировать контрагента',
        `<form class="form-stack" data-doc-form="archive" data-id="${html(id)}" data-archived="${html(trigger.dataset.archived)}" data-revision="${html(trigger.dataset.revision)}">
        <p>${trigger.dataset.archived === '1' ? 'Контрагент снова появится в списке для новых сделок.' : 'Контрагент будет скрыт из списка для новых сделок. Его сделки и документы останутся доступны.'}</p>${footer('Подтвердить')}</form>`);
      if (name === 'new-deal') {
        if (!meta.customers.some(item => !item.archived) && !id) return customerDialog(meta);
        trigger.disabled = true;
        const customer = id ? await call('/customers/' + id) : undefined;
        if (trigger.isConnected) dealDialog(meta, {}, customer);
        return;
      }
      if (name === 'edit-deal') return dealDialog(meta, data, data.customer);
      if (name === 'delete-deal') return showModal('Удалить сделку', `<form class="form-stack" data-doc-form="delete-deal"
        data-id="${html(data.id)}" data-revision="${html(data.revision)}">
        <p>Сделка «${html(data.name)}» уйдёт из списка и статистики. Её можно будет восстановить из раздела «Удалённые».</p>
        ${footer('Удалить сделку', 'danger-button')}</form>`);
      if (name === 'restore-deal') {
        trigger.disabled = true;
        await call('/deals/' + data.id + '/restore', 'PUT', { revision: data.revision });
        return save('Сделка восстановлена');
      }
      if (name === 'add-service') {
        const services = trigger.form.querySelector('[data-doc-services]');
        if (services.children.length >= 50) return toast('Можно добавить до 50 услуг.', 'close');
        services.insertAdjacentHTML('beforeend', servicesRow());
        services.lastElementChild.querySelector('input').focus();
        return;
      }
      if (name === 'remove-service') {
        trigger.closest('[data-doc-service]').remove();
        updateTotal(modal.querySelector('form'));
        return;
      }
      if (name === 'status') return showModal('Статус сделки', `<form class="form-stack" data-doc-form="status" data-id="${data.id}" data-revision="${data.revision}">
        ${select('Новый статус', 'status', meta.statuses, data.status)}<label class="check-label" data-status-confirm hidden>
        <input type="checkbox" name="confirmed">Подтверждаю, что документ подписан или оплата получена</label>${footer('Сохранить статус')}</form>`);
      if (name === 'generate') {
        trigger.disabled = true;
        const message = trigger.closest('.doc-panel').querySelector('[data-generation-error]');
        message.textContent = '';
        try {
          const requestId = trigger.dataset.requestId ||= crypto.randomUUID();
          const doc = await call('/deals/' + current.id + '/documents', 'POST', { type: id, request_id: requestId });
          await save('Создан документ ' + doc.number);
        } catch (error) { message.textContent = error.message; }
        return;
      }
      if (name === 'regenerate') return showModal('Повторная генерация', `<form class="form-stack" data-doc-form="regenerate" data-id="${html(id)}">
        <p>Будет создана ещё одна версия с тем же номером, шаблоном и реквизитами, которые использовались при выпуске.</p>${footer('Повторить генерацию')}</form>`);
      if (name === 'sign') return showModal('Загрузить подписанный документ', `<form class="form-stack" data-doc-form="signed" data-id="${html(id)}">
        ${fileInput('Подписанный экземпляр')}<p class="doc-muted">Доступны PDF, DOCX, JPG и PNG до 5 МБ.</p>${footer('Загрузить')}</form>`);
      if (name === 'payment' || name === 'receipt') return paymentDialog(data, meta, id ? data.payments.find(item => item.id === id) : null);
      if (name === 'upload-template') return showModal(meta.types[id].title, `<form class="form-stack" data-doc-form="template" data-id="${id}">
        ${fileInput('Шаблон DOCX', '.docx')}${input(['Необязательные переменные через запятую', 4000], 'optional')}
        <p class="doc-muted">Используйте имена переменных без фигурных скобок. Проверка покажет поля, распознанные в файле.</p><div data-template-result></div>${alert}
        <div class="form-footer"><button class="button secondary" type="submit" value="check">Проверить</button>${submitButton('Загрузить и активировать')}</div></form>`);
      if (name === 'import-templates') return showModal('Загрузить комплект NEFIO v3', `<form class="form-stack" data-doc-form="import">
        ${fileInput('Архив с семью оригиналами', '.zip')}<label class="check-label"><input type="checkbox" name="executor" value="1" checked>
        Заполнить реквизиты исполнителя из оригинала, если их ещё нет</label>
        <p class="doc-muted">Семь подготовленных шаблонов станут активными. Предыдущие версии сохранятся.</p>${footer('Загрузить комплект')}</form>`);
      if (name === 'all-vars' || name === 'template-vars') {
        const allVariables = { ...meta.variables, ...meta.serviceVariables };
        const version = name === 'template-vars' && data.versions.find(item => item.id === id);
        return showModal('Переменные шаблона', `<div class="form-stack doc-variable-panel">
          ${version ? variableTable(Object.fromEntries(version.schema.used.map(key => [key, allVariables[key]])), version.schema.optional)
            : '<p>Для табличной части поставьте <code>{{#services}}</code> в первой ячейке строки и <code>{{/services}}</code> в последней.</p>' + variableTable(allVariables)}</div>`);
      }
      if (name === 'restore-template') {
        const version = data.versions.find(item => item.id === id);
        return showModal('Восстановить версию шаблона', `<form class="form-stack" data-doc-form="restore-template" data-id="${id}" data-type="${version.type}">
          <p>Версия от ${html(when(version.created_at))} станет активной для новых документов.</p>${footer('Восстановить')}</form>`);
      }
    } catch (error) {
      if (here()) toast(error.message, 'close');
    } finally { trigger.disabled = false; }
  }

  async function onSubmit(event, form, result) {
    event.preventDefault();
    const { docForm: name, id, revision, tab } = form.dataset;
    const fields = new FormData(form);
    if (fields.get('file')?.size === 0) fields.delete('file');
    if (name === 'filter') {
      const params = new URLSearchParams([...fields].filter(([, value]) => value));
      navigate(pageUrl(tab, params));
      return;
    }
    const parsed = Object.fromEntries(fields);
    const error = form.querySelector('[data-doc-error]');
    const submit = [...form.querySelectorAll('button[type="submit"]')];
    submit.forEach(button => { button.disabled = true; });
    error.textContent = '';
    const requestId = () => form.dataset.requestId ||= crypto.randomUUID();
    try {
      if (name === 'customer') {
        const customer = await call('/customers' + (id ? '/' + id : ''), id ? 'PUT' : 'POST',
          { ...parsed, site_ids: fields.getAll('site_ids'), revision: Number(revision), ...(id ? {} : { request_id: requestId() }) });
        if (event.submitter?.value === 'deal') {
          const index = result.meta.customers.findIndex(item => item.id === customer.id);
          if (index >= 0) result.meta.customers[index] = customer;
          else result.meta.customers.push(customer);
          toast('Контрагент сохранён');
          return dealDialog(result.meta, {}, customer);
        }
        return save('Контрагент сохранён');
      }
      if (name === 'archive') {
        const archived = form.dataset.archived !== '1';
        await call('/customers/' + id + '/archive', 'PUT', { archived, revision: Number(revision) });
        return save(archived ? 'Контрагент архивирован' : 'Контрагент восстановлен');
      }
      if (name === 'deal') {
        const services = [...form.querySelectorAll('[data-doc-service]')].map(item => Object.fromEntries([...item.querySelectorAll('[name]')]
          .map(control => [control.name.replace('service_', ''), control.value || (control.name === 'service_price' ? '0' : '')])));
        const deal = await call('/deals' + (id ? '/' + id : ''), id ? 'PUT' : 'POST',
          { ...parsed, services, revision: Number(revision), ...(id ? {} : { request_id: requestId() }) });
        return save(id ? 'Сделка сохранена' : 'Черновик сохранён', id ? undefined : href('deals', deal.id));
      }
      if (name === 'status') {
        await call('/deals/' + id + '/status', 'PUT', { status: parsed.status, revision: Number(revision), confirmed: fields.has('confirmed') });
        return save('Статус обновлён');
      }
      if (name === 'delete-deal') {
        await call('/deals/' + id, 'DELETE', { revision: Number(revision), confirmed: true });
        return save('Сделка удалена', href('deals'));
      }
      if (name === 'executor') {
        await call('/executor', 'PUT', parsed);
        return save('Реквизиты сохранены');
      }
      if (name === 'formats') {
        await call('/formats', 'PUT', parsed);
        return save('Форматы сохранены');
      }
      if (name === 'template') {
        const check = event.submitter?.value === 'check';
        const response = await call('/templates/' + id + (check ? '/check' : ''), 'POST', fields);
        if (check) {
          const variables = { ...result.meta.variables, ...result.meta.serviceVariables };
          form.querySelector('[data-template-result]').innerHTML = '<p role="status">Шаблон прошёл проверку</p>' +
            variableTable(Object.fromEntries(response.schema.used.map(key => [key, variables[key]])), response.schema.optional);
          return;
        }
        return save('Шаблон активирован');
      }
      if (name === 'import') {
        const response = await call('/templates/import', 'POST', fields);
        return save('Загружено шаблонов: ' + response.count);
      }
      if (name === 'restore-template') {
        await call('/templates/' + form.dataset.type + '/' + id + '/restore', 'PUT', {});
        return save('Версия шаблона восстановлена');
      }
      if (name === 'regenerate') {
        await call('/records/' + id + '/regenerate', 'POST', { request_id: requestId() });
        return save('Создана новая версия');
      }
      if (name === 'signed') {
        fields.set('request_id', requestId());
        await call('/versions/' + id + '/signed', 'POST', fields);
        return save('Подписанный файл загружен');
      }
      if (name === 'payment') {
        fields.set('request_id', requestId());
        await call('/deals/' + id + '/payments', 'POST', fields);
        return save('Оплата зафиксирована');
      }
      if (name === 'receipt') {
        await call('/payments/' + id + '/receipt', 'PUT', fields);
        return save('Данные чека обновлены');
      }
    } catch (failure) {
      error.textContent = failure.message;
    } finally { submit.forEach(button => { button.disabled = false; }); }
  }

  function onInput(event) {
    const control = event.target;
    if (control.form?.dataset.docForm === 'deal' && /^(service_|discount$|currency$)/.test(control.name)) updateTotal(control.form);
  }
  async function onChange(event) {
    const control = event.target;
    const form = control.form;
    if (form?.dataset.docForm === 'customer' && control.name === 'kind') {
      const company = control.value === 'company';
      for (const field of form.querySelectorAll('[data-company]')) field.hidden = !company;
      form.querySelector('[data-customer-name]').textContent = company ? 'Полное наименование' : 'ФИО';
    }
    if (form?.dataset.docForm === 'status' && control.name === 'status') {
      const required = ['contract_signed','act_signed','paid'].includes(control.value);
      form.querySelector('[data-status-confirm]').hidden = !required;
      form.elements.confirmed.checked = false;
      form.elements.confirmed.required = required;
    }
    if (form?.dataset.docForm !== 'deal' || control.name !== 'customer_id') return;
    const request = ++dealCustomerRequest;
    form.elements.site_id.innerHTML = options(siteOptions(), '');
    if (!control.value) return;
    try {
      const customer = await call('/customers/' + control.value);
      if (request !== dealCustomerRequest || !form.isConnected) return;
      const selected = customer.sites.length === 1 ? customer.sites[0].id : '';
      form.elements.site_id.innerHTML = options(siteOptions(customer), selected);
      if (!form.elements.name.value) form.elements.name.value = customer.venue_name || customer.name;
    } catch (error) { form.querySelector('[data-doc-error]').textContent = error.message; }
  }

  return {
    async load(current, signal) {
      const path = '/' + current.tab + (current.id ? '/' + encodeURIComponent(current.id) : '') + location.search;
      const [meta, data, formats, audit] = await Promise.all([
        api(base + '/meta', { signal }), api(base + path, { signal }),
        current.tab === 'templates' ? api(base + '/formats', { signal }) : null,
        current.tab === 'templates' ? api(base + '/audit', { signal }) : null,
      ]);
      return { meta, data: formats ? { ...data, formats, audit } : data };
    },
    content, onClick, onSubmit, onInput, onChange,
  };
}
