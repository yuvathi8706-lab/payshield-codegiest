import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { parseCsv, validateTransactions, decodeFileData } from '../scoring/csv';
import { scoreTransactions, summarize } from '../scoring/scoring';
import { SAMPLE_CSV } from '../data/sampleCsv';

const PREFERRED_ISSUE_TYPE = 'Task'; // used if the project has it, otherwise the first normal issue type
const SETTINGS_KEY = 'settings'; // { projectKey } chosen in the dashboard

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

// ---- Which Jira project do investigations go into? Chosen in the dashboard. ----
async function listProjects() {
  try {
    const res = await api.asUser().requestJira(route`/rest/api/3/project/search?maxResults=50&orderBy=name`);
    if (!res.ok) return [];
    const data = await res.json();
    return (data.values || []).map((p) => ({ key: p.key, name: p.name }));
  } catch (e) {
    return [];
  }
}

// Saved choice first; otherwise use the only project, or a project with key PAYS if there is one.
async function currentProjectKey(projects) {
  const settings = await kvs.get(SETTINGS_KEY);
  if (settings && settings.projectKey && projects.some((p) => p.key === settings.projectKey)) return settings.projectKey;
  if (projects.length === 1) return projects[0].key;
  const pays = projects.find((p) => p.key === 'PAYS');
  return pays ? pays.key : null;
}

async function resolveTarget() {
  const projects = await listProjects();
  const projectKey = await currentProjectKey(projects);
  if (!projectKey) throw new Error('Choose a Jira project first, using the project selector at the top of the dashboard.');
  const res = await api.asUser().requestJira(route`/rest/api/3/project/${projectKey}`);
  if (!res.ok) throw new Error(`Could not read project ${projectKey} (Jira returned ${res.status}).`);
  const project = await res.json();
  const types = (project.issueTypes || []).filter((t) => !t.subtask);
  const type = types.find((t) => t.name === PREFERRED_ISSUE_TYPE) || types[0];
  if (!type) throw new Error(`Project ${projectKey} has no issue types that PayShield can create.`);
  return { projectKey, issueType: type.name };
}

// Asks Jira for the current state of every linked issue (this is how we track investigations).
// Uses Jira's status category (new / indeterminate / done) so it works with any workflow's status names.
const FIELDS = 'status,assignee,updated';

function toInfo(issue) {
  const f = issue.fields || {};
  return {
    status: f.status ? f.status.name : 'Unknown',
    category: f.status && f.status.statusCategory ? f.status.statusCategory.key : 'new',
    assignee: f.assignee ? f.assignee.displayName : 'Unassigned',
    updated: f.updated || null,
  };
}

async function fetchStatuses(keys) {
  const out = {};
  if (!keys.length) return out;
  try {
    const res = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ jql: `key in (${keys.join(',')})`, fields: FIELDS.split(','), maxResults: 100 }),
    });
    if (res.ok) {
      const data = await res.json();
      (data.issues || []).forEach((i) => { out[i.key] = toInfo(i); });
    }
  } catch (e) {
    // fall through to the per-issue lookup below
  }
  // Search can lag behind for brand-new issues, so fetch any missing ones directly.
  for (const key of keys.filter((k) => !out[k])) {
    try {
      const res = await api.asUser().requestJira(route`/rest/api/3/issue/${key}?fields=${FIELDS}`);
      if (res.ok) out[key] = toInfo(await res.json());
    } catch (e) {
      // leave it out; the dashboard will show Unknown
    }
  }
  return out;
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
async function createIssueFor(txn, links, datasetId, target) {
  if (links[txn.transactionId]) return { key: links[txn.transactionId], existing: true };

  const res = await api.asUser().requestJira(route`/rest/api/3/issue`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({
      fields: {
        project: { key: target.projectKey },
        issuetype: { name: target.issueType },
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
    const projects = await listProjects();
    const projectKey = await currentProjectKey(projects);
    const transactions = scored.map((t) => {
      const key = links[t.transactionId] || null;
      const info = key ? statuses[key] : null;
      return {
        ...t,
        jiraIssueKey: key,
        status: key ? (info ? info.status : 'Unknown') : 'No issue',
        statusCategory: info ? info.category : 'new',
        assignee: info ? info.assignee : null,
        updatedAt: info ? info.updated : null,
      };
    });
    return {
      summary: summarize(transactions),
      transactions,
      projectKey,
      projects,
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

resolver.define('saveSettings', async ({ payload }) => {
  try {
    await kvs.set(SETTINGS_KEY, { projectKey: payload.projectKey });
    return { ok: true };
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
    const target = await resolveTarget();
    const result = await createIssueFor(txn, links, dataset.id, target);
    return { key: result.key, existing: result.existing };
  } catch (e) {
    return { error: e.message };
  }
});

resolver.define('createHighRiskIssues', async () => {
  try {
    const dataset = await loadDataset();
    const links = await loadLinks(dataset.id);
    const target = await resolveTarget();
    const created = [];
    for (const txn of getScored(dataset).filter((t) => t.riskLevel === 'High')) {
      if (!links[txn.transactionId]) {
        const r = await createIssueFor(txn, links, dataset.id, target);
        created.push(r.key);
      }
    }
    return { created };
  } catch (e) {
    return { error: e.message };
  }
});

export const handler = resolver.getDefinitions();
