# PayShield

**Explainable payment fraud detection and intelligence for Jira.**

PayShield helps fraud teams detect suspicious payments, understand exactly why they were flagged, and manage the investigation as Jira issues, all without leaving Jira.

Built with **Atlassian Forge** for **Atlassian Codegeist 2026** (category: Apps for Specialized Industries, Finance).

> All data in this project is **synthetic**. No real customer or card details are used or stored.

---

## What it does

1. **Loads transactions** from built-in sample data or an uploaded CSV file.
2. **Scores every transaction** from 0 to 100 using transparent, explainable rules.
3. **Classifies** each one as **Low**, **Medium** or **High** risk.
4. **Explains every alert**: the detail view lists each rule that fired, with its points.
5. **Shows analytics**: risk distribution, which rules trigger most, and which merchant categories are flagged most.
6. **Creates Jira issues** for suspicious transactions (one click, or all High-risk at once) containing the transaction details, score and reasons.
7. **Tracks the investigation** by reading each issue's live status, assignee and last-updated time back from Jira.

The scoring is rule-based on purpose: every score can be explained to an analyst, an auditor or a regulator, which a black-box model cannot offer.

## How it works with Atlassian

| Atlassian capability | How PayShield uses it |
|---|---|
| **Forge** (Runs on Atlassian) | The whole app: UI Kit frontend, resolver functions, storage |
| **Jira** `jira:globalPage` | PayShield appears as its own page under **Apps** |
| **Jira REST API** | Creates issues, reads issue status, assignee and update time, lists projects |
| **Forge Key-Value Store** | Saves the uploaded dataset, the project choice, and which transaction maps to which Jira issue |

Jira is central to the workflow: a flagged transaction becomes a Jira issue, and the dashboard follows that issue until it is resolved. Investigators work in the tool they already use.

### Permissions requested

- `read:jira-work`: read issue status, assignee and projects
- `write:jira-work`: create investigation issues
- `storage:app`: store the dataset, settings and issue links

No data leaves Atlassian: the app makes no external network calls.

---

## Installing the app (for judges)

1. Open the installation link: https://developer.atlassian.com/console/install/89b59768-35af-4517-9894-f36cdc024608?signature=AYABeCXITHD0sLTIsCrSgnjAYGwAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBRTwR3Rr3bPA2pxbLoEpAPgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDP8BCVE0z5aveu5WrQIBEIA7c41q8hacwYJ1dsV2dzcHMIB%2B99Hi%2FmaqxTWh5RRB3IvSo2c8QKBteROU5QeU3BPCRQ8ia4q778cY8V4AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHepeZmnAfevDWlnMeRasz%2BAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMg6dmYskqYRjSxAa%2BAgEQgDtk%2BylXXHxk%2FvecTUwLZh907c9P5XOSFoaH9eKQJLpPjyv3UNKaVbwmEChu7ypTpp2GSYFYHOrwPW4MXwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAd7fadgOgDqx90xUX3ycQ3UAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwLfXJreXf8AOu3qIwCARCAO3D8MQy0I2EmsCoSbSQvNY6801gDOtzn5HSq6ieBwWJYLsm1wgxi3H6qnFsyGbGnxCC3o%2B3TGKw65IG7AgAAAAAMAAAQAAAAAAAAAAAAAAAAANbKeNtfh5c%2F7xDyHiCg13r%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI865bHonKqBQacU8ksfvO1GoyXEApskL5tjUKRQDSaoj6X%2FEJGYg4XxdzFD5GhpBBKXIBqKMTFfwF6VkHM2KzkFGw%3D&product=jira
2. Choose your Jira site and accept the permissions.
3. In Jira, click **Apps** in the left sidebar and open **PayShield**.

Note: installing an app requires being an admin of the Jira site. If you don't have admin rights anywhere, create a free Jira Cloud site at https://www.atlassian.com/software/jira/free and install there.

### First-time setup

You need at least one Jira project to receive investigation issues.

- If the site has **one project**, PayShield uses it automatically.
- If it has several, pick one in the **Investigation project** selector at the top of the dashboard. The choice is remembered.
- If it has none, create a Jira software project first, then reload the page.

### Suggested walkthrough (about 3 minutes)

1. Open PayShield. It starts on the built-in sample data (179 transactions, 6 High, 15 Medium, 158 Low).
2. Look at the **Risk analytics** charts.
3. In **Fraud alerts**, click **View** on the top transaction (score 100) to see **why it was flagged**.
4. Click **Create Jira issue**. A link to the new issue appears. Open it to see the details and reasons in Jira.
5. In Jira, move that issue to **In Progress** and assign it to yourself.
6. Back in PayShield, click **Refresh statuses**. The status, assignee and the **Investigations** card update.
7. Click **Create issues for all High risk** to raise the remaining High-risk alerts at once. Running it again creates no duplicates.
8. Upload your own file (see format below), or use the files in `sample-data/`.

