// Run with:  node test/run-scoring.js ../sample-data/payshield_sample_transactions.csv
const fs = require('fs');
const path = require('path');
const { parseCsv, validateTransactions } = require('../src/scoring/csv');
const { scoreTransactions, summarize } = require('../src/scoring/scoring');

const file = process.argv[2] || path.join(__dirname, '../../sample-data/payshield_sample_transactions.csv');
const rows = parseCsv(fs.readFileSync(file, 'utf8'));
const check = validateTransactions(rows);
if (!check.ok) { console.error('Invalid file:', check.error); process.exit(1); }

const scored = scoreTransactions(rows).sort((a, b) => b.riskScore - a.riskScore);
console.log('Summary:', JSON.stringify(summarize(scored)));
console.log('\nTop 12 by risk score:');
scored.slice(0, 12).forEach((t) => {
  console.log(`${t.transactionId} ${t.customerId} ${t.riskScore} ${t.riskLevel} ${t.merchant} ${t.amount} ${t.currency}`);
  t.triggeredRules.forEach((r) => console.log(`    +${r.points} ${r.label}`));
});
