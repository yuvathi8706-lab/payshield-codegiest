import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { parseCsv, validateTransactions } from '../scoring/csv';
import { scoreTransactions, summarize } from '../scoring/scoring';
import { SAMPLE_CSV } from '../data/sampleCsv';

// ---- Change these two if your Jira project is different ----
const PROJECT_KEY = 'PAYS';
const ISSUE_TYPE = 'Task';
// ------------------------------------------------------------

const LINKS_KEY = 'issue-links'; // one stored object: { "TXN-100115": "PAYS-2", ... }
const JSON_HEADERS = { Accept: 'application/json', 'Content-Type': 'application/json' };

const resolver = new Resolver();

function getScored() {
  const rows = parseCsv(SAMPLE_CSV);
  const check = validateTransactions(rows);
  if (!check.ok) throw new Error(check.error);
  return scoreTransactions(rows).sort((a, b) => b.riskScore - a.riskScore);
}

async function loadLinks() {
  return (await kvs.get(LINKS_KEY)) || {};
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
async function createIssueFor(txn, links) {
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
  await kvs.set(LINKS_KEY, links);
  return { key: data.key, existing: false };
}

resolver.define('getDashboardData', async () => {
  try {
    const scored = getScored();
    const links = await loadLinks();
    const statuses = await fetchStatuses(Object.values(links));
    const transactions = scored.map((t) => {
      const key = links[t.transactionId] || null;
      return { ...t, jiraIssueKey: key, status: key ? statuses[key] || 'Unknown' : 'No issue' };
    });
    return { summary: summarize(transactions), transactions, projectKey: PROJECT_KEY };
  } catch (e) {
    return { error: e.message };
  }
});

resolver.define('createJiraIssue', async ({ payload }) => {
  try {
    const txn = getScored().find((t) => t.transactionId === payload.transactionId);
    if (!txn) return { error: 'Transaction not found.' };
    const links = await loadLinks();
    const result = await createIssueFor(txn, links);
    return { key: result.key, existing: result.existing };
  } catch (e) {
    return { error: e.message };
  }
});

resolver.define('createHighRiskIssues', async () => {
  try {
    const links = await loadLinks();
    const created = [];
    for (const txn of getScored().filter((t) => t.riskLevel === 'High')) {
      if (!links[txn.transactionId]) {
        const r = await createIssueFor(txn, links);
        created.push(r.key);
      }
    }
    return { created };
  } catch (e) {
    return { error: e.message };
  }
});

export const handler = resolver.getDefinitions();
