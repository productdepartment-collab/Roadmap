// Nightly Jira refresh for the roadmap website.
// Reads the encrypted plan (site/data/intent.enc.json) to learn which epics and tickets matter,
// asks Jira for them, and writes site/data/jira.enc.json, encrypted with the same team passphrase.
// Nothing unencrypted is written to disk or to the log.
import { readFile, writeFile } from 'node:fs/promises';
import { decryptJSON, encryptJSON } from './crypto.mjs';

const { SITE_PASSPHRASE, JIRA_EMAIL, JIRA_API_TOKEN } = process.env;
const SITE = (process.env.JIRA_SITE || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
const OUT = 'site/data/jira.enc.json';
const FIELDS = 'summary,status,parent,duedate,resolutiondate,created,assignee,issuetype';
const SKIP = 'issuetype not in (Bug, Epic, Subtask, Sub-task, "Test Case", "Test Set", "Test Case Execution")';
const KEY = /^[A-Z][A-Z0-9_]*-\d+$/;

async function main() {
  if (!SITE_PASSPHRASE) throw new Error('The SITE_PASSPHRASE secret is missing.');
  let intent;
  try { intent = await decryptJSON(await readFile('site/data/intent.enc.json', 'utf8'), SITE_PASSPHRASE); }
  catch (e) { throw new Error('Could not open site/data/intent.enc.json with SITE_PASSPHRASE. Upload a plan file exported with the same passphrase.'); }
  if (!JIRA_EMAIL || !JIRA_API_TOKEN || !SITE) {
    await write({ ok: false, error: 'Jira secrets are not set yet', issues: [] });
    console.log('Jira secrets not set: the site will show the plan only.');
    return;
  }
  const auth = 'Basic ' + Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString('base64');
  const proj = /^[A-Z][A-Z0-9_]*$/i.test(intent.config?.jira?.project || '') ? intent.config.jira.project : 'SCRUM';

  // A classic token works on the site address; a read-only token "with scopes" only works through
  // Atlassian's gateway. Try the site first and move to the gateway once if Jira refuses the token.
  const CLOUD = /^[0-9a-f-]{36}$/i.test(process.env.JIRA_CLOUD_ID || '') ? process.env.JIRA_CLOUD_ID : '';
  const bases = [`https://${SITE}`, `https://api.atlassian.com/ex/jira/${CLOUD}`];
  let bi = 0;

  async function search(jql) {
    const out = [];
    let token;
    for (let page = 0; page < 30; page++) {
      const u = new URL(`${bases[bi]}/rest/api/3/search/jql`);
      u.searchParams.set('jql', jql);
      u.searchParams.set('fields', FIELDS);
      u.searchParams.set('maxResults', '100');
      if (token) u.searchParams.set('nextPageToken', token);
      const r = await fetch(u, { headers: { Authorization: auth, Accept: 'application/json' } });
      if ((r.status === 401 || r.status === 403) && bi === 0 && CLOUD) { bi = 1; page--; continue; }
      if (r.status === 401) throw new Error('Jira refused the token (401). Check JIRA_EMAIL and JIRA_API_TOKEN, and that the token has not expired.');
      if (!r.ok) throw new Error(`Jira answered ${r.status} ${r.statusText}`);
      const d = await r.json();
      for (const it of d.issues || []) out.push(it);
      if (d.isLast || !d.nextPageToken) break;
      token = d.nextPageToken;
    }
    return out;
  }

  const epics = [...new Set((intent.products || []).filter(p => !p.archived)
    .flatMap(p => (p.jira?.epics || []).map(e => String(e).toUpperCase())).filter(k => KEY.test(k)))];
  const issues = new Map();
  for (let k = 0; k < epics.length; k += 40) {
    const jql = `project = ${proj} AND parent in (${epics.slice(k, k + 40).join(',')}) AND ${SKIP} AND (resolution = EMPTY OR resolved >= "2026-01-01") ORDER BY updated DESC`;
    for (const it of await search(jql)) issues.set(it.key, it);
  }
  const linked = [...new Set((intent.items || []).map(i => String(i.jiraKey || '').toUpperCase()).filter(k => KEY.test(k)))].filter(k => !issues.has(k));
  const missing = [];
  for (let k = 0; k < linked.length; k += 50) {
    const chunk = linked.slice(k, k + 50);
    try { for (const it of await search(`key in (${chunk.join(',')})`)) issues.set(it.key, it); }
    catch (e) {
      // A deleted or hidden key fails the whole query: retry one by one.
      for (const key of chunk) { try { for (const it of await search(`key = ${key}`)) issues.set(it.key, it); } catch (_) { missing.push(key); } }
    }
  }
  const slim = [...issues.values()].map(it => {
    const f = it.fields || {};
    return { key: it.key, fields: {
      summary: f.summary || '', duedate: f.duedate || null, resolutiondate: f.resolutiondate || null, created: f.created || null,
      status: f.status ? { name: f.status.name, statusCategory: { name: f.status.statusCategory?.name || '' } } : null,
      parent: f.parent ? { key: f.parent.key } : null, assignee: f.assignee ? { displayName: f.assignee.displayName } : null,
      issuetype: f.issuetype ? { name: f.issuetype.name } : null } };
  });
  await write({ ok: true, issues: slim, missing });
  console.log(`Read ${slim.length} Jira issues from ${epics.length} epics${missing.length ? `; ${missing.length} linked tickets not found` : ''}.`);
}

async function write(body) {
  await writeFile(OUT, await encryptJSON({ generatedAt: new Date().toISOString(), ...body }, SITE_PASSPHRASE));
}

main().catch(async e => {
  console.error('Jira refresh failed:', e.message);
  if (SITE_PASSPHRASE) { try { await write({ ok: false, error: e.message, issues: [] }); } catch (_) {} }
  process.exitCode = 0; // still deploy the site with the plan data
});
