export const documentTypes = {
  contract: { title: 'Договор оказания услуг', create: 'Создать договор', prefix: 'NF' },
  invoice: { title: 'Счёт на оплату', create: 'Создать счёт', prefix: 'INV', linked: true },
  act: { title: 'Акт оказанных услуг', create: 'Создать акт', prefix: 'ACT', linked: true },
  brief: { title: 'Техническое задание', create: 'Создать техническое задание', prefix: 'TZ', linked: true },
  amendment: { title: 'Дополнительное соглашение', create: 'Создать дополнительное соглашение', prefix: 'DS', linked: true },
  proposal: { title: 'Коммерческое предложение', create: 'Создать коммерческое предложение', prefix: 'KP' },
  instructions: { title: 'Инструкция по оплате', create: 'Создать инструкцию по оплате', prefix: 'PAY', linked: true },
};

export const statuses = {
  lead: 'Потенциальный клиент',
  negotiations: 'Переговоры',
  terms: 'Согласование условий',
  contract_ready: 'Договор подготовлен',
  contract_signed: 'Договор подписан',
  working: 'В работе',
  work_done: 'Работа выполнена',
  act_signed: 'Акт подписан',
  awaiting_payment: 'Ожидается оплата',
  paid: 'Оплачено',
  completed: 'Сделка завершена',
  rejected: 'Отказ',
};

export const customerTypes = { company: 'Юридическое лицо', entrepreneur: 'ИП', person: 'Физическое лицо' };
export const defaults = {
  currency: 'BYN', execution_deadline: '3 рабочих дня', hosting_period: '3 года',
  payment_deadline: '5 рабочих дней после подписания акта', payment_terms: 'Без предоплаты.',
  subscription_terms: 'без абонентской платы', act_remarks: 'нет', brief_other: '—', brief_override: '—',
};
export const customerFields = {
  unp: ['УНП', 9], address: ['Юридический адрес / адрес', 600],
  representative: ['ФИО подписанта', 250], position: ['Должность подписанта', 150],
  authority: ['Основание полномочий', 400], bank: ['Наименование банка', 250],
  iban: ['IBAN', 34], bic: ['BIC', 11], phone: ['Телефон', 40], email: ['Электронная почта', 254],
  contact: ['Контактное лицо', 250], notes: ['Внутренние заметки', 4000],
};
export const executorFields = {
  name: ['ФИО', 250], npd_status: ['Статус плательщика НПД', 200],
  ...Object.fromEntries(['unp', 'address', 'phone', 'email', 'bank', 'iban', 'bic'].map(key => [key, customerFields[key]])),
};
export const dealFields = {
  description: ['Описание работ', 4000], execution_deadline: ['Срок выполнения работ', 400],
  payment_deadline: ['Срок оплаты', 400], hosting_period: ['Срок обеспечения работы страницы', 400],
  payment_terms: ['Условия оплаты', 2000], additional_terms: ['Дополнительные условия', 4000],
  subscription_terms: ['Условия абонентской платы', 400],
  hosting_period_genitive: ['Срок размещения в родительном падеже', 400],
  notes: ['Внутренние комментарии', 4000],
};
export const documentFields = {
  act: {
    act_period: ['Период выполнения работ', 250], site_url: ['Адрес страницы NEFIO', 800],
    act_deliverables: ['Переданные макеты и файлы', 1000], act_work: ['Выполненные работы и предоставленные доступы', 2000],
    act_remarks: ['Замечания при приёмке', 1000],
  },
  brief: {
    site_url: ['Адрес страницы NEFIO', 800], brief_other: ['Дополнительные функции', 1000],
    brief_materials: ['Оформление и материалы', 2000], brief_access: ['Доступ и права редактирования', 2000],
    layout_size: ['Размер макета в мм', 150], layout_format: ['Формат файла макета', 150],
    layout_design: ['Цвета, логотип и текст макета', 2000], layout_link: ['Ссылка или QR-код', 1000],
    layout_revisions: ['Количество вариантов и правок', 150], brief_override: ['Особые условия срока выполнения', 500],
  },
  amendment: {
    amendment_changes: ['Согласованные изменения', 3000], amendment_work: ['Дополнительные работы и результат', 3000],
    amendment_amount: ['Новая стоимость или доплата', 150], amendment_payment_terms: ['Порядок оплаты допработ', 2000],
  },
  proposal: { proposal_valid_until: ['Предложение действительно до', 10] },
};
const wordForms = {
  BYN: [['белорусский рубль', 'белорусских рубля', 'белорусских рублей'], ['копейка','копейки','копеек']],
  RUB: [['российский рубль', 'российских рубля', 'российских рублей'], ['копейка','копейки','копеек']],
  USD: [['доллар США','доллара США','долларов США'], ['цент','цента','центов']],
  EUR: [['евро','евро','евро'], ['цент','цента','центов']],
  KZT: [['тенге','тенге','тенге'], ['тиын','тиына','тиынов']],
};
export const currencies = Object.keys(wordForms);
export const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
export const dateKey = (date = new Date()) => dayFormat.format(date);
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Minsk', year: 'numeric', month: '2-digit', day: '2-digit' });

