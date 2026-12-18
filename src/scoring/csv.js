// Minimal CSV parser (handles quoted fields). Returns an array of objects keyed by the header row.
function parseCsv(text) {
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

// Checks the header of an uploaded file so we can show a clear error instead of crashing.
function validateTransactions(rows) {
  if (!rows.length) return { ok: false, error: 'The file has no data rows.' };
  const missing = REQUIRED.filter((f) => !(f in rows[0]));
  if (missing.length) return { ok: false, error: 'Missing columns: ' + missing.join(', ') };
  return { ok: true };
}

module.exports = { parseCsv, validateTransactions, REQUIRED };
