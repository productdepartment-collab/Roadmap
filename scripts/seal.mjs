// Run by the daily update: checks work/board.json and seals it with the public key into
// data-in/board.sealed.json. Only the GitHub workflow (which holds the private key) can open it.
// Usage: node scripts/seal.mjs [path/to/board.json]
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { publicEncrypt, randomBytes, createCipheriv, constants } from 'node:crypto';
import { checkBoard } from './check.mjs';

const src = process.argv[2] || 'work/board.json';
const board = JSON.parse(await readFile(src, 'utf8'));
const errors = checkBoard(board);
if (errors.length) { console.error('Board not sealed. Fix these first:\n- ' + errors.join('\n- ')); process.exit(1); }

const pub = await readFile(new URL('./seal-public.pem', import.meta.url), 'utf8');
const key = randomBytes(32), iv = randomBytes(12);
const c = createCipheriv('aes-256-gcm', key, iv);
const ct = Buffer.concat([c.update(JSON.stringify(board), 'utf8'), c.final()]);
const wrapped = publicEncrypt({ key: pub, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, key);
await mkdir('data-in', { recursive: true });
await writeFile('data-in/board.sealed.json', JSON.stringify({ format: 'roadmap-sealed-1', key: wrapped.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), ct: ct.toString('base64') }));
console.log(`Sealed ${board.projects.length} projects and ${board.requests.length} requests into data-in/board.sealed.json`);