export function str(value, label, max, required = false) {
  if (value == null) value = '';
  if (typeof value !== 'string' || value.length > max || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/u.test(value) || (required && !value.trim())) {
    fail(400, `Проверьте поле «${label}».`);
  }
  return value.trim();
}

export function fields(input, definitions) {
  return Object.fromEntries(Object.entries(definitions).map(([field, [label, limit]]) => [field, str(input[field], label, limit)]));
}

export function bankFields(input, definitions) {
  const values = fields(input, definitions);
  if (values.unp) {
    values.unp = values.unp.toUpperCase();
    if (!/^[A-Z0-9]{9}$/.test(values.unp)) fail(400, 'УНП должен содержать 9 цифр или латинских букв.');
  }
  if (values.iban) {
    values.iban = values.iban.replace(/\s/g, '').toUpperCase();
    const iban = values.iban;
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban) || (iban.startsWith('BY') && iban.length !== 28)) fail(400, 'Проверьте IBAN.');
    let remainder = 0;
    for (const char of iban.slice(4) + iban.slice(0, 4)) {
      remainder = (remainder * (char >= 'A' ? 100 : 10) + (char >= 'A' ? char.charCodeAt(0) - 55 : Number(char))) % 97;
    }
    if (remainder !== 1) fail(400, 'Проверьте контрольные цифры IBAN.');
  }
  if (values.bic) {
    values.bic = values.bic.toUpperCase();
    if (!/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(values.bic)) fail(400, 'BIC должен содержать 8 или 11 символов.');
  }
  if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) fail(400, 'Проверьте адрес электронной почты.');
  return values;
}

export function dateValue(value, label, required = false) {
  const result = str(value, label, 10, required);
  const time = Date.parse(result + 'T00:00:00Z');
  if (result && (!/^\d{4}-\d{2}-\d{2}$/.test(result) || !Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== result)) {
    fail(400, `Проверьте дату «${label}».`);
  }
  return result;
}

export function scaled(value, label, places = 2, max = 1000000000) {
  const source = String(value ?? '').trim().replace(',', '.');
  if (!new RegExp(`^\\d{1,10}(?:\\.\\d{1,${places}})?$`).test(source)) fail(400, `Проверьте поле «${label}».`);
  const [whole, fraction = ''] = source.split('.');
  const amount = Number(whole) * 10 ** places + Number(fraction.padEnd(places, '0'));
  if (amount > max) fail(400, `Слишком большое значение в поле «${label}».`);
  return amount;
}

export function readServices(input) {
  if (!Array.isArray(input) || input.length > 50) fail(400, 'Можно добавить до 50 услуг.');
  return input.map((service, i) => {
    if (!service || typeof service !== 'object' || Array.isArray(service)) fail(400, 'Проверьте перечень услуг.');
    const name = str(service.name, `Услуга ${i + 1}`, 250, true);
    const description = str(service.description, 'Описание услуги', 1500);
    const unit = str(service.unit, 'Единица измерения', 30) || 'усл.';
    const quantity = scaled(service.quantity || '1', 'Количество', 3, 10000000);
    if (!quantity) fail(400, 'Количество должно быть больше нуля.');
    const price = scaled(service.price ?? '0', 'Цена');
    const total = Math.floor((quantity * price + 500) / 1000);
    if (total > 1000000000) fail(400, 'Сумма позиции должна быть не больше 10 000 000.');
    return { position: i + 1, name, description, unit, quantity, price, total };
  });
}

