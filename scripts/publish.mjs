// Run by the GitHub workflow: opens data-in/board.sealed.json with SEAL_PRIVATE_KEY and writes
// site/data/board.enc.json encrypted with SITE_PASSPHRASE. Nothing readable is ever committed.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { privateDecrypt, createDecipheriv, constants } from 'node:crypto';
import { encryptJSON } from './crypto.mjs';
import { checkBoard } from './check.mjs';

const { SEAL_PRIVATE_KEY, SITE_PASSPHRASE } = process.env;
if (!SEAL_PRIVATE_KEY || !SITE_PASSPHRASE) { console.error('SEAL_PRIVATE_KEY and SITE_PASSPHRASE secrets are required.'); process.exit(1); }
if (SITE_PASSPHRASE.length < 12) { console.error('SITE_PASSPHRASE must be at least 12 characters.'); process.exit(1); }
const s = JSON.parse(await readFile('data-in/board.sealed.json', 'utf8'));
if (s.format !== 'roadmap-sealed-1') { console.error('data-in/board.sealed.json is not a sealed board.'); process.exit(1); }
const key = privateDecrypt({ key: SEAL_PRIVATE_KEY.replace(/\\n/g, '\n'), padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, Buffer.from(s.key, 'base64'));
const d = createDecipheriv('aes-256-gcm', key, Buffer.from(s.iv, 'base64'));
d.setAuthTag(Buffer.from(s.tag, 'base64'));
const board = JSON.parse(Buffer.concat([d.update(Buffer.from(s.ct, 'base64')), d.final()]).toString('utf8'));
const errors = checkBoard(board);
if (errors.length) { console.error('Board rejected:\n- ' + errors.join('\n- ')); process.exit(1); }
await mkdir('site/data', { recursive: true });
await writeFile('site/data/board.enc.json', await encryptJSON(board, SITE_PASSPHRASE));
console.log(`Published ${board.projects.length} projects and ${board.requests.length} requests (prepared ${board.generatedAt}).`);
