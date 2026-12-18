import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { parseCsv, validateTransactions, decodeFileData } from '../scoring/csv';
import { scoreTransactions, summarize } from '../scoring/scoring';
import { SAMPLE_CSV } from '../data/sampleCsv';

// ---- Change these two if your Jira project is different ----
const PROJECT_KEY = 'PAYS';
const ISSUE_TYPE = 'Task';
// ------------------------------------------------------------

const DATASET_KEY = 'dataset'; // the uploaded file, if any: { id, name, csv, uploadedAt }
const SAMPLE_ID = 'sample';
const MAX_ROWS = 1000; // keeps the stored file well inside Forge's per-value storage limit
const MAX_CHARS = 200000;
const linksKey = (datasetId) => `issue-links:${datasetId}`; // { "TXN-100115": "PAYS-2", ... } per dataset
const JSON_HEADERS = { Accept: 'application/json', 'Content-Type': 'application/json' };

const resolver = new Resolver();

async function loadDataset() {
  const stored = await kvs.get(DATASET_KEY);
  if (stored && stored.csv) return stored;
  return { id: SAMPLE_ID, name: 'Built-in sample data', csv: SAMPLE_CSV };
}

function getScored(dataset) {
  const rows = parseCsv(dataset.csv);
  const check = validateTransactions(rows);
  if (!check.ok) throw new Error(check.error);
  return scoreTransactions(rows).sort((a, b) => b.riskScore - a.riskScore);
}

async function loadLinks(datasetId) {
  return (await kvs.get(linksKey(datasetId))) || {};
}

// Asks Jira for the current status of every linked issue (this is how we track investigations).
async function fetchStatuses(keys) {
  if (!keys.length) return {};
  try {
    const res = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ jql: `key in (${keys.join(',')})`, fields: ['status'], maxResults: 100 }),
    });
    if (!res.ok) return {};
    const data = await res.json();
    const out = {};
    (data.issues || []).forEach((i) => { out[i.key] = i.fields.status.name; });
    return out;
  } catch (e) {
    return {};
  }
}

const p = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
const heading = (text) => ({ type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text }] });

function buildDescription(t) {
  return {
    type: 'doc',
    version: 1,
    content: [
      p(`PayShield flagged transaction ${t.transactionId} as ${t.riskLevel.toUpperCase()} risk (score ${t.riskScore}/100).`),
      heading('Transaction details'),
      {
        type: 'bulletList',
        content: [
          `Customer: ${t.customerId}`,
          `Amount: ${t.currency} ${t.amount}`,
          `Merchant: ${t.merchant} (${t.merchantCategory})`,
          `Payment method: ${t.paymentMethod}, card present: ${t.cardPresent}`,
          `Transaction country: ${t.transactionCountry}, IP country: ${t.ipCountry}, home country: ${t.customerHomeCountry}`,
          `Device: ${t.deviceId}`,
          `Time: ${t.timestamp}`,
        ].map((line) => ({ type: 'listItem', content: [p(line)] })),
      },
      heading('Why it was flagged'),
      {
        type: 'bulletList',
        content: t.triggeredRules.map((r) => ({ type: 'listItem', content: [p(`+${r.points}  ${r.label}`)] })),
      },
      p('Synthetic demo data. Update this issue to Done once the investigation is complete.'),
    ],
  };
}

// Creates the Jira issue for one transaction, unless one already exists.
async function createIssueFor(txn, links, datasetId) {
  if (links[txn.transactionId]) return { key: links[txn.transactionId], existing: true };

  const res = await api.asUser().requestJira(route`/rest/api/3/issue`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({
      fields: {
        project: { key: PROJECT_KEY },
        issuetype: { name: ISSUE_TYPE },
        summary: `[PayShield] ${txn.riskLevel} risk transaction ${txn.transactionId} (score ${txn.riskScore})`,
        description: buildDescription(txn),
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`Jira returned ${res.status}: ${await res.text()}`);
  }
  const data = await res.json();
  links[txn.transactionId] = data.key;
  await kvs.set(linksKey(datasetId), links);
  return { key: data.key, existing: false };
}

resolver.define('getDashboardData', async () => {
  try {
    const dataset = await loadDataset();
    const scored = getScored(dataset);
    const links = await loadLinks(dataset.id);
    const statuses = await fetchStatuses(Object.values(links));
    const transactions = scored.map((t) => {
      const key = links[t.transactionId] || null;
      return { ...t, jiraIssueKey: key, status: key ? statuses[key] || 'Unknown' : 'No issue' };
    });
    return {
      summary: summarize(transactions),
      transactions,
      projectKey: PROJECT_KEY,
      datasetId: dataset.id,
      datasetName: dataset.name,
    };
  } catch (e) {
    return { error: e.message };
  }
});

// Receives a CSV (from the file picker or pasted text), validates it and stores it.
resolver.define('uploadCsv', async ({ payload }) => {
  try {
    const text = payload.text != null ? String(payload.text) : decodeFileData(payload.data);
    if (!text.trim()) return { error: 'The file is empty.' };
    if (text.length > MAX_CHARS) return { error: `The file is too large (limit about ${MAX_ROWS} transactions).` };
    const rows = parseCsv(text);
    if (rows.length > MAX_ROWS) return { error: `Too many rows (${rows.length}). The limit is ${MAX_ROWS} transactions.` };
    const check = validateTransactions(rows);
    if (!check.ok) return { error: check.error };
    const name = payload.fileName || 'Uploaded CSV';
    await kvs.set(DATASET_KEY, { id: `upload-${Date.now()}`, name, csv: text, uploadedAt: new Date().toISOString() });
    return { count: rows.length, name };
  } catch (e) {
    return { error: e.message };
  }
});

resolver.define('useSampleData', async () => {
  try {
    await kvs.delete(DATASET_KEY);
    return { ok: true };
  } catch (e) {
    return { error: e.message };
  }
});

resolver.define('createJiraIssue', async ({ payload }) => {
  try {
    const dataset = await loadDataset();
    const txn = getScored(dataset).find((t) => t.transactionId === payload.transactionId);
    if (!txn) return { error: 'Transaction not found.' };
    const links = await loadLinks(dataset.id);
    const result = await createIssueFor(txn, links, dataset.id);
    return { key: result.key, existing: result.existing };
  } catch (e) {
    return { error: e.message };
  }
});

resolver.define('createHighRiskIssues', async () => {
  try {
    const dataset = await loadDataset();
    const links = await loadLinks(dataset.id);
    const created = [];
    for (const txn of getScored(dataset).filter((t) => t.riskLevel === 'High')) {
      if (!links[txn.transactionId]) {
        const r = await createIssueFor(txn, links, dataset.id);
        created.push(r.key);
      }
    }
    return { created };
  } catch (e) {
    return { error: e.message };
  }
});

export const handler = resolver.getDefinitions();