export const money = (minor) => (minor / 100).toFixed(2).replace('.', ',');
const ones = ['','один','два','три','четыре','пять','шесть','семь','восемь','девять'];
const teens = ['десять','одиннадцать','двенадцать','тринадцать','четырнадцать','пятнадцать','шестнадцать','семнадцать','восемнадцать','девятнадцать'];
const tens = ['','','двадцать','тридцать','сорок','пятьдесят','шестьдесят','семьдесят','восемьдесят','девяносто'];
const hundreds = ['','сто','двести','триста','четыреста','пятьсот','шестьсот','семьсот','восемьсот','девятьсот'];
const plural = (number, forms) => forms[number % 100 >= 11 && number % 100 <= 14 ? 2 : number % 10 === 1 ? 0 : [2,3,4].includes(number % 10) ? 1 : 2];
function triplet(number, feminine = false) {
  const last = number % 10;
  const tail = number % 100;
  const unit = feminine && last <= 2 ? ['', 'одна', 'две'][last] : ones[last];
  return [hundreds[Math.floor(number / 100)], ...(tail >= 10 && tail < 20 ? [teens[last]] : [tens[Math.floor(tail / 10)], unit])].filter(Boolean).join(' ');
}
export function amountWords(minor, currency = 'BYN') {
  const whole = Math.floor(minor / 100);
  const cents = minor % 100;
  const words = [];
  for (const [divisor, forms] of [[1000000000, ['миллиард','миллиарда','миллиардов']], [1000000, ['миллион','миллиона','миллионов']], [1000, ['тысяча','тысячи','тысяч']]]) {
    const count = Math.floor(whole / divisor) % 1000;
    if (count) words.push(triplet(count, divisor === 1000), plural(count, forms));
  }
  words.push(whole ? triplet(whole % 1000) : 'ноль', plural(whole, wordForms[currency][0]),
    String(cents).padStart(2, '0'), plural(cents, wordForms[currency][1]));
  return words.filter(Boolean).join(' ');
}

const variableFields = (prefix, definitions) => Object.fromEntries(Object.entries(definitions)
  .filter(([key]) => key !== 'notes').map(([key, [label]]) => [prefix + key, label]));
export const variables = {
  document_number: 'Номер документа', document_date: 'Дата документа',
  contract_number: 'Номер договора', contract_date: 'Дата договора', deal_name: 'Название сделки',
  invoice_number: 'Номер счёта', act_number: 'Номер акта', proposal_number: 'Номер коммерческого предложения',
  brief_number: 'Номер технического задания', amendment_number: 'Номер дополнительного соглашения',
  instructions_number: 'Номер инструкции по оплате',
  customer_name: 'Полное имя контрагента', customer_short_name: 'Сокращённое наименование', customer_type: 'Тип контрагента',
  venue_name: 'Заведение', ...variableFields('customer_', customerFields), ...variableFields('executor_', executorFields),
  customer_requisites: 'Реквизиты заказчика (адрес, УНП и полномочия по типу контрагента)',
  customer_signature: 'ФИО подписанта заказчика', executor_signature: 'Фамилия и инициалы исполнителя',
  executor_contract_status: 'Статус НПД для договора', advance_contract: 'Условия предоплаты для договора',
  advance_instructions: 'Условия предоплаты для инструкции',
  additional_terms_block: 'Дополнительные условия с переносом строки',
  hosting_period_genitive: 'Срок размещения в родительном падеже', hosting_reference: 'Ссылка на срок размещения',
  act_date: 'Дата акта', ...Object.assign({}, ...Object.values(documentFields)),
  service_description: 'Описание работ или список услуг', ...variableFields('', dealFields),
  services: 'Строки таблицы услуг', subtotal: 'Стоимость до скидки', discount: 'Скидка',
  total_amount: 'Итоговая стоимость', total_amount_words: 'Итог прописью', currency: 'Валюта',
  payment_due_date: 'Дата оплаты по счёту',
};
for (const [key, value] of Object.entries(variables)) if (Array.isArray(value)) variables[key] = value[0];
export const serviceVariables = {
  service_number: 'Номер позиции', service_name: 'Название услуги', service_line_description: 'Описание услуги',
  service_quantity: 'Количество', service_unit: 'Единица измерения', service_price: 'Цена за единицу', service_total: 'Стоимость позиции',
};

