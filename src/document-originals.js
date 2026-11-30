import { DOMParser, PizZip } from './document-dependencies.js';
import { checkedDocx, inspectTemplate, readBoundedZip } from './document-template.js';

const w = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const tag = (key) => '{{' + key + '}}';
const library = {
  contract: '01_Договор.docx',
  invoice: '02_Счет.docx',
  act: '03_Акт.docx',
  brief: '04_ТЗ.docx',
  amendment: '05_Допсоглашение.docx',
  proposal: '06_Предложение.docx',
  instructions: '07_Оплата.docx',
};
const documentStamp = '№ {{document_number}} от {{document_date}}';
const contractStamp = '№ {{contract_number}} от {{contract_date}}';
const executorSignature = 'Исполнитель: __________ / {{executor_signature}} /';
const clientSignature = 'Заказчик: __________ / {{customer_signature}} /';
const requisites = ['{{executor_name}}, {{executor_npd_status}}', 'УНП: {{executor_unp}}', 'Адрес: {{executor_address}}',
  '{{executor_bank}}, БИК {{executor_bic}}', 'IBAN: {{executor_iban}}', 'Тел.: {{executor_phone}} | {{executor_email}}'];
const notes = '{{additional_terms_block}}';
const monetary = [['[___] BYN', '{{total_amount}} {{currency}}']];
const numberAndDate = [['[___]', tag('document_number')], ['[дата]', tag('document_date')]];
const contractRef = [['№ [___] от [___]', contractStamp]];
const signatureLine = [executorSignature];
const customerLine = ['{{customer_requisites}}'];
const officeTerms = [['3 рабочих дня', tag('execution_deadline')], ['5 рабочих дней после подписания акта', tag('payment_deadline')]];
const hosting = [['3 года', tag('hosting_period')]];

function documentXml(source) {
  return new DOMParser({ onError(level, message) { throw new Error(message); } }).parseFromString(source, 'application/xml');
}
const paragraphs = (document) => Array.from(document.getElementsByTagNameNS(w, 'p'));
const runs = (paragraph) => Array.from(paragraph.getElementsByTagNameNS(w, 't'));
function appendLine(document, previous, text) {
  const parent = previous.parentNode;
  const next = previous.nextSibling;
  parent.insertBefore(document.createElementNS(w, 'w:br'), next);
  const node = document.createElementNS(w, 'w:t');
  node.textContent = text;
  parent.insertBefore(node, next);
}

function replace(nodes, input) {
  if (!nodes.length) throw new Error('missing text');
  if (typeof input === 'string') {
    nodes[0].textContent = input;
    for (const rest of nodes.slice(1)) rest.textContent = '';
    return;
  }
  if (input.length === 1 && typeof input[0] === 'string') return replace(nodes, input[0]);
  // The supplied v3 files have a single run per line. Reject a different layout rather than misplacing clauses.
  if (nodes.length !== 1) throw new Error('split line');
  let text = nodes[0].textContent;
  for (const [source, replacement] of input) {
    if (!text.includes(source)) throw new Error('placeholder missing');
    text = text.replace(source, replacement);
  }
  nodes[0].textContent = text;
}

function place(...fields) {
  return fields.map(field => ['[___]', tag(field)]);
}

function putInvoiceTable(document, paragraph) {
  const cells = (values) => values.map(value => '<w:tc><w:p><w:r><w:t>' + value + '</w:t></w:r></w:p></w:tc>').join('');
  const xml = `<w:tbl xmlns:w="${w}"><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:color="CBD5E1"/></w:tblBorders></w:tblPr>
    <w:tblGrid><w:gridCol w:w="4760"/><w:gridCol w:w="1000"/><w:gridCol w:w="1300"/><w:gridCol w:w="1300"/></w:tblGrid>
    <w:tr><w:trPr><w:tblHeader/></w:trPr>${cells(['Услуга','Кол-во','Цена','Сумма'])}</w:tr>
    <w:tr>${cells(['{{#services}}{{service_name}}','{{service_quantity}} {{service_unit}}','{{service_price}}','{{service_total}}{{/services}}'])}</w:tr></w:tbl>`;
  paragraph.parentNode.insertBefore(document.importNode(documentXml(xml).documentElement, true), paragraph);
  const total = runs(paragraph).at(-1);
  for (const name of ['t', 'br']) {
    for (const node of Array.from(paragraph.getElementsByTagNameNS(w, name))) if (node !== total) node.parentNode.removeChild(node);
  }
}

