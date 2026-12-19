import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Inline, Stack, Heading, Text, Strong, Lozenge, Button, Spinner,
  SectionMessage, DynamicTable, Select, Textfield, TextArea, FilePicker, xcss,
} from '@forge/react';
import * as UIKit from '@forge/react';
import { invoke, router } from '@forge/bridge';

const cardStyle = xcss({
  backgroundColor: 'elevation.surface.raised',
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'border.radius',
  padding: 'space.200',
  minWidth: '160px',
});

const LEVEL_APPEARANCE = { High: 'removed', Medium: 'moved', Low: 'success' };

const RiskLozenge = ({ level }) => (
  <Lozenge appearance={LEVEL_APPEARANCE[level]} isBold>{level.toUpperCase()}</Lozenge>
);

// Jira groups every workflow status into three categories, so this works whatever the statuses are called.
const CATEGORY_APPEARANCE = { done: 'success', indeterminate: 'inprogress', new: 'default' };

const StatusLozenge = ({ txn }) =>
  txn.status === 'No issue'
    ? <Text>-</Text>
    : <Lozenge appearance={CATEGORY_APPEARANCE[txn.statusCategory] || 'default'}>{txn.status.toUpperCase()}</Lozenge>;

const IssueLink = ({ issueKey }) =>
  issueKey ? <Button appearance="link" onClick={() => router.navigate(`/browse/${issueKey}`)}>{issueKey}</Button> : <Text>-</Text>;

const StatCard = ({ label, value, hint }) => (
  <Box xcss={cardStyle}>
    <Stack space="space.050">
      <Text><Strong>{label}</Strong></Text>
      <Heading size="large">{String(value)}</Heading>
      <Text>{hint}</Text>
    </Stack>
  </Box>
);

const chartCardStyle = xcss({
  backgroundColor: 'elevation.surface.raised',
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'border.radius',
  padding: 'space.200',
  minWidth: '300px',
});

// If a chart ever fails to render, show a note instead of breaking the whole dashboard.
class ChartBoundary extends React.Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <Text>Chart unavailable.</Text> : this.props.children; }
}

const ChartCard = ({ title, subtitle, isEmpty, children }) => (
  <Box xcss={chartCardStyle}>
    <Stack space="space.100">
      <Text><Strong>{title}</Strong></Text>
      <Text>{subtitle}</Text>
      {isEmpty ? <Text>No data yet.</Text> : <ChartBoundary>{children}</ChartBoundary>}
    </Stack>
  </Box>
);

const RULE_NAMES = {
  HIGH_AMOUNT: 'Unusually high amount',
  RISKY_MERCHANT: 'Risky merchant category',
  IP_MISMATCH: 'IP country mismatch',
  COUNTRY_MISMATCH: 'Foreign transaction country',
  NEW_DEVICE: 'New device',
  VELOCITY: 'Rapid repeat transactions',
  CNP_LARGE: 'Large card-not-present',
  ODD_HOURS: 'Odd hours (00:00-05:00)',
};

const LEVEL_OPTIONS = [
  { label: 'All risk levels', value: 'All' },
  { label: 'High', value: 'High' },
  { label: 'Medium', value: 'Medium' },
  { label: 'Low', value: 'Low' },
];