export function templateData({ deal, customer, executor, number, type, contract, documents, today }) {
  const localDate = (date) => date ? date.split('-').reverse().join('.') : '';
  const { services, details, currency } = deal;
  const personal = customer.kind === 'person';
  const company = customer.kind === 'company';
  const party = customer.details;
  const signatory = company ? party.representative : customer.name;
  const requisites = party.address && (personal || party.unp) && (!company || (signatory && party.authority)) ? [
    'Заказчик: ' + customer.name, party.unp && 'УНП ' + party.unp, 'адрес ' + party.address,
    party.iban && 'IBAN ' + party.iban, (party.bank || party.bic) && 'банк/БИК ' + [party.bank, party.bic].filter(Boolean).join(', '),
    company && 'представитель ' + signatory, company && 'основание полномочий ' + party.authority,
  ].filter(Boolean).join(', ') + '.' : '';
  const [last, ...names] = (executor.name || '').split(/\s+/);
  const executorSignature = [last, ...names.map(name => name[0] + '.')].filter(Boolean).join(' ');
  const nominalPeriod = details.hosting_period;
  const period = /^(\d+) (?:год(?:а)?|лет|месяц(?:а|ев)?|день|дня|дней)$/.exec(nominalPeriod);
  const periodUnits = nominalPeriod.includes('месяц') ? ['месяца', 'месяцев'] :
    /день|дня|дней/.test(nominalPeriod) ? ['дня', 'дней'] : ['года', 'лет'];
  const genitivePeriod = period ? period[1] + ' ' + periodUnits[Number(period[1]) % 10 === 1 && Number(period[1]) % 100 !== 11 ? 0 : 1] : '';
  const advance = /[.!?]$/.test(details.payment_terms || '') ? details.payment_terms : details.payment_terms && details.payment_terms + '.';
  const act = documents.find(document => document.type === 'act');
  return {
    document_number: number, document_date: localDate(today),
    contract_number: type === 'contract' ? number : contract?.number || '',
    contract_date: localDate(contract?.contract_date || deal.contract_date),
    ...Object.fromEntries(Object.keys(documentTypes).filter(key => key !== 'contract').map(key => [
      key + '_number', key === type ? number : documents.find(document => document.type === key)?.number || '',
    ])),
    act_date: localDate(type === 'act' ? today : act?.document_date),
    deal_name: deal.name, customer_name: customer.name, customer_short_name: customer.short_name, customer_type: customerTypes[customer.kind],
    customer_requisites: requisites, customer_signature: signatory, executor_signature: executorSignature,
    executor_contract_status: executor.npd_status === 'плательщик НПД' ? 'физическое лицо, применяющее НПД' : executor.npd_status,
    advance_contract: details.payment_terms === defaults.payment_terms ? 'Предоплата отсутствует.' : advance,
    hosting_reference: nominalPeriod === defaults.hosting_period ? 'трёхлетний срок' : 'срок',
    venue_name: deal.site_name || customer.venue_name,
    ...Object.fromEntries(Object.keys(customerFields).filter(key => key !== 'notes').map(key => ['customer_' + key,
      key === 'representative' && customer.kind !== 'company' ? customer.name : customer.details[key]])),
    ...Object.fromEntries(Object.keys(executorFields).map(key => ['executor_' + key, executor[key]])),
    ...Object.fromEntries(Object.keys(dealFields).filter(key => key !== 'notes').map(key => [key, details[key]])),
    payment_terms: advance,
    advance_instructions: details.payment_terms === defaults.payment_terms ? 'Предоплата не требуется.' : advance,
    additional_terms_block: details.additional_terms ? '\n' + details.additional_terms : '',
    hosting_period_genitive: details.hosting_period_genitive || genitivePeriod,
    ...Object.fromEntries(Object.keys(Object.assign({}, ...Object.values(documentFields))).map(key => [key, details[key]])),
    site_url: details.site_url || deal.site_url,
    act_work: details.act_work || details.description,
    layout_link: details.layout_link || details.site_url || deal.site_url,
    proposal_valid_until: localDate(details.proposal_valid_until),
    service_description: details.description || services.map(service => service.name).join('\n'),
    services: services.map(service => ({
      service_number: String(service.position), service_name: service.name, service_line_description: service.description,
      service_quantity: String(service.quantity_milli / 1000).replace('.', ','), service_unit: service.unit,
      service_price: money(service.price_minor), service_total: money(service.total_minor),
    })),
    currency, subtotal: money(deal.total_minor + deal.discount_minor), discount: money(deal.discount_minor),
    total_amount: money(deal.total_minor), total_amount_words: amountWords(deal.total_minor, currency),
    payment_due_date: localDate(deal.due_date),
  };
}
