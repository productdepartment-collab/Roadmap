// Checks a board before it is sealed or published: shape, size and privacy rules.
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const LONG_NUMBER = /\d[\d\s-]{6,}\d/;          // phone, account or ID numbers
const PSTATUS = ['in_progress', 'up_next', 'done', 'paused'];
const RSTATUS = ['received', 'in_progress', 'testing', 'done', 'on_hold'];
const DATE = /^(\d{4}-\d{2}-\d{2})?$/;

export function checkBoard(b) {
  const errors = [];
  const text = (where, s) => {
    if (typeof s !== 'string') return;
    if (EMAIL.test(s)) errors.push(`${where}: contains an email address`);
    if (LONG_NUMBER.test(s.replace(/\b(19|20)\d{2}-\d{2}-\d{2}\b/g, ''))) errors.push(`${where}: contains a long number (phone, account or ID?)`);
    if (s.length > 600) errors.push(`${where}: longer than 600 characters`);
  };
  if (!b || typeof b !== 'object') return ['board is not an object'];
  if (b.schema !== 1) errors.push('schema must be 1');
  if (!b.generatedAt || isNaN(new Date(b.generatedAt))) errors.push('generatedAt must be an ISO date-time');
  text('headline', b.headline);
  if (!Array.isArray(b.projects)) errors.push('projects must be a list');
  if (!Array.isArray(b.requests)) errors.push('requests must be a list');
  (b.projects || []).forEach((p, i) => {
    const w = `projects[${i}] ${p?.name || ''}`;
    if (!p?.name) errors.push(`${w}: name missing`);
    if (!PSTATUS.includes(p?.status)) errors.push(`${w}: status must be one of ${PSTATUS.join(', ')}`);
    ['name', 'area', 'summary', 'target'].forEach(k => text(`${w}.${k}`, p?.[k]));
    ['now', 'next', 'done'].forEach(k => { if (p?.[k] !== undefined && !Array.isArray(p[k])) errors.push(`${w}.${k} must be a list`); (p?.[k] || []).forEach((x, j) => text(`${w}.${k}[${j}]`, x)); });
  });
  (b.requests || []).forEach((r, i) => {
    const w = `requests[${i}] ${r?.key || ''}`;
    if (!r?.title) errors.push(`${w}: title missing`);
    if (!RSTATUS.includes(r?.status)) errors.push(`${w}: status must be one of ${RSTATUS.join(', ')}`);
    ['title', 'department', 'type'].forEach(k => text(`${w}.${k}`, r?.[k]));
    ['received', 'expected', 'closed'].forEach(k => { if (r?.[k] !== undefined && !DATE.test(r[k])) errors.push(`${w}.${k} must be YYYY-MM-DD or empty`); });
  });
  if (JSON.stringify(b).length > 400000) errors.push('board is larger than 400 KB');
  return errors;
}
