// Run with: node test\run-upload-tests.js
const { parseCsv, validateTransactions, decodeFileData } = require('../src/scoring/csv');
const { scoreTransactions } = require('../src/scoring/scoring');
const header = 'transactionId,timestamp,customerId,amount,currency,merchant,merchantCategory,transactionCountry,customerHomeCountry,ipCountry,deviceId,paymentMethod,cardPresent';
const good = (id) => `${id},2026-12-01T08:19:00Z,C1,100,USD,Amazon,Retail,US,US,US,D1,credit_card,TRUE`;
let pass = 0, fail = 0;
const t = (name, cond) => { cond ? pass++ : fail++; console.log((cond ? 'PASS ' : 'FAIL ') + name); };

const csv = [header, good('T1'), good('T2'), good('T3')].join('\r\n');
t('valid file passes', validateTransactions(parseCsv(csv)).ok);
t('BOM at start is handled', validateTransactions(parseCsv('\uFEFF' + csv)).ok);
t('uppercase TRUE normalised', scoreTransactions(parseCsv(csv))[0].cardPresent === 'true');
t('missing column reported', /Missing columns: merchant/.test(validateTransactions(parseCsv(csv.replace(',merchant,', ',shop,'))).error));
t('bad amount reported with row', /Row 3.*amount "abc"/.test(validateTransactions(parseCsv([header, good('T1'), good('T2').replace(',100,', ',abc,')].join('\n'))).error));
t('bad date reported', /timestamp/.test(validateTransactions(parseCsv([header, good('T1').replace('2026-12-01T08:19:00Z', 'yesterday')].join('\n'))).error));
t('duplicate ID reported', /duplicate/.test(validateTransactions(parseCsv([header, good('T1'), good('T1')].join('\n'))).error));
t('empty file reported', !validateTransactions(parseCsv('')).ok);
t('header only reported', !validateTransactions(parseCsv(header)).ok);
const b64 = Buffer.from(csv).toString('base64');
t('decode base64', decodeFileData(b64) === csv);
t('decode data URL', decodeFileData('data:text/csv;base64,' + b64) === csv);
t('decode plain text', decodeFileData(csv) === csv);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
