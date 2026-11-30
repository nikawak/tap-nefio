import { fail } from './document-data.js';
import { fileLimit } from './document-template.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
function encode(bytes) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const bytesFrom = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
const validKey = (text) => typeof text === 'string' && /^[A-Za-z0-9_-]{43}$/.test(text);
const unavailable = () => fail(503, 'Для раздела «Документы» требуется серверный ключ шифрования.');
export const identifier = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const privateFile = /^private-doc-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export function documentStore(env) {
  const keyName = { 1: env.DOCUMENT_ENCRYPTION_KEY, 2: env.TIP_ENCRYPTION_KEY };
  const version = validKey(keyName[1]) ? 1 : 2;
  if (!validKey(keyName[version])) unavailable();
  const keys = new Map();
  function key(version) {
    if (!validKey(keyName[version])) unavailable();
    if (!keys.has(version)) {
      keys.set(version, crypto.subtle.importKey('raw', bytesFrom(keyName[version]), 'HKDF', false, ['deriveKey'])
        .then(base => crypto.subtle.deriveKey({
          name: 'HKDF', hash: 'SHA-256', salt: encoder.encode('nefio-documents-v1'), info: encoder.encode('private-storage'),
        }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])));
    }
    return keys.get(version);
  }
  async function encrypt(value, context) {
    const nonce = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = new Uint8Array(await crypto.subtle.encrypt({
      name: 'AES-GCM', iv: nonce, additionalData: encoder.encode(context),
    }, await key(version), value));
    const output = new Uint8Array(13 + encrypted.length);
    output[0] = version;
    output.set(nonce, 1);
    output.set(encrypted, 13);
    return output;
  }
  async function decrypt(value, context) {
    try {
      if (value.length < 29 || !Object.hasOwn(keyName, value[0])) throw new Error('Invalid storage format');
      return new Uint8Array(await crypto.subtle.decrypt({
        name: 'AES-GCM', iv: value.subarray(1, 13), additionalData: encoder.encode(context),
      }, await key(value[0]), value.subarray(13)));
    } catch (error) {
      if (error.status) throw error;
      fail(503, 'Не удалось прочитать защищённые данные. Проверьте серверный ключ шифрования.');
    }
  }
  return {
    async seal(value, context) { return encode(await encrypt(encoder.encode(JSON.stringify(value)), context)); },
    async open(value, context) { return JSON.parse(decoder.decode(await decrypt(bytesFrom(value), context))); },
    async put(value) {
      if (!env.BUCKET) fail(503, 'Закрытое хранилище файлов недоступно.');
      const name = 'private-doc-' + crypto.randomUUID();
      await env.BUCKET.put(name, await encrypt(value, name));
      return name;
    },
    async get(name, limit = fileLimit) {
      if (!env.BUCKET) fail(503, 'Закрытое хранилище файлов недоступно.');
      if (!privateFile.test(name)) fail(404, 'Файл не найден.');
      const file = await env.BUCKET.get(name);
      if (!file) fail(404, 'Файл не найден в закрытом хранилище.');
      if (file.size > limit + 29) fail(413, 'Превышен допустимый размер файла.');
      const contents = file.arrayBuffer ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array(file.body);
      if (contents.byteLength > limit + 29) fail(413, 'Превышен допустимый размер файла.');
      return decrypt(contents, name);
    },
    async discard(name) {
      if (privateFile.test(name)) await env.BUCKET?.delete(name).catch(() => {});
    },
  };
}

export const q = (db, sql, ...values) => values.length ? db.prepare(sql).bind(...values) : db.prepare(sql);
export const all = async (db, sql, ...values) => (await q(db, sql, ...values).all()).results;
export const mustFind = async (query, label) => (await query.first()) || fail(404, label + ' не найден(а).');
export const token = () => crypto.randomUUID();
export const timestamp = () => new Date().toISOString();
export const changed = (result) => Number(result?.meta?.changes || 0) > 0;
export function audit(db, user, kind, { deal = null, entity = null, from = null, to = null, guard = null } = {}) {
  const id = token();
  const condition = guard ? ' WHERE EXISTS (' + guard.sql + ')' : '';
  return q(db, 'INSERT INTO doc_actions (id,deal_id,entity_id,kind,from_status,to_status,created_at,actor)' +
    ' SELECT ?,?,?,?,?,?,?,?' + condition, id, deal, entity, kind, from, to, timestamp(), user.email, ...(guard?.values || []));
}
