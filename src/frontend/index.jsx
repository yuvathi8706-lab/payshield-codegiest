import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Inline, Stack, Heading, Text, Strong, Lozenge, Button, Spinner,
  SectionMessage, DynamicTable, Select, Textfield, xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';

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

const StatCard = ({ label, value, hint }) => (
  <Box xcss={cardStyle}>
    <Stack space="space.050">
      <Text><Strong>{label}</Strong></Text>
      <Heading size="large">{String(value)}</Heading>
      <Text>{hint}</Text>
    </Stack>
  </Box>
);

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

  const load = () => {
    setData(null);
    setError(null);
    invoke('getDashboardData')
      .then((res) => (res.error ? setError(res.error) : setData(res)))
      .catch((e) => setError(String(e)));
  };
  useEffect(load, []);

  if (error) return <SectionMessage appearance="error" title="Could not load data"><Text>{error}</Text></SectionMessage>;
  if (!data) return <Spinner size="large" />;

  const { summary, transactions } = data;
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
      { key: 'action', content: '' },
    ],
  };

  const rows = visible.map((t) => ({
    key: t.transactionId,
    cells: [
      { key: t.transactionId, content: t.transactionId },
      { key: t.customerId, content: t.customerId },
      { key: t.amount, content: `${t.currency} ${t.amount.toLocaleString()}` },
      { key: t.merchant, content: t.merchant },
      { key: t.riskScore, content: String(t.riskScore) },
      { key: t.riskLevel, content: <RiskLozenge level={t.riskLevel} /> },
      { key: `v-${t.transactionId}`, content: <Button onClick={() => setSelected(t)}>View</Button> },
    ],
  }));

  return (
    <Stack space="space.300">
      <Inline spread="space-between" alignBlock="center">
        <Stack space="space.050">
          <Heading size="xlarge">PayShield</Heading>
          <Text>Payment fraud intelligence for Jira. Using synthetic sample data.</Text>
        </Stack>
        <Button appearance="primary" onClick={load}>Reload sample data</Button>
      </Inline>

      <Inline space="space.200">
        <StatCard label="Transactions" value={summary.total} hint="analysed" />
        <StatCard label="High risk" value={summary.high} hint="score 60 and above" />
        <StatCard label="Medium risk" value={summary.medium} hint="score 30 to 59" />
        <StatCard label="Low risk" value={summary.low} hint="score under 30" />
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
            <Inline space="space.100">
              <Button isDisabled>Create Jira issue (Day 4)</Button>
              <Button onClick={() => setSelected(null)}>Close</Button>
            </Inline>
          </Stack>
        </Box>
      )}
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
