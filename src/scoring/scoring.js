// PayShield explainable rule-based scoring. Pure functions: no Forge or Jira code in here,
// so it can be tested on its own and called from a resolver, a web trigger or a schedule.

const RISKY_CATEGORIES = ['Cryptocurrency', 'Gambling', 'Gift Cards'];
const TEN_MIN = 10 * 60 * 1000;

const THRESHOLDS = { medium: 30, high: 60 };
const MIN_BASELINE_AMOUNT = 20; // tiny amounts (e.g. card-testing charges) are ignored when judging what is 'typical'

// Each rule: id, label, points and a check(txn, ctx) that returns true or false.
// The label can be a function so it can include real numbers from the transaction.
const RULES = [
  {
    id: 'HIGH_AMOUNT', points: 30,
    check: (t, c) => c.median[t.customerId] > 0 && t.amount > 5 * c.median[t.customerId],
    label: (t, c) => `Amount is ${(t.amount / c.median[t.customerId]).toFixed(1)}x this customer's typical amount`,
  },
  {
    id: 'RISKY_MERCHANT', points: 20,
    check: (t) => RISKY_CATEGORIES.includes(t.merchantCategory),
    label: (t) => `Risky merchant category: ${t.merchantCategory}`,
  },
  {
    id: 'IP_MISMATCH', points: 20,
    check: (t) => t.ipCountry !== t.customerHomeCountry,
    label: (t) => `IP country (${t.ipCountry}) differs from home country (${t.customerHomeCountry})`,
  },
  {
    id: 'COUNTRY_MISMATCH', points: 15,
    check: (t) => t.transactionCountry !== t.customerHomeCountry,
    label: (t) => `Transaction country (${t.transactionCountry}) differs from home country (${t.customerHomeCountry})`,
  },
  {
    id: 'NEW_DEVICE', points: 15,
    check: (t, c) => c.primaryDevice[t.customerId] && t.deviceId !== c.primaryDevice[t.customerId],
    label: (t) => `New device for this customer (${t.deviceId})`,
  },
  {
    id: 'VELOCITY', points: 25,
    check: (t, c) => c.velocityIds.has(t.transactionId),
    label: () => '4 or more transactions by this customer within 10 minutes',
  },
  {
    id: 'CNP_LARGE', points: 10,
    check: (t) => t.cardPresent === 'false' && t.amount > 10000,
    label: (t) => `Card not present with a large amount (${t.amount})`,
  },
  {
    id: 'ODD_HOURS', points: 10,
    check: (t) => { const h = new Date(t.timestamp).getUTCHours(); return h >= 0 && h < 5; },
    label: () => 'Transaction between 00:00 and 05:00 UTC',
  },
];

function median(nums) {
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Works out per-customer facts from the whole batch (typical amount, usual device, bursts).
function buildContext(txns) {
  const byCustomer = {};
  txns.forEach((t) => { (byCustomer[t.customerId] = byCustomer[t.customerId] || []).push(t); });

  const ctx = { median: {}, primaryDevice: {}, velocityIds: new Set() };
  Object.entries(byCustomer).forEach(([cust, list]) => {
    // Customers with fewer than 3 transactions don't have enough history for an amount baseline.
    const baseline = list.map((t) => t.amount).filter((a) => a >= MIN_BASELINE_AMOUNT);
    ctx.median[cust] = baseline.length >= 3 ? median(baseline) : 0;

    const counts = {};
    list.forEach((t) => { counts[t.deviceId] = (counts[t.deviceId] || 0) + 1; });
    ctx.primaryDevice[cust] = list.length >= 3
      ? Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0] : null;

    // Burst check: a transaction is part of a burst if some 10-minute window containing it holds 4+.
    const times = list.map((t) => ({ id: t.transactionId, ms: new Date(t.timestamp).getTime() }))
      .sort((a, b) => a.ms - b.ms);
    times.forEach((startTxn) => {
      const inWindow = times.filter((x) => x.ms >= startTxn.ms && x.ms <= startTxn.ms + TEN_MIN);
      if (inWindow.length >= 4) inWindow.forEach((x) => ctx.velocityIds.add(x.id));
    });
  });
  return ctx;
}

function riskLevel(score) {
  if (score >= THRESHOLDS.high) return 'High';
  if (score >= THRESHOLDS.medium) return 'Medium';
  return 'Low';
}

// Takes raw transactions (amount may be a string from CSV) and returns them with scores added.
function scoreTransactions(rawTxns) {
  const txns = rawTxns.map((t) => ({ ...t, amount: Number(t.amount), cardPresent: String(t.cardPresent).trim().toLowerCase(),
    transactionCountry: String(t.transactionCountry).trim().toUpperCase(),
    customerHomeCountry: String(t.customerHomeCountry).trim().toUpperCase(),
    ipCountry: String(t.ipCountry).trim().toUpperCase() }));
  const ctx = buildContext(txns);
  return txns.map((t) => {
    const triggeredRules = RULES.filter((r) => r.check(t, ctx))
      .map((r) => ({ ruleId: r.id, label: r.label(t, ctx), points: r.points }));
    const riskScore = Math.min(100, triggeredRules.reduce((sum, r) => sum + r.points, 0));
    return { ...t, riskScore, riskLevel: riskLevel(riskScore), triggeredRules, jiraIssueKey: null, status: 'New' };
  });
}

// Numbers for the dashboard cards.
function summarize(scored) {
  const s = { total: scored.length, high: 0, medium: 0, low: 0, flaggedAmountByCurrency: {} };
  scored.forEach((t) => {
    s[t.riskLevel.toLowerCase()]++;
    if (t.riskLevel !== 'Low') {
      s.flaggedAmountByCurrency[t.currency] = (s.flaggedAmountByCurrency[t.currency] || 0) + t.amount;
    }
  });
  return s;
}

module.exports = { scoreTransactions, summarize, riskLevel, RULES, THRESHOLDS };
