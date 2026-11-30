import { Docxtemplater, inspectModule, PizZip, DOMParser } from './document-dependencies.js';
import { fail, serviceVariables, variables } from './document-data.js';

export const docxMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const fileLimit = 5 * 1024 * 1024;
const expandedLimit = 20 * 1024 * 1024;
const w = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const xmlParser = () => new DOMParser({ onError(level, message) { throw new Error(message); } });
const signature = (bytes, ...expected) => expected.every((value, i) => bytes[i] === value);
const noActiveParts = /(?:^|\/)(?:vba[^/]*|activeX|embeddings|altChunk[^/]*|customUI|webExtensions)(?:\/|\.|$)/i;
const unsafeFields = /\b(?:DDE(?:AUTO)?|INCLUDE(?:TEXT|PICTURE)|LINK|DATABASE|RD|IMPORT)\b/i;
export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

function parseXml(xml) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('DTD');
  return xmlParser().parseFromString(xml, 'application/xml');
}

async function checkExpanded(entry, size) {
  if (entry.compressionMethod === '\x00\x00') {
    if (entry.compressedSize !== size) throw new Error('ZIP size');
    return;
  }
  const reader = new Blob([entry.getCompressedContent()]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  let actualSize = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    actualSize += value.byteLength;
    if (actualSize > size) {
      await reader.cancel();
      throw new Error('ZIP size');
    }
  }
  if (actualSize !== size) throw new Error('ZIP size');
}

export async function readBoundedZip(bytes, maxEntries, maxExpanded) {
  if (!signature(bytes, 80, 75, 3, 4)) throw new Error('ZIP');
  const zip = new PizZip(bytes);
  const entries = Object.entries(zip.files);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  for (const limit = Math.max(0, end - 65535); end >= limit; end--) {
    if (view.getUint32(end, true) === 0x06054b50 && end + 22 + view.getUint16(end + 20, true) === bytes.length) break;
  }
  if (end < 0 || view.getUint32(end, true) !== 0x06054b50 || view.getUint16(end + 10, true) !== entries.length || entries.length > maxEntries) {
    throw new Error('ZIP index');
  }
  let total = 0;
  for (const [name, file] of entries) {
    if (!/^[\p{L}\p{N}_.\-/\[\] ]+$/u.test(name) || name.startsWith('/') || name.split('/').includes('..')) throw new Error('ZIP path');
    if (file.dir) continue;
    // Validate the actual deflate stream before allowing the ZIP library to inflate it.
    const entry = file._data;
    const size = entry.uncompressedSize;
    total += size;
    if (!Number.isSafeInteger(size) || size < 0 || total > maxExpanded || (/\.(xml|rels)$/i.test(name) && size > 2000000)) throw new Error('ZIP size');
    await checkExpanded(entry, size);
  }
  return zip;
}

export async function checkedDocx(bytes) {
  try {
    const zip = await readBoundedZip(bytes, 200, expandedLimit);
    if (!zip.file('[Content_Types].xml') || !zip.file('word/document.xml')) throw new Error('DOCX package');
    for (const [name, file] of Object.entries(zip.files)) {
      if (noActiveParts.test(name)) throw new Error('DOCX part');
      if (/\.(xml|rels)$/i.test(name)) {
        const document = parseXml(file.asText());
        if (name.endsWith('.rels')) {
          for (const link of Array.from(document.getElementsByTagNameNS('*', 'Relationship'))) {
            if (link.getAttribute('TargetMode')?.toLowerCase() !== 'external') continue;
            const target = new URL(link.getAttribute('Target'));
            if (!link.getAttribute('Type').endsWith('/hyperlink') || !['https:', 'http:', 'mailto:'].includes(target.protocol)) throw new Error('External source');
          }
        }
        const fields = Array.from(document.getElementsByTagNameNS('*', 'instrText')).map(node => node.textContent).join('');
        const simple = Array.from(document.getElementsByTagNameNS('*', 'fldSimple')).map(node => node.getAttributeNS(w, 'instr')).join(' ');
        if (unsafeFields.test(fields) || unsafeFields.test(simple) || document.getElementsByTagNameNS('*', 'altChunk').length ||
          (name === '[Content_Types].xml' && !document.toString().includes('wordprocessingml.document.main+xml'))) throw new Error('Active content');
      }
    }
    return zip;
  } catch (cause) {
    throw Object.assign(new Error('Не удалось прочитать DOCX. Проверьте формат файла. Макросы, внешние источники, встроенные объекты и слишком большие документы не поддерживаются.', { cause }), { status: 400 });
  }
}

function compilation(zip) {
  const inspection = inspectModule();
  const document = new Docxtemplater(zip, {
    modules: [inspection], delimiters: { start: '{{', end: '}}' }, paragraphLoop: true, linebreaks: true, errorLogging: false,
    nullGetter: () => '',
    parser: (tag) => ({ get: (scope) => scope && Object.hasOwn(scope, tag) ? scope[tag] : null }),
  });
  return { document, inspection };
}