---

## CSV format

One header row, then one transaction per row. Maximum **1,000 transactions** per file.

| Column | Example | Notes |
|---|---|---|
| `transactionId` | TXN-100001 | Unique per file |
| `timestamp` | 2026-12-01T08:19:00Z | ISO 8601, UTC |
| `customerId` | CUST-1009 | |
| `amount` | 1943.28 | Number |
| `currency` | USD | |
| `merchant` | Amazon | |
| `merchantCategory` | Cryptocurrency | `Cryptocurrency`, `Gambling` and `Gift Cards` count as risky |
| `transactionCountry` | NG | ISO country code |
| `customerHomeCountry` | IN | ISO country code |
| `ipCountry` | RU | ISO country code |
| `deviceId` | DEV-2027 | |
| `paymentMethod` | credit_card | |
| `cardPresent` | true / false | |

Invalid files are rejected with a message naming the row and the problem, and the previous data stays loaded. A ready-made example is in `sample-data/payshield_sample_transactions.csv`, and `sample-data/edge-cases/` holds files that exercise error handling.

**Real-world note:** the demo loads transactions from a file. In production, the same scoring function could be fed by a Forge web trigger (a payment system posting each transaction) or a scheduled pull from a payment provider's API. The scoring code is independent of where the data comes from.

---

## Risk scoring rules

A transaction's score is the sum of the points of every rule that fires, capped at 100.

| Rule | Points |
|---|---|
| Amount more than 5x the customer's typical amount | 30 |
| Risky merchant category (cryptocurrency, gambling, gift cards) | 20 |
| IP country differs from the customer's home country | 20 |
| Transaction country differs from the home country | 15 |
| New device for this customer | 15 |
| 4 or more transactions by the customer within 10 minutes | 25 |
| Card not present and amount over 10,000 | 10 |
| Transaction between 00:00 and 05:00 UTC | 10 |

**Levels:** Low 0 to 29, Medium 30 to 59, High 60 and above.

A customer's "typical amount" is the median of their transactions, ignoring tiny amounts (under 20) so that card-testing charges don't distort it.

---

## Project structure

```
manifest.yml            Forge app configuration (module, permissions)
src/
  frontend/index.jsx    Dashboard UI (Forge UI Kit)
  resolvers/index.js    Backend: data loading, Jira API calls, storage
  scoring/scoring.js    Fraud rules and risk classification (no Forge code)
  scoring/csv.js        CSV parsing and validation
  data/sampleCsv.js     Bundled synthetic sample data
sample-data/            Example and edge-case CSV files
docs/                   Data structure notes
test/                   Scoring and validation tests
```

---

## Developer setup

Requirements: a recent Node.js LTS supported by Forge, the Forge CLI, and a free Atlassian developer site.

```bash
npm install -g @forge/cli
forge login
git clone <this repository>
cd <repository folder>
npm install
forge register          # only if you want your own app ID
forge deploy
forge install           # choose Jira and your site
forge tunnel            # optional: live reload while developing
```

After changing permissions in `manifest.yml`, redeploy and run `forge install --upgrade`.

### Tests

```bash
node test/run-scoring.js sample-data/payshield_sample_transactions.csv
node test/run-upload-tests.js
```

The first prints the score summary and the top alerts with their reasons. The second runs the CSV validation and decoding checks.

---

## Limitations

- Demo data is loaded from a file. There is no live payment feed (see the real-world note above).
- Uploaded files are limited to 1,000 transactions.
- Scoring is rule-based, so it will not catch fraud patterns the rules don't describe.
- The file picker and charts use Forge UI Kit components that Atlassian currently labels as Preview.
- A **paste CSV** box is provided as a fallback in case the file picker misbehaves.

## Troubleshooting

| Problem | What to do |
|---|---|
| PayShield isn't in the Apps list | Hard refresh the page (`Ctrl + Shift + R`) |
| "Choose a Jira project first" | Pick a project in the Investigation project selector |
| Issue creation fails | Check you can create issues in the chosen project; the red message shows Jira's reason |
| File rejected | Read the message: it names the row and the problem |
| Status shows UNKNOWN | Click **Refresh statuses**; the issue may have been deleted in Jira |

## License

Created for the Atlassian Codegeist 2026 hackathon.
