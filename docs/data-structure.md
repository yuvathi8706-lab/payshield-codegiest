# PayShield Data Structure

All data is synthetic. No real customer or card details are used.

## Input fields (from the CSV or sample data)

| Field | Type | Example | Used for |
|---|---|---|---|
| transactionId | string | TXN-100001 | Unique key, Jira link |
| timestamp | ISO 8601 UTC | 2026-12-01T08:19:00Z | Night-time and velocity rules |
| customerId | string | CUST-1009 | Per-customer behaviour |
| amount | number | 1943.28 | Amount rules |
| currency | string | USD | Display |
| merchant | string | Amazon | Display |
| merchantCategory | string | Cryptocurrency | Risky-category rule |
| transactionCountry | ISO country code | NG | Geo rules |
| customerHomeCountry | ISO country code | IN | Geo mismatch |
| ipCountry | ISO country code | RU | IP mismatch |
| deviceId | string | DEV-NEW-482 | New-device rule |
| paymentMethod | string | credit_card | Display |
| cardPresent | "true" or "false" | false | Card-not-present rule |

## Fields added by PayShield after scoring

| Field | Type | Example | Meaning |
|---|---|---|---|
| riskScore | number (0-100) | 88 | Total of triggered rule points, capped at 100 |
| riskLevel | Low, Medium or High | High | Low 0-29, Medium 30-59, High 60+ |
| triggeredRules | array of {ruleId, label, points} | see below | Why the transaction was flagged |
| jiraIssueKey | string or null | PAY-14 | Linked Jira issue |
| status | string | Investigating | New, Investigating, Confirmed fraud, False positive |

## Draft scoring rules (to be finalised by both team members)

| Rule | Points |
|---|---|
| Amount more than 5x the customer's average | 30 |
| Risky merchant category (crypto, gambling, gift cards) | 20 |
| IP country differs from home country | 20 |
| Transaction country differs from home country | 15 |
| New device for this customer | 15 |
| 4 or more transactions within 10 minutes | 25 |
| Card not present and amount over 10,000 | 10 |
| Transaction between 00:00 and 05:00 | 10 |

## Sample data

See sample-data/payshield_sample_transactions.csv (179 synthetic transactions).