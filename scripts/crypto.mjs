// Same format as the planning tool's website export: AES-256-GCM, key from PBKDF2-SHA256.
import { webcrypto as crypto } from 'node:crypto';

const ITER = 310000;
const enc = new TextEncoder();
const dec = new TextDecoder();
const b64e = (u) => Buffer.from(u).toString('base64');
const b64d = (s) => new Uint8Array(Buffer.from(s, 'base64'));

async function key(pass, salt, usage, iter = ITER) {
  const km = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, km,
    { name: 'AES-GCM', length: 256 }, false, [usage]);
}

export async function encryptJSON(obj, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(pass, salt, 'encrypt'), enc.encode(JSON.stringify(obj)));
  return JSON.stringify({ format: 'roadmap-enc-1', kdf: 'PBKDF2-SHA256', iter: ITER, salt: b64e(salt), iv: b64e(iv), ct: b64e(new Uint8Array(ct)) });
}

export async function decryptJSON(text, pass) {
  const e = JSON.parse(text);
  if (!/^(bloom|roadmap)-enc-1$/.test(e.format || '')) throw new Error('Not a roadmap data file');
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(e.iv) }, await key(pass, b64d(e.salt), 'decrypt', e.iter || ITER), b64d(e.ct));
  return JSON.parse(dec.decode(pt));
}