const App = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [level, setLevel] = useState('All');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [pasted, setPasted] = useState('');

  // Loads data from the backend. Keeps the old screen visible while refreshing.
  const refresh = () =>
    invoke('getDashboardData')
      .then((res) => {
        if (res.error) { setError(res.error); return; }
        setError(null);
        setData(res);
        setSelected((s) => (s ? res.transactions.find((t) => t.transactionId === s.transactionId) || null : null));
      })
      .catch((e) => setError(String(e)));

  useEffect(() => { refresh(); }, []);

  const createIssue = (t) => {
    setBusy(true);
    setNotice(null);
    invoke('createJiraIssue', { transactionId: t.transactionId })
      .then((res) => {
        if (res.error) setNotice({ type: 'error', text: res.error });
        else setNotice({ type: 'success', text: `${res.existing ? 'Already linked to' : 'Created'} Jira issue ${res.key}.` });
        return refresh();
      })
      .catch((e) => setNotice({ type: 'error', text: String(e) }))
      .finally(() => setBusy(false));
  };

  const sendUpload = (payload) => {
    setBusy(true);
    setNotice(null);
    invoke('uploadCsv', payload)
      .then((res) => {
        if (res.error) { setNotice({ type: 'error', text: res.error }); return undefined; }
        setNotice({ type: 'success', text: `Loaded ${res.count} transactions from ${res.name}.` });
        setSelected(null);
        return refresh();
      })
      .catch((e) => setNotice({ type: 'error', text: String(e) }))
      .finally(() => setBusy(false));
  };

  const onFiles = (files) => {
    if (files && files.length) sendUpload({ data: files[0].data, fileName: files[0].name });
  };

  const useSample = () => {
    setBusy(true);
    setNotice(null);
    invoke('useSampleData')
      .then(() => { setSelected(null); setNotice({ type: 'success', text: 'Switched back to the built-in sample data.' }); return refresh(); })
      .catch((e) => setNotice({ type: 'error', text: String(e) }))
      .finally(() => setBusy(false));
  };

  const createAllHigh = () => {
    setBusy(true);
    setNotice(null);
    invoke('createHighRiskIssues')
      .then((res) => {
        if (res.error) setNotice({ type: 'error', text: res.error });
        else setNotice({ type: 'success', text: res.created.length ? `Created ${res.created.length} Jira issues: ${res.created.join(', ')}` : 'All High-risk transactions already have Jira issues.' });
        return refresh();
      })
      .catch((e) => setNotice({ type: 'error', text: String(e) }))
      .finally(() => setBusy(false));
  };

  if (error && !data) return <SectionMessage appearance="error" title="Could not load data"><Text>{error}</Text></SectionMessage>;
  if (!data) return <Spinner size="large" />;

  const { summary, transactions } = data;
  const linked = transactions.filter((t) => t.jiraIssueKey);
  const done = linked.filter((t) => t.statusCategory === 'done').length;
  const inProgress = linked.filter((t) => t.statusCategory === 'indeterminate').length;
  const todo = linked.length - done - inProgress;

  const { DonutChart, HorizontalBarChart, BarChart } = UIKit;
  const flagged = transactions.filter((t) => t.riskLevel !== 'Low');
  const ruleCounts = {};
  const categoryCounts = {};
  flagged.forEach((t) => {
    t.triggeredRules.forEach((r) => { ruleCounts[r.ruleId] = (ruleCounts[r.ruleId] || 0) + 1; });
    categoryCounts[t.merchantCategory] = (categoryCounts[t.merchantCategory] || 0) + 1;
  });
  const ruleData = Object.entries(ruleCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([id, count]) => ({ rule: RULE_NAMES[id] || id, count }));
  const categoryData = Object.entries(categoryCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([category, count]) => ({ category, count }));
  const donutData = [
    { level: 'High', count: summary.high },
    { level: 'Medium', count: summary.medium },
    { level: 'Low', count: summary.low },
  ];
  const levelPalette = [
    { key: 'High', value: '#C9372C' },
    { key: 'Medium', value: '#E2B203' },
    { key: 'Low', value: '#22A06B' },
  ];

  const projectOptions = (data.projects || []).map((p) => ({ label: `${p.name} (${p.key})`, value: p.key }));
  const currentProject = projectOptions.find((o) => o.value === data.projectKey);
  const chooseProject = (opt) => {
    invoke('saveSettings', { projectKey: opt.value })
      .then(() => { setNotice({ type: 'success', text: `New issues will be created in ${opt.label}.` }); return refresh(); })
      .catch((e) => setNotice({ type: 'error', text: String(e) }));
  };

  const term = search.trim().toLowerCase();
  const visible = transactions.filter((t) =>
    (level === 'All' || t.riskLevel === level) &&
    (!term || t.transactionId.toLowerCase().includes(term) || t.customerId.toLowerCase().includes(term)));

  const head = {
    cells: [
      { key: 'id', content: 'Transaction' },
      { key: 'customer', content: 'Customer' },
      { key: 'amount', content: 'Amount' },
      { key: 'merchant', content: 'Merchant' },
      { key: 'score', content: 'Score', isSortable: true },
      { key: 'risk', content: 'Risk' },
      { key: 'jira', content: 'Jira issue' },
      { key: 'status', content: 'Status' },
      { key: 'action', content: '' },
    ],
  };

  const rows = visible.map((t) => ({
    key: t.transactionId,
    cells: [
      // Every cell key must be unique within its row, so most are prefixed with the column name.
      // Only the Score key stays a plain number because the table sorts on it.
      { key: `id-${t.transactionId}`, content: t.transactionId },
      { key: `cust-${t.customerId}`, content: t.customerId },
      { key: `amt-${t.amount}`, content: `${t.currency} ${t.amount.toLocaleString()}` },
      { key: `mer-${t.merchant}`, content: t.merchant },
      { key: t.riskScore, content: String(t.riskScore) },
      { key: `lvl-${t.riskLevel}`, content: <RiskLozenge level={t.riskLevel} /> },
      { key: `j-${t.transactionId}`, content: <IssueLink issueKey={t.jiraIssueKey} /> },
      { key: `s-${t.transactionId}`, content: <StatusLozenge txn={t} /> },
      { key: `v-${t.transactionId}`, content: <Button onClick={() => setSelected(t)}>View</Button> },
    ],
  }));

  return (
    <Stack space="space.300">
      <Inline spread="space-between" alignBlock="center">
        <Stack space="space.050">
          <Text><Strong>Payment fraud intelligence for Jira</Strong></Text>
          <Text>Detect suspicious payments, see exactly why, and investigate them as Jira issues.</Text>
        </Stack>
        <Inline space="space.100">
          <Button onClick={() => refresh()}>Refresh statuses</Button>
          <Button appearance="primary" isDisabled={busy || !data.projectKey} onClick={createAllHigh}>Create issues for all High risk</Button>
        </Inline>
      </Inline>

      {notice && (
        <SectionMessage appearance={notice.type === 'error' ? 'error' : 'success'}>
          <Text>{notice.text}</Text>
        </SectionMessage>
      )}

      <Box xcss={cardStyle}>
        <Stack space="space.100">
          <Text><Strong>Investigation project</Strong></Text>
          <Text>Jira issues for suspicious transactions are created in this project.</Text>
          {projectOptions.length === 0 ? (
            <SectionMessage appearance="warning">
              <Text>No Jira projects found. Create a Jira software project first, then reload this page.</Text>
            </SectionMessage>
          ) : (
            <Box xcss={xcss({ width: '320px' })}>
              <Select
                key={data.projectKey || 'none'}
                options={projectOptions}
                defaultValue={currentProject}
                placeholder="Choose a project"
                onChange={chooseProject}
              />
            </Box>
          )}
          {!data.projectKey && projectOptions.length > 0 && (
            <SectionMessage appearance="warning"><Text>Choose a project before creating issues.</Text></SectionMessage>
          )}
        </Stack>
      </Box>

      <Box xcss={cardStyle}>
        <Stack space="space.150">
          <Inline spread="space-between" alignBlock="center">
            <Stack space="space.050">
              <Text><Strong>Data source</Strong></Text>
              <Text>{data.datasetName} · {summary.total} transactions</Text>
            </Stack>
            {data.datasetId !== 'sample' && (
              <Button isDisabled={busy} onClick={useSample}>Switch back to sample data</Button>
            )}
          </Inline>
          <FilePicker
            label="Upload a transaction CSV"
            description="Required columns are listed in docs/data-structure.md. Use synthetic data only."
            onChange={onFiles}
          />
          <TextArea placeholder="Or paste CSV text here, including the header row" onChange={(e) => setPasted(e.target.value)} />
          <Inline>
            <Button isDisabled={busy || !pasted.trim()} onClick={() => sendUpload({ text: pasted, fileName: 'Pasted CSV' })}>
              Analyse pasted CSV
            </Button>
          </Inline>
        </Stack>
      </Box>

      <Inline space="space.200" shouldWrap>
        <StatCard label="Transactions" value={summary.total} hint="analysed" />
        <StatCard label="High risk" value={summary.high} hint="score 60 and above" />
        <StatCard label="Medium risk" value={summary.medium} hint="score 30 to 59" />
        <StatCard label="Low risk" value={summary.low} hint="score under 30" />
        <StatCard label="Investigations" value={linked.length} hint={`To do ${todo} · In progress ${inProgress} · Done ${done}`} />
      </Inline>

      <Heading size="medium">Risk analytics</Heading>
      <Inline space="space.200" shouldWrap alignBlock="start">
        <ChartCard title="Risk distribution" subtitle="All analysed transactions" isEmpty={summary.total === 0}>
          <DonutChart
            data={donutData}
            colorAccessor="level"
            labelAccessor="level"
            valueAccessor="count"
            colorPalette={levelPalette}
            showMarkLabels
          />
        </ChartCard>
        <ChartCard title="What triggers alerts" subtitle="Rules fired on Medium and High transactions" isEmpty={ruleData.length === 0}>
          <HorizontalBarChart data={ruleData} xAccessor="rule" yAccessor="count" height={300} />
        </ChartCard>
        <ChartCard title="Flagged by merchant category" subtitle="Medium and High transactions" isEmpty={categoryData.length === 0}>
          <BarChart data={categoryData} xAccessor="category" yAccessor="count" height={300} />
        </ChartCard>
      </Inline>

      <Heading size="medium">Fraud alerts</Heading>
      <Inline space="space.200" alignBlock="end">
        <Box xcss={xcss({ width: '220px' })}>
          <Textfield placeholder="Search ID or customer" onChange={(e) => setSearch(e.target.value)} />
        </Box>
        <Box xcss={xcss({ width: '200px' })}>
          <Select
            options={LEVEL_OPTIONS}
            defaultValue={LEVEL_OPTIONS[0]}
            onChange={(opt) => setLevel(opt.value)}
          />
        </Box>
      </Inline>

      <DynamicTable
        key={data.datasetId}
        head={head}
        rows={rows}
        rowsPerPage={10}
        defaultSortKey="score"
        defaultSortOrder="DESC"
        emptyView="No transactions match your filters."
      />

      {selected && (
        <Box xcss={cardStyle}>
          <Stack space="space.150">
            <Inline spread="space-between" alignBlock="center">
              <Heading size="medium">{selected.transactionId}</Heading>
              <RiskLozenge level={selected.riskLevel} />
            </Inline>
            <Text>
              {selected.customerId} · {selected.merchant} ({selected.merchantCategory}) ·{' '}
              {selected.currency} {selected.amount.toLocaleString()} · {selected.paymentMethod}
            </Text>
            <Text>
              Country {selected.transactionCountry}, IP {selected.ipCountry}, home {selected.customerHomeCountry}, device {selected.deviceId}
            </Text>
            <Text><Strong>Why flagged (risk score {selected.riskScore}/100)</Strong></Text>
            {selected.triggeredRules.length === 0 ? (
              <Text>No risk rules triggered.</Text>
            ) : (
              selected.triggeredRules.map((r) => (
                <Text key={r.ruleId}>+{r.points}  {r.label}</Text>
              ))
            )}
            {selected.jiraIssueKey && (
              <Text>
                Investigation: {selected.status} · Assignee: {selected.assignee} · Last updated: {selected.updatedAt ? new Date(selected.updatedAt).toLocaleString() : 'n/a'}
              </Text>
            )}
            <Inline space="space.100" alignBlock="center">
              {selected.jiraIssueKey ? (
                <>
                  <Text>Jira issue:</Text>
                  <IssueLink issueKey={selected.jiraIssueKey} />
                  <StatusLozenge txn={selected} />
                </>
              ) : (
                <Button appearance="primary" isDisabled={busy || !data.projectKey} onClick={() => createIssue(selected)}>
                  {busy ? 'Creating...' : 'Create Jira issue'}
                </Button>
              )}
              <Button onClick={() => setSelected(null)}>Close</Button>
            </Inline>
          </Stack>
        </Box>
      )}
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