function templateError(error) {
  const errors = error.properties?.errors ?? [error];
  const details = errors.map(item => item.properties?.xtag ?? item.properties?.tag ?? item.properties?.id).filter(Boolean).slice(0, 5);
  fail(400, 'Проверьте синтаксис переменных DOCX' + (details.length ? ' (' + details.join(', ') + ')' : '') + '.');
}

export async function inspectTemplate(bytes, optionalInput = []) {
  const zip = await checkedDocx(bytes);
  let tags;
  try {
    tags = compilation(zip).inspection.getAllStructuredTags();
  } catch (error) {
    templateError(error);
  }
  const used = new Set();
  const walk = (nodes, services = false) => {
    for (const tag of nodes) {
      const key = tag.value;
      if (!services && key === 'services' && tag.module === 'loop' && !tag.inverted) {
        used.add(key);
        walk(tag.subparsed || [], true);
      } else {
        const known = (key !== 'services' && Object.hasOwn(variables, key)) || (services && Object.hasOwn(serviceVariables, key));
        if (!known || tag.module) fail(400, 'Неподдерживаемая переменная «' + key + '». Для таблицы используйте блок {{#services}}…{{/services}}.');
        used.add(key);
      }
    }
  };
  walk(tags);
  if (!used.size) fail(400, 'В DOCX нет переменных. Добавьте поля {{имя_переменной}} в места подстановки.');
  if (optionalInput.some(key => !used.has(key) || key === 'services')) fail(400, 'Необязательные переменные должны присутствовать в этом шаблоне.');
  return { used: [...used].sort(), optional: [...new Set(optionalInput)].sort() };
}

export function checkRequired(data, schema) {
  const missing = schema.used.filter(key => {
    if (schema.optional.includes(key)) return false;
    if (key === 'services') return !data.services.length;
    if (Object.hasOwn(serviceVariables, key)) return data.services.some(row => !row[key]);
    return !data[key];
  });
  if (missing.length) fail(422, 'Заполните данные для документа. ' + missing.map(key => variables[key] || serviceVariables[key]).join(', ') + '.');
}

export function renderDocx(bytes, data) {
  try {
    const zip = compilation(new PizZip(bytes)).document.render(data).getZip();
    const output = zip.generate({ type: 'uint8array', compression: 'DEFLATE' });
    if (output.byteLength > fileLimit) fail(413, 'Сформированный DOCX превышает 5 МБ.');
    return output;
  } catch (error) {
    if (error.status) throw error;
    templateError(error);
  }
}

export async function attachment(bytes, originalName) {
  const name = originalName.split(/[/\\]/).pop().replace(/[\p{Cc}]/gu, '').slice(0, 200);
  const ext = name.split('.').pop().toLowerCase();
  if (ext === 'docx') {
    await checkedDocx(bytes);
    return { name, mime: docxMime };
  }
  if (ext === 'pdf' && signature(bytes, 37, 80, 68, 70, 45) && new TextDecoder().decode(bytes.slice(-1024)).includes('%%EOF')) return { name, mime: 'application/pdf' };
  if (ext === 'png' && signature(bytes, 137, 80, 78, 71, 13, 10, 26, 10)) return { name, mime: 'image/png' };
  if (['jpg', 'jpeg'].includes(ext) && signature(bytes, 255, 216, 255)) return { name, mime: 'image/jpeg' };
  fail(400, 'Загрузите файл PDF, DOCX, JPG или PNG.');
}

function previewNodes(source) {
  return Array.from(source.childNodes, node => {
    if (node.nodeType !== 1) return '';
    const tag = node.namespaceURI === w && node.localName;
    if (tag === 't') return escapeHtml(node.textContent);
    if (tag === 'tab') return ' &nbsp; ';
    if (tag === 'br') return '<br>';
    if (['pPr', 'rPr', 'tblPr', 'tblGrid', 'tcPr', 'trPr', 'drawing', 'pict', 'del'].includes(tag)) return '';
    const content = previewNodes(node);
    const elements = { p: 'p', tbl: 'table', tr: 'tr', tc: 'td' };
    if (Object.hasOwn(elements, tag)) return `<${elements[tag]}>${content || '&nbsp;'}</${elements[tag]}>`;
    return content;
  }).join('');
}

export function previewDocx(bytes) {
  const zip = new PizZip(bytes);
  const parts = (kind) => Object.keys(zip.files).filter(name => new RegExp(`^word/${kind}\\d*\\.xml$`).test(name))
    .map(name => previewNodes(parseXml(zip.file(name).asText()).documentElement)).join('');
  const main = parseXml(zip.file('word/document.xml').asText());
  return '<header>' + parts('header') + '</header><article>' +
    previewNodes(main.getElementsByTagNameNS(w, 'body')[0] || main.documentElement) + '</article><footer>' + parts('footer') + '</footer>';
}

export function zipFiles(files) {
  const zip = new PizZip();
  for (const [name, bytes] of files) zip.file(name, bytes);
  return zip.generate({ type: 'uint8array', compression: 'STORE' });
}
