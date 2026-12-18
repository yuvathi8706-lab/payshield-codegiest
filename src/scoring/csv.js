// Minimal CSV parser (handles quoted fields). Returns an array of objects keyed by the header row.
function parseCsv(text) {
  text = String(text || '').replace(/^\uFEFF/, ''); // Excel adds an invisible BOM at the start
  const rows = [];
  let row = [], field = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); if (row.some((c) => c !== '')) rows.push(row); }
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((r) => {
    const obj = {};
    headers.forEach((h, i) => { obj[h] = (r[i] || '').trim(); });
    return obj;
  });
}

const REQUIRED = ['transactionId', 'timestamp', 'customerId', 'amount', 'currency', 'merchant',
  'merchantCategory', 'transactionCountry', 'customerHomeCountry', 'ipCountry', 'deviceId',
  'paymentMethod', 'cardPresent'];

// Checks an uploaded file so we can show a clear error instead of crashing.
function validateTransactions(rows) {
  if (!rows.length) return { ok: false, error: 'The file has no data rows.' };
  const missing = REQUIRED.filter((f) => !(f in rows[0]));
  if (missing.length) return { ok: false, error: 'Missing columns: ' + missing.join(', ') };
  const seen = new Set();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const line = i + 2; // +2 because row 1 is the header
    if (!r.transactionId) return { ok: false, error: `Row ${line}: transactionId is empty.` };
    if (seen.has(r.transactionId)) return { ok: false, error: `Row ${line}: duplicate transactionId ${r.transactionId}.` };
    seen.add(r.transactionId);
    if (r.amount === '' || Number.isNaN(Number(r.amount))) return { ok: false, error: `Row ${line} (${r.transactionId}): amount "${r.amount}" is not a number.` };
    if (Number.isNaN(new Date(r.timestamp).getTime())) return { ok: false, error: `Row ${line} (${r.transactionId}): timestamp "${r.timestamp}" is not a valid date (use e.g. 2026-12-01T08:19:00Z).` };
    if (!r.customerId) return { ok: false, error: `Row ${line} (${r.transactionId}): customerId is empty.` };
  }
  return { ok: true };
}

// The file picker may give us base64, a data: URL or plain text. This returns plain text either way.
function decodeFileData(data) {
  let d = String(data || '');
  if (d.startsWith('data:')) {
    const comma = d.indexOf(',');
    const head = d.slice(0, comma);
    const body = d.slice(comma + 1);
    return head.includes(';base64') ? Buffer.from(body, 'base64').toString('utf8') : decodeURIComponent(body);
  }
  // Plain CSV text contains commas and line breaks; base64 never does.
  if (/^[A-Za-z0-9+/=\s]+$/.test(d) && !d.includes(',')) return Buffer.from(d.replace(/\s/g, ''), 'base64').toString('utf8');
  return d;
}

module.exports = { parseCsv, validateTransactions, decodeFileData, REQUIRED };
