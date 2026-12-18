import Resolver from '@forge/resolver';
import { parseCsv, validateTransactions } from '../scoring/csv';
import { scoreTransactions, summarize } from '../scoring/scoring';
import { SAMPLE_CSV } from '../data/sampleCsv';

const resolver = new Resolver();

// Loads the bundled sample data, scores it and returns everything the dashboard needs.
resolver.define('getDashboardData', async () => {
  const rows = parseCsv(SAMPLE_CSV);
  const check = validateTransactions(rows);
  if (!check.ok) return { error: check.error };

  const scored = scoreTransactions(rows).sort((a, b) => b.riskScore - a.riskScore);
  return { summary: summarize(scored), transactions: scored };
});

export const handler = resolver.getDefinitions();