async function prepareOriginal(type, bytes) {
  const zip = await checkedDocx(bytes);
  const doc = documentXml(zip.file('word/document.xml').asText());
  const blocks = paragraphs(doc).map(runs);
  const line = (p, i, replacement) => replace([blocks[p]?.[i]].filter(Boolean), replacement);
  const sequence = (p, i, replacements) => replacements.forEach((value, index) => line(p, i + index, value));
  const profile = (p, i, customer = true) => sequence(p, i, customer ? [...requisites, customerLine] : requisites);
  const signatures = (p, i) => sequence(p, i, [signatureLine, clientSignature]);
  const optional = [];
  let originalExecutor;
  if (type === 'contract') {
    const data = blocks[14].slice(0, 6).map(node => node.textContent);
    const [name, npdStatus] = data[0].split(', ');
    const [bank, bic] = data[3].split(', БИК ');
    const [phone, email] = data[5].slice('Тел.: '.length).split(' | ');
    originalExecutor = { name, npd_status: npdStatus, unp: data[1].slice('УНП: '.length),
      address: data[2].slice('Адрес: '.length), bank, bic, iban: data[4].slice('IBAN: '.length), phone, email };
    line(2, 0, [['№ [___] от [дата]', contractStamp]]);
    line(2, 1, '{{executor_name}}, {{executor_contract_status}} (Исполнитель), и {{customer_requisites}} (Заказчик), заключили договор.');
    line(6, 0, [...monetary, ['Предоплата отсутствует.', tag('advance_contract')], ...officeTerms]);
    line(10, 0, [['3 лет', tag('hosting_period_genitive')], ['без абонентской платы', tag('subscription_terms')], ['трёхлетний срок', tag('hosting_reference')]]);
    blocks[10][0].textContent += notes;
    optional.push('additional_terms_block');
    profile(14, 0);
    signatures(14, 7);
  } else if (type === 'invoice') {
    line(1, 0, numberAndDate);
    profile(2, 0);
    line(4, 0, [...contractRef, ['акт № [___] от [___]', 'акт № {{act_number}} от {{act_date}}']]);
    line(6, 2, monetary);
    putInvoiceTable(doc, paragraphs(doc)[6]);
    const total = blocks[6][2];
    const sentence = total.textContent;
    total.textContent = 'До скидки: {{subtotal}} {{currency}}. Скидка: {{discount}} {{currency}}.';
    appendLine(doc, total, sentence);
    line(8, 0, [['Без предоплаты.', tag('payment_terms')], officeTerms[1]]);
    line(8, 1, contractRef);
    line(8, 2, signatureLine);
  } else if (type === 'act') {
    line(1, 0, numberAndDate);
    line(2, 0, contractRef);
    profile(2, 1);
    sequence(4, 0, [place('act_period'), place('site_url'), place('act_deliverables'), [...place('act_work'), ['на 3 года', 'на {{hosting_period}}']], monetary]);
    line(6, 0, [['[нет / перечислить]', tag('act_remarks')]]);
    signatures(6, 1);
  } else if (type === 'brief') {
    line(1, 0, [...place('contract_number')]);
    blocks[1][0].textContent += ' · № {{document_number}}';
    line(2, 0, place('document_date', 'customer_name'));
    sequence(4, 0, [place('venue_name'), place('site_url'), place('brief_other'), place('brief_materials'), [...place('brief_access'), ...hosting]]);
    line(6, 0, place('layout_size', 'layout_format', 'layout_design', 'layout_link', 'layout_revisions'));
    line(8, 0, [...monetary, officeTerms[0], ...place('brief_override')]);
    signatures(8, 1);
  } else if (type === 'amendment') {
    line(1, 0, numberAndDate);
    sequence(2, 0, [contractRef, 'Исполнитель: {{executor_name}}, УНП {{executor_unp}}.', customerLine]);
    sequence(4, 0, [place('amendment_changes'), place('amendment_work'), [['[___] BYN', '{{amendment_amount}} {{currency}}']],
      place('execution_deadline'), place('amendment_payment_terms')]);
    signatures(6, 1);
  } else if (type === 'proposal') {
    appendLine(doc, blocks[1][0], documentStamp);
    line(4, 3, [...hosting, ['без абонентской платы', tag('subscription_terms')]]);
    line(6, 0, [...monetary, ['Без предоплаты.', tag('payment_terms')], officeTerms[0]]);
    line(8, 1, '{{executor_email}} | {{executor_phone}}');
    line(8, 2, place('proposal_valid_until'));
  } else {
    appendLine(doc, blocks[0][0], documentStamp);
    profile(2, 0, false);
    line(4, 1, [['в BYN', 'в {{currency}}']]);
    line(4, 2, contractRef);
    const last = blocks[6][0].textContent;
    if (!last.startsWith('Предоплата не требуется.') || !last.includes('При вопросах: ')) throw new Error('payment instructions');
    blocks[6][0].textContent = '{{advance_instructions}}' + last.slice('Предоплата не требуется.'.length).replace(/При вопросах: .+\.$/, 'При вопросах: {{executor_email}}.');
  }
  const output = doc.toString();
  if (/\[(?:___|дата|ФИО|наименование \/ ФИО ИП)\]/u.test(output)) {
    const lines = blocks.flatMap((nodes, i) => nodes.map((node, j) => (/\[(?:___|дата|ФИО|наименование \/ ФИО ИП)\]/u.test(node.textContent) ? i + ':' + j : '')).filter(Boolean));
    throw new Error(`unmapped ${type}: ${lines.join(', ')}`);
  }
  zip.file('word/document.xml', output);
  const footer = documentXml(zip.file('word/footer1.xml').asText());
  for (const paragraph of paragraphs(footer)) for (const node of runs(paragraph)) {
    node.textContent = node.textContent.replace(/\b[\w.+-]+@[\w.-]+\.[a-z]+\b/gi, tag('executor_email'));
  }
  zip.file('word/footer1.xml', footer.toString());
  const result = zip.generate({ type: 'uint8array', compression: 'DEFLATE' });
  return { type, bytes: result, schema: await inspectTemplate(result, optional), originalExecutor };
}

export async function readOriginalLibrary(bytes) {
  try {
    const zip = await readBoundedZip(bytes, 24, 4 * 1024 * 1024);
    const templates = [];
    for (const [type, name] of Object.entries(library)) {
      const source = zip.file(name);
      if (!source) throw new Error('missing ' + name);
      templates.push({ name, ...(await prepareOriginal(type, source.asUint8Array())) });
    }
    const originalExecutor = templates[0].originalExecutor;
    if (!originalExecutor.name || !originalExecutor.npd_status || !originalExecutor.bic || !originalExecutor.email) throw new Error('executor profile');
    return { templates, originalExecutor };
  } catch (cause) {
    throw Object.assign(new Error('Не удалось подготовить комплект. Загрузите исходный архив NEFIO_templates_v3.zip с семью DOCX.', { cause }), { status: 400 });
  }
}
