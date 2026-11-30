import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const valid = (value) => /^[A-Za-z0-9_-]{43}$/.test(value || '');
export function documentKey(file, explicit, shared) {
  if (valid(explicit)) return explicit;
  const generated = randomBytes(32).toString('base64url');
  if (!file) return generated;
  try {
    try { return readFileSync(file, 'utf8').trim(); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (valid(shared)) return undefined;
    try { writeFileSync(file, generated, { flag: 'wx', mode: 0o600 }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    return readFileSync(file, 'utf8').trim();
  } catch {
    console.error('Could not provision the private document key.');
    return undefined;
  }
}
