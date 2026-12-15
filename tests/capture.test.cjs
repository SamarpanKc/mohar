const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const ts = require('typescript');
function load(file, imports = {}) {
  const exports = {};
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(js, { exports, require: name => { if (name in imports) return imports[name]; throw Error(name); }, Date, Set, Promise });
  return exports;
}
const { parseSms, classifySms } = load('src/features/onboarding/parseSms.ts');
const base = 'Dear Customer, A/C ##4821 debited by NPR 450.00 on 23-10-2026 at HIMALAYAN JAVA. Avl Bal NPR 1,24,560.00';
test('payment amount is distinct from account balance, with category and account suffix', () => {
  const result = parseSms('NABIL', base);
  assert.equal(result.amount, 45000);
  assert.equal(result.last4, '4821');
  assert.equal(result.party, 'Himalayan Java');
  assert.equal(result.category, 'Food & drinks');
  assert.equal(result.direction, 'out');
  assert.equal(JSON.stringify(result).includes('Dear Customer'), false);
});
test('income and decimal precision', () => {
  const result = parseSms('NICASIA', 'A/C xxxx0193 credited by NPR 85,000.05 salary');
  assert.equal(result.amount, 8500005);
  assert.equal(result.direction, 'in');
  assert.equal(result.category, 'Salary');
});
test('amount before direction, sender prefix, and lakh grouping', () => {
  assert.equal(parseSms('AD-NABIL', 'NPR 1,24,560.5 has been debited from A/C XX4821').amount, 12456050);
});
test('self transfer does not become spending', () => {
  assert.equal(parseSms('NABIL', 'debited NPR 100 for own account transfer').direction, 'transfer');
});
for (const body of [
  'OTP for paid NPR 200 is 123456', 'Paid NPR 10 failed', 'Paid NPR 20 pending',
  'Paid NPR 20 reversed', 'NPR 200 due', 'Available balance NPR 500',
  'Paid NPR 0', 'Paid NPR 1.234', 'Paid NPR 12,34.00',
  'Paid NPR 9007199254740999', 'Paid INR 250', 'Paid NPR 20; received NPR 30',
  'Your account will be debited NPR 50', 'Please pay NPR 20',
]) test('rejects unsafe or unsupported message: ' + body, () => assert.equal(parseSms('NABIL', body), null));
test('personal numbers are ignored; unknown senders need an account, balance or reference', () => {
  assert.equal(parseSms('+9779800000000', base), null);
  assert.equal(parseSms('9801234567', base), null);
  assert.equal(parseSms('RANDOMCO', 'You paid Rs 450 at Daraz'), null);
  const unknown = parseSms('AD-XYZ_ALERT', base);
  assert.equal(unknown.institution, 'XYZ');
  assert.equal(unknown.amount, 45000);
});

// Real-world shapes from Nepal banks and wallets (names and numbers made up).
for (const [sender, body, expected] of [
  ['NABIL_ALERT', 'Dear Customer, your A/C 0123XXXXXX4821 has been debited by NPR 1,250.00 on 20/10/2026 for QR payment to SHYAM KIRANA PASAL. Bal: NPR 23,400.50. If not done by you, call 01-5970015.',
    { institution: 'Nabil Bank', amount: 125000, direction: 'out', last4: '4821', party: 'Shyam Kirana Pasal', balance: 2340050 }],
  ['NICASIA', 'Your A/C XXXXXX0193 is credited with NPR 85,000.00 on 2026-10-01. Remarks: SALARY OCT. Avl Bal: NPR 95,210.00. Not you? Call 01-5970000',
    { institution: 'NIC Asia', amount: 8500000, direction: 'in', category: 'Salary', balance: 9521000 }],
  ['GIBL', 'NPR 5,000.00 withdrawn from A/C ***7712 at ATM GIBL THAMEL on 21-OCT-26. Avl Bal NPR 12,300.00',
    { institution: 'Global IME', amount: 500000, direction: 'transfer', cash: true, party: null }],
  ['31001', 'Dear Customer, your account 01XXXXXX56 has been credited with NPR. 2,000.00 by RAM BAHADUR THAPA. Siddhartha Bank',
    { institution: 'Siddhartha Bank', amount: 200000, direction: 'in', party: 'Ram Bahadur Thapa' }],
  ['eSewa', 'You have paid Rs. 799.00 to Daraz via eSewa. Ref ID: 0ABC12DEF3. Thank you.',
    { institution: 'eSewa', accountKind: 'wallet', amount: 79900, direction: 'out', party: 'Daraz', category: 'Shopping', reference: '0ABC12DEF3' }],
  ['SBL_ALERT', 'A/C 0012XXXX345 Dr. NPR 300.00 on 22/10/2026 Fonepay QR Payment to Himalayan Java. Ref: 123456789',
    { institution: 'Siddhartha Bank', amount: 30000, direction: 'out', category: 'Food & drinks' }],
  ['KHALTI', 'Rs 1,000 has been loaded to your Khalti wallet from Nabil Bank. Txn ID: KH12345678',
    { institution: 'Khalti', amount: 100000, direction: 'transfer' }],
  ['NMB', 'Your A/C XX5544 has been debited by NPR 2,500.00 and credited to A/C of SITA GURUNG. Ref: FT2610220001',
    { institution: 'NMB Bank', amount: 250000, direction: 'out', party: 'Sita Gurung' }],
  ['NABIL', 'Your debit card XX1234 was used for NPR 2,340.00 at BHAT-BHATENI SUPERMARKET on 19/10. Avl bal NPR 9,000',
    { amount: 234000, direction: 'out', last4: '1234', party: 'Bhatbhateni', category: 'Groceries' }],
  ['NIMB', 'Dear Customer, NPR 15,000.00 has been deposited to your A/C XXX4410 on 18-10-2026. Avail Bal NPR 40,000.00',
    { institution: 'NIMB', amount: 1500000, direction: 'in', last4: '4410' }],
  ['PRABHU', 'प्रिय ग्राहक, तपाईंको खाता XX12 बाट रु ५००.०० डेबिट भएको छ।', { institution: 'Prabhu Bank', amount: 50000, direction: 'out' }],
]) test('reads ' + sender + ' format', () => {
  const result = parseSms(sender, body);
  assert.notEqual(result, null);
  for (const [key, value] of Object.entries(expected)) assert.equal(result[key], value, key);
});
for (const [sender, body, reason] of [
  ['NABIL', '123456 is your OTP for payment of NPR 500 at Daraz. Never share it.', 'otp'],
  ['NABIL', 'Your transaction of NPR 500 failed. Please try again.', 'failed'],
  ['NTC', 'Your account has been recharged with Rs 100. Balance Rs 150', 'notMoney'],
  ['PROMO', 'Get 20% cashback upto Rs 500 on your first payment. Apply now', 'promo'],
  ['LAXMI', 'Your EMI of NPR 12,000 is due on 30-10-2026.', 'notYet'],
  ['+9779812345678', 'I paid Rs 500 to you', 'personal'],
  ['NABIL', 'Card XX1234 used for USD 12.00 at NETFLIX', 'foreign'],
]) test('skips ' + reason + ': ' + body, () => assert.equal(classifySms(sender, body).skip, reason));

function scanner({ denied = false, unavailable = false, fail = false, currency = 'NPR', paymentsExist = false, settings = {} } = {}) {
  const saved = new Set();
  let calls = 0;
  const patches = [];
  const ranges = [];
  const current = { currency, onboarded: true, smsScannedAt: 0, smsImportedAt: '', ...settings };
  const messages = [{ id: '1', sender: 'NABIL', body: base, timestamp: Date.now() }];
  const shared = {
    '@/lib/captureAccess': { checkSms: async () => denied ? 'denied' : 'granted' },
    '@/lib/settings': { getSettings: () => current, updateSettings: async patch => { patches.push(patch); Object.assign(current, patch); } },
    '@/lib/smsReader': { smsReaderAvailable: !unavailable, readSmsPage: async (start, end) => { calls++; ranges.push([start, end]); if (fail) throw Error('provider unavailable'); return calls % 90 === 1 ? messages : []; } },
  };
  const scan = load('src/features/onboarding/scan.ts', {
    ...shared,
    './parseSms': { classifySms },
    './saveSms': { hasPayments: () => paymentsExist, saveSms: async message => { if (saved.has(message.id)) return false; saved.add(message.id); return true; } },
  });
  const api = load('src/features/onboarding/importer.ts', {
    ...shared,
    react: { useSyncExternalStore: () => {} },
    '@/lib/calendar': { addDays: (date, days) => new Date(date.getTime() + days * 86400000), monthRange: () => ({ name: 'October' }) },
    './scan': scan,
  });
  return { ...api, scan, calls: () => calls, patches, ranges, current };
}
const importer = scanner;
async function finish(api) {
  for (let i = 0; i < 2000 && api.getImportState().status === 'running'; i++) await new Promise(resolve => setImmediate(resolve));
}
test('NPR payments switch a new app to NPR instead of being skipped', async () => {
  const api = scanner({ currency: 'USD' }); api.startImport(); await finish(api);
  assert.equal(api.current.currency, 'NPR');
  assert.equal(api.getImportState().sources[0].payments, 1);
  assert.equal(api.getImportState().otherCurrency, 0);
});
test('with payments already in another currency, NPR SMS are counted, not saved', async () => {
  const api = scanner({ currency: 'USD', paymentsExist: true }); api.startImport(); await finish(api);
  assert.equal(api.current.currency, 'USD');
  assert.equal(api.getImportState().sources.length, 0);
  assert.equal(api.getImportState().otherCurrency, 1);
});
test('catch-up reads from a little before the last scan and moves the cursor', async () => {
  const now = 1_800_000_000_000;
  const api = scanner({ settings: { smsScannedAt: now - 3_600_000, smsImportedAt: 'x' } });
  const result = await api.scan.catchUp(now);
  assert.equal(result.added.length, 1);
  assert.equal(api.ranges[0][0], now - 3_600_000 - 6 * 3_600_000);
  assert.equal(api.ranges[0][1] > now, true);
  assert.equal(api.current.smsScannedAt, now);
  // Reopening with no new SMS adds nothing.
  assert.equal((await api.scan.catchUp(now + 1000)).added.length, 0);
});
test('catch-up waits for first run and for SMS access', async () => {
  assert.equal(await scanner({ settings: { onboarded: false } }).scan.catchUp(), null);
  assert.equal(await scanner({ denied: true }).scan.catchUp(), null);
  assert.equal(await scanner({ unavailable: true }).scan.catchUp(), null);
});
test('first catch-up reads all 90 days and marks the import done', async () => {
  const now = 1_800_000_000_000;
  const api = scanner();
  await api.scan.catchUp(now);
  assert.equal(api.ranges[0][0], now - 90 * 86_400_000);
  assert.equal(typeof api.current.smsImportedAt, 'string');
  assert.notEqual(api.current.smsImportedAt, '');
});
test('scans run one at a time', async () => {
  const { exclusive } = scanner().scan;
  const order = [];
  const slow = exclusive(async () => { await new Promise(resolve => setTimeout(resolve, 20)); order.push('first'); });
  const fast = exclusive(async () => { order.push('second'); });
  await Promise.all([slow, fast]);
  assert.deepEqual(order, ['first', 'second']);
});
test('SMS check redacts digits and names', () => {
  const { redact } = load('src/features/capture/check.ts', { '@/features/onboarding/parseSms': {}, '@/lib/smsReader': {} });
  const text = redact('A/C 0123XX4821 debited NPR 1,250.00 to SITA GURUNG. Bal NPR 500');
  assert.equal(/\d/.test(text), false);
  assert.equal(text.includes('SITA'), false);
  assert.equal(text.includes('[name]'), true);
});
test('imports real counts and retries without counting duplicates as new payments', async () => {
  const api = importer(); api.startImport(); api.startImport(); await finish(api);
  assert.equal(api.getImportState().status, 'done');
  assert.equal(api.getImportState().sources[0].payments, 1);
  assert.equal(api.calls(), 90);
  // A finished import is remembered, so later sign-ins skip it.
  assert.equal(api.patches.length, 1);
  assert.equal(Number.isNaN(Date.parse(api.patches[0].smsImportedAt)), false);
  api.startImport(); await finish(api);
  assert.equal(api.getImportState().duplicates, 1);
  assert.equal(api.getImportState().sources.length, 0);
});
for (const [options, error] of [[{ denied: true }, 'permission'], [{ unavailable: true }, 'unavailable'], [{ fail: true }, 'failed']]) {
  test('import reports ' + error + ' without fake completion', async () => {
    const api = importer(options); api.startImport(); await finish(api);
    assert.equal(api.getImportState().status, 'error');
    assert.equal(api.getImportState().error, error);
    assert.equal(api.getImportState().daysDone, 0);
    assert.equal(api.patches.length, 0);
  });
}
// auth.ts binds the phone to one account and clears Gmail access on sign-out.
const authStubs = { './local': { bindOwner: () => true } };
test('auth handles confirmation, invalid credentials and offline failures', async () => {
  let reply = { data: { session: null }, error: null };
  const auth = { signUp: async () => reply, signInWithPassword: async () => reply };
  const api = load('src/sync/auth.ts', { '@/sync/client': { supabase: { auth } }, ...authStubs });
  assert.equal(await api.authenticate('signup', 'a@b.com', 'password'), 'confirmEmail');
  reply = { data: { session: { user: { id: 'user-1' } } }, error: null };
  assert.equal(await api.authenticate('signin', 'a@b.com', 'password'), 'signedIn');
  reply = { data: {}, error: { code: 'invalid_credentials' } };
  assert.equal(await api.authenticate('signin', 'a@b.com', 'wrong'), 'invalid');
  auth.signInWithPassword = async () => { throw Error('offline'); };
  assert.equal(await api.authenticate('signin', 'a@b.com', 'password'), 'failed');
});
test('email links come back to the app; reset and resend report rate limits', async () => {
  const calls = [];
  let error = null;
  const auth = {
    signUp: async (args) => { calls.push(args.options.emailRedirectTo); return { data: { session: null }, error: null }; },
    resend: async (args) => { calls.push(args.options.emailRedirectTo); return { error }; },
    resetPasswordForEmail: async (email, options) => { calls.push(email, options.redirectTo); return { error }; },
  };
  const api = load('src/sync/auth.ts', { '@/sync/client': { supabase: { auth } }, ...authStubs });
  assert.equal(await api.authenticate('signup', 'a@b.com', 'password'), 'confirmEmail');
  assert.equal(await api.resendConfirmation(' a@b.com '), 'sent');
  assert.equal(await api.sendPasswordReset(' a@b.com '), 'sent');
  assert.deepEqual(calls, ['mohar://auth/callback', 'mohar://auth/callback', 'a@b.com', 'mohar://auth/callback']);
  error = { code: 'over_email_send_rate_limit' };
  assert.equal(await api.sendPasswordReset('a@b.com'), 'tooSoon');
  error = { code: 'unexpected_failure' };
  assert.equal(await api.resendConfirmation('a@b.com'), 'failed');
});
test('sign-up and sign-in say why they failed', async () => {
  let reply;
  const auth = { signUp: async () => reply, signInWithPassword: async () => reply };
  const api = load('src/sync/auth.ts', { '@/sync/client': { supabase: { auth } }, ...authStubs });
  const fails = (error) => { reply = { data: {}, error }; };
  fails({ code: 'weak_password' }); assert.equal(await api.authenticate('signup', 'a@b.com', 'password'), 'weak');
  fails({ code: 'user_already_exists' }); assert.equal(await api.authenticate('signup', 'a@b.com', 'password'), 'exists');
  fails({ code: 'email_address_invalid' }); assert.equal(await api.authenticate('signup', 'a@b', 'password'), 'badEmail');
  fails({ code: 'signup_disabled' }); assert.equal(await api.authenticate('signup', 'a@b.com', 'password'), 'signupOff');
  fails({ code: 'unexpected_failure', status: 500, message: 'Error sending confirmation email' });
  assert.equal(await api.authenticate('signup', 'a@b.com', 'password'), 'emailFailed');
  fails({ code: 'email_not_confirmed' }); assert.equal(await api.authenticate('signin', 'a@b.com', 'password'), 'notConfirmed');
  fails({ name: 'AuthRetryableFetchError', status: 0, message: 'Network request failed' });
  assert.equal(await api.authenticate('signin', 'a@b.com', 'password'), 'offline');
  // auth-js reports any 5xx as AuthRetryableFetchError too: the SMTP failure is not "no internet".
  fails({ name: 'AuthRetryableFetchError', status: 500, message: 'Error sending confirmation email' });
  assert.equal(await api.authenticate('signup', 'a@b.com', 'password'), 'emailFailed');
  fails({ name: 'AuthRetryableFetchError', status: 504, message: 'Gateway Timeout' });
  assert.equal(await api.authenticate('signup', 'a@b.com', 'password'), 'failed');
  fails({ name: 'AuthRetryableFetchError', status: 0, message: 'Aborted' });
  assert.equal(await api.authenticate('signup', 'a@b.com', 'password'), 'slow');
  // With confirmation on, an email that already has an account comes back as a user without identities.
  reply = { data: { session: null, user: { id: 'x', identities: [] } }, error: null };
  assert.equal(await api.authenticate('signup', 'a@b.com', 'password'), 'exists');
  reply = { data: { session: null, user: { id: 'x', identities: [{ id: 'i' }] } }, error: null };
  assert.equal(await api.authenticate('signup', 'a@b.com', 'password'), 'confirmEmail');
  auth.signUp = async () => { throw new TypeError('Network request failed'); };
  assert.equal(await api.authenticate('signup', 'a@b.com', 'password'), 'offline');
});
test('new password: saved, weak, same, expired', async () => {
  let error = null;
  const api = load('src/sync/auth.ts', { '@/sync/client': { supabase: { auth: { updateUser: async () => ({ error }) } } }, ...authStubs });
  assert.equal(await api.setNewPassword('longenough'), 'saved');
  error = { code: 'weak_password' };
  assert.equal(await api.setNewPassword('12345678'), 'weak');
  error = { code: 'same_password' };
  assert.equal(await api.setNewPassword('longenough'), 'same');
  error = { name: 'AuthSessionMissingError' };
  assert.equal(await api.setNewPassword('longenough'), 'expired');
});
test('missing auth configuration still supports offline use', async () => {
  const api = load('src/sync/auth.ts', { '@/sync/client': { supabase: null }, ...authStubs });
  assert.equal(await api.authenticate('signup', 'a@b.com', 'password'), 'unavailable');
});

test('sentence-ending punctuation remains valid', () => {
  assert.equal(parseSms('NABIL', 'Paid NPR 450.00.').amount, 45000);
});
for (const text of ['unpaid NPR 200', 'not paid NPR 200', 'Paid NPR 200 and paid NPR 300']) {
  test('rejects non-payment or multiple payments: ' + text, () => assert.equal(parseSms('NABIL', text), null));
}

const parties = load('src/lib/parties.ts');
/** An in-memory SQLite with every migration, plus saveSms and mutations bound to it. */
function openDb() {
  const { DatabaseSync } = require('node:sqlite');
  const crypto = require('node:crypto');
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  for (const file of ['0000_init.sql', '0001_settings_and_default_category.sql', '0002_sync.sql', '0003_balance_anchor.sql']) {
    for (const statement of fs.readFileSync('src/db/migrations/' + file, 'utf8').split('--> statement-breakpoint')) sqlite.exec(statement);
  }
  const schema = load('src/db/schema.ts', {
    'drizzle-orm': require('drizzle-orm'),
    'drizzle-orm/sqlite-core': require('drizzle-orm/sqlite-core'),
    './id': { newId: crypto.randomUUID },
  });
  const { drizzle } = require('drizzle-orm/expo-sqlite/driver');
  const queries = [];
  const db = drizzle({ prepareSync(sql) {
    queries.push(sql);
    return {
      executeSync(params) {
        const statement = sqlite.prepare(sql);
        if (statement.columns().length) {
          const rows = statement.all(...params);
          return { getAllSync: () => rows, getFirstSync: () => rows[0] };
        }
        const result = statement.run(...params);
        return { changes: result.changes, lastInsertRowId: result.lastInsertRowid };
      },
      executeForRawResultSync(params) {
        const statement = sqlite.prepare(sql);
        statement.setReturnArrays(true);
        const rows = statement.all(...params);
        return { getAllSync: () => rows };
      },
    };
  } }, { schema });
  const { saveSms, sameDayPayment } = load('src/features/onboarding/saveSms.ts', {
    'drizzle-orm': require('drizzle-orm'),
    'expo-crypto': { CryptoDigestAlgorithm: { SHA256: 'sha256' }, digestStringAsync: async (algorithm, text) => crypto.createHash(algorithm).update(text).digest('hex') },
    '@/db/client': { db }, '@/db/schema': schema, '@/lib/parties': parties, '@/lib/accountNumbers': load('src/lib/accountNumbers.ts', { './parties': parties }),
  });
  const mutations = load('src/db/mutations.ts', { 'drizzle-orm': require('drizzle-orm'), './client': { db }, './schema': schema, '@/lib/parties': parties });
  const rows = (sql) => sqlite.prepare(sql).all();
  return { sqlite, db, saveSms, sameDayPayment, mutations, rows, queries };
}

test('SQLite saves parsed fields atomically, reuses accounts, and deduplicates soft-deleted payments', async () => {
  const { sqlite, saveSms } = openDb();
  const message = { id: '1', timestamp: 1790000000000, body: base, sender: 'NABIL' };
  const parsed = parseSms(message.sender, message.body);
  assert.equal(await saveSms(message, parsed), true);
  assert.equal(await saveSms(message, parsed), false);
  // A later payment of the same amount is a new payment; the same SMS under a new ID is not (see the new-phone test).
  assert.equal(await saveSms({ ...message, id: '2', timestamp: message.timestamp + 3_600_000 }, parsed), true);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM transactions').get().n, 2);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM accounts').get().n, 1);
  const saved = sqlite.prepare('SELECT * FROM transactions LIMIT 1').get();
  assert.equal(saved.amount, 45000);
  assert.equal(saved.needs_review, 1);
  assert.equal(saved.balance_after, 12456000);
  assert.equal(saved.note, null);
  assert.equal(saved.source_key.length, 64);
  sqlite.exec("UPDATE transactions SET deleted_at = '2026-10-23'");
  assert.equal(await saveSms(message, parsed), false);
  // A broken timestamp fails after creating a new account; the transaction must roll it back.
  await assert.rejects(saveSms({ ...message, id: '3', timestamp: NaN }, { ...parsed, last4: '9999' }));
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM accounts').get().n, 1);
  sqlite.close();
});

// One bank account must not split into several (saveSms accountFor).
const sms = (id, sender, body) => ({ message: { id, sender, body, timestamp: 1790000000000 + Number(id) * 60000 }, parsed: parseSms(sender, body) });
test('a debit card SMS joins your only account at that bank and remembers the card', async () => {
  const { saveSms, rows } = openDb();
  for (const { message, parsed } of [
    sms('1', 'NABIL', 'A/C ##4821 debited by NPR 450.00 at HIMALAYAN JAVA. Avl Bal NPR 10,000.00'),
    sms('2', 'NABIL', 'Your debit card XX1234 was used for NPR 200.00 at DARAZ. Avl bal NPR 9,800'),
    sms('3', 'NABIL', 'Your debit card XX1234 was used for NPR 100.00 at DARAZ.'),
  ]) await saveSms(message, parsed);
  const accounts = rows("SELECT * FROM accounts WHERE kind = 'bank'");
  assert.equal(accounts.length, 1);
  assert.equal(accounts[0].last4, '4821');
  assert.deepEqual(JSON.parse(accounts[0].aliases), ['1234']);
});
test('a card seen first keeps the account number free, which fills in later', async () => {
  const { saveSms, rows } = openDb();
  await saveSms(sms('1', 'NABIL', 'Your debit card XX1234 was used for NPR 200.00 at DARAZ.').message, sms('1', 'NABIL', 'Your debit card XX1234 was used for NPR 200.00 at DARAZ.').parsed);
  const later = sms('2', 'NABIL', 'A/C ##4821 credited by NPR 5,000.00. Avl Bal NPR 15,000.00');
  await saveSms(later.message, later.parsed);
  const accounts = rows("SELECT * FROM accounts WHERE kind = 'bank'");
  assert.equal(accounts.length, 1);
  assert.equal(accounts[0].last4, '4821');
});
test('credit cards stay apart from the bank account, and their limit is not a balance', async () => {
  const card = parseSms('NABIL', 'Your credit card XX9876 was used for NPR 3,000.00 at DARAZ. Avl limit NPR 45,000.00');
  assert.equal(card.accountKind, 'card');
  assert.equal(card.balance, null);
  assert.equal(card.amount, 300000);
  const { saveSms, rows } = openDb();
  const bank = sms('1', 'NABIL', 'A/C ##4821 debited by NPR 450.00. Avl Bal NPR 10,000.00');
  await saveSms(bank.message, bank.parsed);
  await saveSms({ id: '2', sender: 'NABIL', body: '', timestamp: 1790000200000 }, card);
  assert.equal(rows("SELECT * FROM accounts WHERE institution = 'Nabil Bank'").length, 2);
});
test('a wallet load received goes into the wallet, not out of it', async () => {
  const { saveSms, rows } = openDb();
  const load = sms('1', 'KHALTI', 'Rs 1,000 has been loaded to your Khalti wallet from Nabil Bank. Txn ID: KH12345678');
  assert.equal(load.parsed.flow, 'in');
  await saveSms(load.message, load.parsed);
  const [txn] = rows('SELECT * FROM transactions');
  const [wallet] = rows("SELECT * FROM accounts WHERE kind = 'wallet'");
  assert.equal(txn.account_id, null);
  assert.equal(txn.to_account_id, wallet.id);
});
test('merge moves payments and numbers, removes the other account, and keeps the newer balance you set', async () => {
  const { saveSms, mutations, rows } = openDb();
  const a = sms('1', 'NABIL', 'A/C ##4821 debited by NPR 450.00.');
  const b = sms('2', 'NABIL', 'A/C ##7777 debited by NPR 100.00.');
  await saveSms(a.message, a.parsed); await saveSms(b.message, b.parsed);
  const [target, source] = rows("SELECT * FROM accounts WHERE kind = 'bank' ORDER BY last4");
  mutations.setAccountBalance(source.id, 5000, '2026-10-24T10:00:00.000Z');
  mutations.mergeAccounts(source.id, target.id);
  const live = rows("SELECT * FROM accounts WHERE kind = 'bank' AND deleted_at IS NULL");
  assert.equal(live.length, 1);
  assert.deepEqual(JSON.parse(live[0].aliases), ['7777']);
  assert.equal(live[0].opening_balance, 5000);
  assert.equal(live[0].balance_as_of, '2026-10-24T10:00:00.000Z');
  assert.equal(rows(`SELECT * FROM transactions WHERE account_id = '${target.id}'`).length, 2);
});

// Balance anchors (src/features/accounts/balance.ts).
const { accountBalance } = load('src/features/accounts/balance.ts');
const move = (id, at, direction, amount, balanceAfter = null, extra = {}) =>
  ({ id, accountId: 'acc', toAccountId: null, direction, amount, occurredAt: new Date(Date.UTC(2026, 9, at)).toISOString(), balanceAfter, ...extra });
const acc = (opening_balance = 0, balance_as_of = null) => ({ id: 'acc', opening_balance, balance_as_of });
test('with no known balance it adds up payments and says so', () => {
  const result = accountBalance(acc(), [move('1', 1, 'in', 1000), move('2', 2, 'out', 300)]);
  assert.equal(result.balance, 700);
  assert.equal(result.source.kind, 'sum');
});
test('the bank balance in the latest SMS wins, plus payments after it', () => {
  const result = accountBalance(acc(), [move('1', 1, 'out', 300), move('2', 2, 'out', 500, 100000), move('3', 3, 'out', 200)]);
  assert.equal(result.balance, 99800);
  assert.equal(result.source.kind, 'sms');
});
test('a balance you set beats older SMS; a newer SMS beats it', () => {
  const moves = [move('1', 1, 'out', 500, 100000), move('2', 5, 'out', 200)];
  const yours = accountBalance(acc(50000, new Date(Date.UTC(2026, 9, 3)).toISOString()), moves);
  assert.equal(yours.balance, 49800);
  assert.equal(yours.source.kind, 'you');
  const newer = accountBalance(acc(50000, new Date(Date.UTC(2026, 9, 3)).toISOString()), [...moves, move('3', 6, 'out', 100, 70000)]);
  assert.equal(newer.balance, 70000);
  assert.equal(newer.source.kind, 'sms');
});
test('a missing payment between two bank balances shows as a gap', () => {
  // 100000 − 500 should be 99500, but the bank says 98500: Rs 10 went unseen.
  const result = accountBalance(acc(), [move('1', 1, 'out', 300, 100000), move('2', 2, 'out', 500, 98500)]);
  assert.equal(result.balance, 98500);
  assert.equal(result.gap, -1000);
  assert.equal(accountBalance(acc(), [move('1', 1, 'out', 300, 100000), move('2', 2, 'out', 500, 99500)]).gap, null);
});
test('transfers: an ATM withdrawal leaves the bank and fills Cash; a wallet load fills the wallet', () => {
  const atm = move('1', 1, 'transfer', 5000, null, { toAccountId: 'cash' });
  assert.equal(accountBalance(acc(10000), [atm]).balance, 5000);
  assert.equal(accountBalance({ id: 'cash', opening_balance: 0, balance_as_of: null }, [atm]).balance, 5000);
  const loaded = move('2', 2, 'transfer', 1000, 4000, { accountId: null, toAccountId: 'acc' });
  const wallet = accountBalance(acc(), [loaded]);
  assert.equal(wallet.balance, 4000);
  assert.equal(wallet.source.kind, 'sms');
});

// Profile from the signed-in account (src/sync/identity.ts).
const { identityOf, profilePatch } = load('src/sync/identity.ts');
const googleUser = {
  email: 'samarpan@example.com',
  app_metadata: { provider: 'google' },
  user_metadata: { full_name: ' Samarpan KC ', avatar_url: 'https://lh3.googleusercontent.com/a/abc=s96-c' },
};
test('Google identity gives name, email, provider and a sharp https photo', () => {
  const id = identityOf(googleUser);
  assert.equal(id.name, 'Samarpan KC');
  assert.equal(id.email, 'samarpan@example.com');
  assert.equal(id.provider, 'google');
  assert.equal(id.photo, 'https://lh3.googleusercontent.com/a/abc=s256-c');
});
test('no identity for anonymous or missing users; non-https photos are dropped', () => {
  assert.equal(identityOf(null), null);
  assert.equal(identityOf({ is_anonymous: true, user_metadata: { full_name: 'X' } }), null);
  const id = identityOf({ email: 'a@b.com', user_metadata: { name: 'Ram', picture: 'file:///etc/x.png' } });
  assert.equal(id.name, 'Ram');
  assert.equal(id.photo, '');
  assert.equal(identityOf({ user_metadata: { given_name: 'Sita', family_name: 'Gurung' } }).name, 'Sita Gurung');
});
test('sign-in fills the name from Google but never replaces a name you typed', () => {
  const id = identityOf(googleUser);
  const fresh = profilePatch({ name: '', nameSource: 'account' }, id);
  assert.equal(fresh.name, 'Samarpan KC');
  assert.equal(fresh.nameSource, 'account');
  assert.equal(fresh.email, 'samarpan@example.com');
  assert.equal(fresh.accountProvider, 'google');
  const yours = profilePatch({ name: 'Sam', nameSource: 'you' }, id);
  assert.equal('name' in yours, false);
  assert.equal(yours.accountPhoto, 'https://lh3.googleusercontent.com/a/abc=s256-c');
  // An earlier Google name is refreshed if the account name changes.
  assert.equal(profilePatch({ name: 'Old Name', nameSource: 'account' }, id).name, 'Samarpan KC');
});

// Where a sign-in lands (src/features/onboarding/nextStep.ts).
const { nextAfterSignIn } = load('src/features/onboarding/nextStep.ts');
test('every sign-in asks for capture only when neither payment alerts nor SMS are on', () => {
  assert.equal(nextAfterSignIn('denied', 'denied', true, ''), 'smsSetup');
  assert.equal(nextAfterSignIn('blocked', 'denied', true, '2026-10-24T00:00:00Z'), 'smsSetup');
  assert.equal(nextAfterSignIn('granted', 'denied', true, ''), 'import');
  assert.equal(nextAfterSignIn('granted', 'granted', true, '2026-10-24T00:00:00Z'), 'timeline');
  // Alerts alone are enough; the 90-day import is offered later, from the timeline.
  assert.equal(nextAfterSignIn('denied', 'granted', true, ''), 'timeline');
});
test('no capture prompt or import where SMS cannot be read', () => {
  assert.equal(nextAfterSignIn('unsupported', 'unsupported', false, ''), 'timeline');
  assert.equal(nextAfterSignIn('granted', 'unsupported', false, ''), 'timeline');
});
// The 90-day import offer on the timeline (src/features/capture/importNudge.ts).
const { offerHistoryImport } = load('src/features/capture/importNudge.ts');
test('the 90-day import is offered after 10 payments and 12 hours, until SMS is allowed or it ran', () => {
  const now = Date.parse('2026-10-30T12:00:00Z');
  const hour = 3_600_000;
  const base = { sms: 'denied', smsImportedAt: '', payments: 10, startedAt: now - 12 * hour, dismissedAt: 0, now };
  assert.equal(offerHistoryImport(base), true);
  assert.equal(offerHistoryImport({ ...base, payments: 9 }), false);
  // Not in the first 12 hours after signing in or setup, and not before that time is known.
  assert.equal(offerHistoryImport({ ...base, startedAt: now - 11 * hour }), false);
  assert.equal(offerHistoryImport({ ...base, startedAt: 0 }), false);
  assert.equal(offerHistoryImport({ ...base, sms: 'granted' }), false);
  assert.equal(offerHistoryImport({ ...base, sms: 'unsupported' }), false);
  assert.equal(offerHistoryImport({ ...base, smsImportedAt: '2026-10-01T00:00:00Z' }), false);
  // "Not now" keeps it away for 30 days.
  assert.equal(offerHistoryImport({ ...base, dismissedAt: now - 29 * 86_400_000 }), false);
  assert.equal(offerHistoryImport({ ...base, dismissedAt: now - 30 * 86_400_000 }), true);
});
// eSewa and Khalti alert templates (from their support pages; real alerts may word it differently).
test('eSewa and Khalti alerts: received, paid, sent to a bank', () => {
  const read = (sender, body) => { const r = classifySms(sender, body); return 'skip' in r ? r.skip : r.parsed; };
  let p = read('ESEWA', 'eSewa Alert: You have received Rs. 1,500.00 from Ram Thapa (98XXXXXX12). Txn ID: 0AB12CD. Date: 2026-10-30. Available Bal: Rs. 4,250.50');
  assert.equal(p.institution, 'eSewa'); assert.equal(p.direction, 'in'); assert.equal(p.amount, 150000); assert.equal(p.balance, 425050);
  p = read('ESEWA', 'eSewa Alert: Your account has been debited by Rs. 799.00 for Daraz. Txn ID: 0AB12CE. Available Bal: Rs. 3,451.50. Thank you.');
  assert.equal(p.direction, 'out'); assert.equal(p.amount, 79900); assert.equal(p.balance, 345150);
  p = read('ESEWA', 'eSewa Transfer: Rs. 2,000.00 has been successfully transferred to Nabil Bank, A/C XXXX1234. Service Charge: Rs. 10.00. Txn ID: 0AB12CF');
  assert.notEqual(typeof p, 'string', 'wallet to bank transfer is read'); assert.equal(p.amount, 200000);
  p = read('KHALTI', 'Funds Received!. You have received Rs. 500 from 98XXXXXX34. Transaction ID: 7788. Date/Time: 30-10-2026 10:15. Your updated Khalti balance is Rs. 1,200.');
  assert.equal(p.institution, 'Khalti'); assert.equal(p.direction, 'in'); assert.equal(p.amount, 50000); assert.equal(p.balance, 120000);
  p = read('KHALTI', 'Khalti Alert: Rs. 350 has been successfully debited from your wallet for Bhatbhateni. Txn ID: 7789. New Bal: Rs. 850. Thank you for using Khalti.');
  assert.equal(p.direction, 'out'); assert.equal(p.amount, 35000); assert.equal(p.balance, 85000);
  p = read('KHALTI', 'Khalti Transfer: Your request to transfer Rs. 600 to Global IME Bank, A/C XXXX9876 has been processed. Fee: Rs. 5. Txn ID: 7790');
  assert.notEqual(typeof p, 'string', 'wallet to bank transfer is read'); assert.equal(p.amount, 60000);
  assert.equal(p.party, 'Global IME Bank');
  // A request someone sent you is still not a payment.
  assert.equal(read('KHALTI', 'Ram has requested Rs. 500 from you. Pay now in Khalti.'), 'notYet');
});

// Month math (src/features/timeline/selectors.ts).
const selectors = load('src/features/timeline/selectors.ts', { '@/lib/calendar': { dayKey: () => '', formatDayHeader: () => '' } });
const october = { start: new Date(Date.UTC(2026, 9, 1)), end: new Date(Date.UTC(2026, 10, 1)) };
const row = (id, occurredAt, direction, amount, extra = {}) => ({ id, occurredAt, direction, amount, excluded: null, accountId: 'a', toAccountId: null, ...extra });
test('month totals: spending, income and everything debited are three numbers', () => {
  const summary = selectors.monthSummary([
    row('1', '2026-10-05T10:00:00.000Z', 'out', 500),
    row('2', '2026-10-06T10:00:00.000Z', 'in', 2000),
    row('3', '2026-10-07T10:00:00.000Z', 'transfer', 1000),
    row('4', '2026-10-07T11:00:00.000Z', 'transfer', 700, { accountId: null, toAccountId: 'w' }),
    row('5', '2026-10-08T10:00:00.000Z', 'out', 300, { excluded: true }),
  ], october);
  assert.equal(summary.spent, 500);
  assert.equal(summary.received, 2000);
  // Spend, the transfer out and lending left your accounts; a wallet load received did not.
  assert.equal(summary.moneyOut, 1800);
});
test('month edges compare instants, not text', () => {
  // 30 Sep 23:30 in Nepal time is still September even written as +05:45.
  const summary = selectors.monthSummary([
    row('1', '2026-10-01T05:30:00+05:45', 'out', 100),
    row('2', '2026-09-30T23:59:59+00:00', 'out', 200),
    row('3', '2026-10-31T23:59:59+00:00', 'out', 400),
  ], october);
  assert.equal(summary.spent, 400);
});
test('a likely duplicate is same account, way and amount minutes apart; a later repeat is not', () => {
  const result = selectors.possibleDuplicates([
    row('1', '2026-10-05T10:00:00.000Z', 'out', 500),
    row('2', '2026-10-05T10:02:00.000Z', 'out', 500),
    row('3', '2026-10-05T11:00:00.000Z', 'out', 500),
    row('4', '2026-10-05T10:01:00.000Z', 'out', 500, { accountId: 'b' }),
  ]);
  assert.deepEqual([...result.ids].sort(), ['1', '2']);
  assert.equal(result.extra, 500);
  assert.equal(result.count, 1);
});

// Transfer detector (src/features/capture/findTransfers.ts).
const { findTransfers, isYourName } = load('src/features/capture/findTransfers.ts');
const txn = (id, minute, direction, amount, extra = {}) => ({ id, accountId: 'nabil', toAccountId: null, direction, amount,
  at: Date.UTC(2026, 9, 5, 10, minute), partyName: null, source: 'sms', needsReview: true, ...extra });
const plain = (value) => JSON.parse(JSON.stringify(value));
const wallets = [{ id: 'esewa', kind: 'wallet', name: 'eSewa', institution: 'eSewa' }];
test('your own name, in any case or with a middle name, is you; one word is not enough', () => {
  assert.equal(isYourName('SAMARPAN KC', 'Samarpan KC'), true);
  assert.equal(isYourName('Samarpan Kumar KC', 'Samarpan KC'), true);
  assert.equal(isYourName('Ram KC', 'Samarpan KC'), false);
  assert.equal(isYourName('Samarpan', 'Samarpan'), false);
});
test('money to or from your own name is a transfer, in the right direction', () => {
  const fixes = findTransfers([
    txn('1', 0, 'out', 5000, { partyName: 'SAMARPAN KC' }),
    txn('2', 90, 'in', 3000, { accountId: 'nic', partyName: 'Samarpan KC' }),
  ], [], 'Samarpan KC', { all: false });
  assert.deepEqual(plain(fixes.find((f) => f.id === '1')), { id: '1', accountId: 'nabil', toAccountId: null, reason: 'ownName' });
  assert.deepEqual(plain(fixes.find((f) => f.id === '2')), { id: '2', accountId: null, toAccountId: 'nic', reason: 'ownName' });
});
test('same amount out of one account and into another minutes apart is one move', () => {
  const fixes = findTransfers([txn('1', 0, 'out', 2000), txn('2', 5, 'in', 2000, { accountId: 'nic' })], [], '', { all: false });
  assert.equal(fixes.length, 2);
  assert.equal(fixes.every((f) => f.reason === 'pair'), true);
  // Different people, or too far apart, are real payments.
  assert.equal(findTransfers([txn('1', 0, 'out', 2000, { partyName: 'Ram' }), txn('2', 5, 'in', 2000, { accountId: 'nic', partyName: 'Sita' })], [], '', { all: false }).length, 0);
  assert.equal(findTransfers([txn('1', 0, 'out', 2000), txn('2', 45, 'in', 2000, { accountId: 'nic' })], [], '', { all: false }).length, 0);
  // Same account is not a move.
  assert.equal(findTransfers([txn('1', 0, 'out', 2000), txn('2', 5, 'in', 2000)], [], '', { all: false }).length, 0);
});
test('a bank debit to eSewa fills the wallet unless the wallet already said it was loaded', () => {
  const alone = findTransfers([txn('1', 0, 'out', 1000, { partyName: 'Esewa' })], wallets, '', { all: false });
  assert.deepEqual(plain(alone), [{ id: '1', accountId: 'nabil', toAccountId: 'esewa', reason: 'walletLoad' }]);
  const loaded = txn('2', 1, 'transfer', 1000, { accountId: null, toAccountId: 'esewa' });
  const both = findTransfers([txn('1', 0, 'out', 1000, { partyName: 'Esewa' }), loaded], wallets, '', { all: false });
  assert.deepEqual(plain(both), [{ id: '1', accountId: 'nabil', toAccountId: null, reason: 'walletLoad' }]);
});
test('a payment you already reviewed is left alone, except in the one-time re-check', () => {
  const reviewed = [txn('1', 0, 'out', 5000, { partyName: 'SAMARPAN KC', needsReview: false })];
  assert.equal(findTransfers(reviewed, [], 'Samarpan KC', { all: false }).length, 0);
  assert.equal(findTransfers(reviewed, [], 'Samarpan KC', { all: true }).length, 1);
  // Manual entries are never touched.
  assert.equal(findTransfers([txn('1', 0, 'out', 5000, { partyName: 'SAMARPAN KC', source: 'manual' })], [], 'Samarpan KC', { all: true }).length, 0);
});
test('paying the credit card bill from the bank is a transfer on the bank account', () => {
  const bill = parseSms('NABIL', 'Your A/C XX4821 has been debited by NPR 12,000.00 for Credit Card payment. Avl Bal NPR 30,000.00');
  assert.equal(bill.direction, 'transfer');
  assert.equal(bill.accountKind, 'bank');
});

// Week chart day list (src/features/month/selectors.ts).
test('tapping a day lists that day only, with its spending', () => {
  const pad = (n) => String(n).padStart(2, '0');
  const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const month = load('src/features/month/selectors.ts', {
    '@/lib/calendar': { dayKey, addDays: (d, n) => new Date(d.getTime() + n * 86400000), startOfWeek: (d) => d },
    '@/features/timeline/selectors': { isSpending: (r) => r.direction === 'out' && r.excluded !== true },
  });
  const at = (h) => new Date(2026, 9, 22, h).toISOString();
  const rows = [
    row('1', at(9), 'out', 500), row('2', at(12), 'in', 2000), row('3', at(15), 'transfer', 700),
    row('4', new Date(2026, 9, 23, 1).toISOString(), 'out', 900),
  ];
  const day = month.dayPayments(rows, new Date(2026, 9, 22, 18));
  assert.deepEqual(day.rows.map((r) => r.id), ['1', '2', '3']);
  assert.equal(day.spent, 500);
});

// Names: shop or person, spellings, learning (parseSms partyKindOf, lib/parties, saveSms partyFor, mutations).
test('shop or person from the name and how it was paid', () => {
  assert.equal(parseSms('NABIL_ALERT', 'Your A/C 0123XXXX4821 has been debited by NPR 1,250.00 for QR payment to SHYAM KIRANA PASAL.').partyKind, 'merchant');
  assert.equal(parseSms('31001', 'Dear Customer, your account 01XXXXXX56 has been credited with NPR. 2,000.00 by RAM BAHADUR THAPA. Siddhartha Bank').partyKind, 'person');
  assert.equal(parseSms('NMB', 'Your A/C XX5544 has been debited by NPR 2,500.00 and credited to A/C of SITA GURUNG. Ref: FT2610220001').partyKind, 'person');
  assert.equal(parseSms('NABIL', 'A/C ##4821 debited by NPR 450.00 at MOUNTAIN VIEW. Avl Bal NPR 1,000.00').partyKind, 'merchant');
  // A plain name with no channel clue stays for you to decide.
  assert.equal(parseSms('NABIL', 'A/C ##4821 debited by NPR 450.00 to HARI PRASAD.').partyKind, 'other');
});
test('one payee across spellings; shops match a longer form, people do not', () => {
  const list = [
    { name: 'Bhat Bhateni Supermarket', aliases: [], kind: 'merchant' },
    { name: 'Shyam Kirana', aliases: [], kind: 'merchant' },
    { name: 'Ram Thapa', aliases: ['RAM THAPA KC'], kind: 'person' },
  ];
  assert.equal(parties.findParty(list, 'BHAT-BHATENI SUPERMARKET', 'merchant').name, 'Bhat Bhateni Supermarket');
  assert.equal(parties.findParty(list, 'Shyam Kirana Pasal', 'merchant').name, 'Shyam Kirana');
  assert.equal(parties.findParty(list, 'Ram Thapa KC', 'person').name, 'Ram Thapa');
  assert.equal(parties.findParty(list, 'Ram Thapa Magar', 'person'), undefined);
});
test('saving finds the same payee across punctuation and fills in a kind it was unsure of', async () => {
  const { saveSms, rows } = openDb();
  const first = sms('1', 'NABIL', 'A/C ##4821 debited by NPR 450.00 to HARI PRASAD.');
  await saveSms(first.message, first.parsed);
  const second = sms('2', 'NABIL', 'A/C ##4821 debited by NPR 300.00 for fund transfer to HARI-PRASAD.');
  await saveSms(second.message, second.parsed);
  const people = rows('SELECT * FROM counterparties');
  assert.equal(people.length, 1);
  assert.equal(people[0].kind, 'person');
  // Only dash and case differ, so the key already matches; nothing extra to remember.
  assert.deepEqual(JSON.parse(people[0].aliases), []);
});
test('picking a category teaches the payee; renaming keeps the old spelling; same name joins payees', async () => {
  const { saveSms, mutations, rows } = openDb();
  for (const [id, body] of [['1', 'A/C ##4821 debited by NPR 450.00 at MOUNTAIN VIEW.'], ['2', 'A/C ##4821 debited by NPR 200.00 at MOUNTAIN VIEW.'], ['3', 'A/C ##4821 debited by NPR 90.00 at MTN VIEW CAFE.']]) {
    const s = sms(id, 'NABIL', body); await saveSms(s.message, s.parsed);
  }
  const [food] = rows("SELECT id FROM categories WHERE name = 'Food & drinks'").length ? rows("SELECT id FROM categories WHERE name = 'Food & drinks'") : [null];
  const category = food?.id ?? rows("INSERT INTO categories (id, name, updated_at) VALUES ('food', 'Food & drinks', 'x') RETURNING id")[0].id;
  const [txn] = rows("SELECT t.id, t.counterparty_id FROM transactions t JOIN counterparties c ON c.id = t.counterparty_id WHERE c.name = 'Mountain View' ORDER BY t.amount DESC");
  mutations.pickCategory(txn.id, txn.counterparty_id, category);
  assert.equal(rows(`SELECT COUNT(*) AS n FROM transactions WHERE counterparty_id = '${txn.counterparty_id}' AND category_id = '${category}'`)[0].n, 2);
  assert.equal(rows(`SELECT default_category_id FROM counterparties WHERE id = '${txn.counterparty_id}'`)[0].default_category_id, category);
  // "Mtn View Cafe" is the same shop: naming it so joins the two and keeps both spellings.
  const [cafe] = rows("SELECT t.id, t.counterparty_id FROM transactions t JOIN counterparties c ON c.id = t.counterparty_id WHERE c.name = 'MTN View Cafe'");
  mutations.nameParty(cafe.id, cafe.counterparty_id, 'Mountain View');
  const live = rows('SELECT * FROM counterparties WHERE deleted_at IS NULL');
  assert.equal(live.length, 1);
  assert.deepEqual(JSON.parse(live[0].aliases), ['MTN View Cafe']);
  mutations.nameParty(cafe.id, live[0].id, 'Mountain View Coffee');
  const renamed = rows('SELECT * FROM counterparties WHERE deleted_at IS NULL')[0];
  assert.equal(renamed.name, 'Mountain View Coffee');
  assert.deepEqual(JSON.parse(renamed.aliases).sort(), ['MTN View Cafe', 'Mountain View']);
  mutations.setPartyKind(renamed.id, 'person');
  const person = rows(`SELECT kind, hue FROM counterparties WHERE id = '${renamed.id}'`)[0];
  assert.equal(person.kind, 'person');
  assert.notEqual(person.hue, null);
});

// Week chart label stays inside the chart (src/features/month/selectors.ts labelLeft).
test('the day label centres on its bar but never leaves the chart', () => {
  const { labelLeft } = load('src/features/month/selectors.ts', { '@/lib/calendar': {}, '@/features/timeline/selectors': {} });
  // 7 columns of 40 with 8 between: 328 wide. Wednesday's centre is 3 × 48 + 20 = 164.
  assert.equal(labelLeft(3, 328, 8, 80), 124);
  assert.equal(labelLeft(0, 328, 8, 80), 0);
  assert.equal(labelLeft(6, 328, 8, 80), 248);
});

// Part A: currency by location (src/lib/locale.ts, src/lib/settings.ts).
test('region currency: Kathmandu time zone or NP region is NPR, else the locale', () => {
  const { regionCurrency } = load('src/lib/locale.ts', { 'expo-localization': { getLocales: () => [], getCalendars: () => [] } });
  assert.equal(regionCurrency({ timeZone: 'Asia/Kathmandu', regionCode: 'US', currencyCode: 'USD' }), 'NPR');
  assert.equal(regionCurrency({ timeZone: null, regionCode: 'NP', currencyCode: 'USD' }), 'NPR');
  assert.equal(regionCurrency({ timeZone: 'Asia/Kolkata', regionCode: 'IN', currencyCode: 'INR' }), 'INR');
});
test('auto currency changes only while automatic and empty', () => {
  const { autoCurrency } = load('src/lib/settings.ts', { react: {}, './locale': { deviceLocale: () => ({}), regionCurrency: () => 'NPR', inNepal: () => false } });
  assert.equal(autoCurrency({ currency: 'USD', currencySource: 'auto' }, false, 'NPR'), 'NPR');
  assert.equal(autoCurrency({ currency: 'USD', currencySource: 'you' }, false, 'NPR'), null);
  assert.equal(autoCurrency({ currency: 'USD', currencySource: 'auto' }, true, 'NPR'), null);
  assert.equal(autoCurrency({ currency: 'NPR', currencySource: 'auto' }, false, 'NPR'), null);
});
test('a currency saved before this update counts as yours', () => {
  const s = load('src/lib/settings.ts', { react: {}, './locale': { deviceLocale: () => ({ regionCode: null }), regionCurrency: () => 'NPR', inNepal: () => false } });
  s.hydrateSettings({ currency: 'USD' }, async () => {});
  assert.equal(s.getSettings().currencySource, 'you');
  s.hydrateSettings({}, async () => {});
  assert.equal(s.getSettings().currencySource, 'auto');
});

// Part A: About you answer rules (src/features/about/answers.ts).
const converter = require('@remotemerge/nepali-date-converter');
const about = load('src/features/about/answers.ts', {
  '@/lib/bs': load('src/lib/bs.ts', { '@remotemerge/nepali-date-converter': converter }),
  '@/lib/currencies': { currencyInfo: (c) => ({ symbol: c === 'NPR' ? 'Rs' : c === 'USD' ? '$' : c }) },
});
const today = new Date(2026, 9, 24);
test('date of birth: real date, not future, 13 to 119', () => {
  assert.deepEqual(plain(about.birthDateFrom({ calendar: 'ad', year: 2000, month: 5, day: 14 }, today)), { ok: true, iso: '2000-05-14' });
  assert.equal(about.birthDateFrom({ calendar: 'ad', year: 2026, month: 2, day: 30 }, today).reason, 'invalid');
  assert.equal(about.birthDateFrom({ calendar: 'ad', year: 2027, month: 1, day: 1 }, today).reason, 'future');
  assert.equal(about.birthDateFrom({ calendar: 'ad', year: 2013, month: 10, day: 25 }, today).reason, 'tooYoung');
  assert.equal(about.birthDateFrom({ calendar: 'ad', year: 2013, month: 10, day: 24 }, today).ok, true);
  assert.equal(about.birthDateFrom({ calendar: 'ad', year: 1906, month: 1, day: 1 }, today).reason, 'tooOld');
});
test('date of birth in BS is stored in AD; impossible BS days are rejected', () => {
  const r = about.birthDateFrom({ calendar: 'bs', year: 2057, month: 1, day: 1 }, today);
  assert.equal(r.ok, true);
  assert.equal(r.iso, '2000-04-13');
  assert.equal(about.birthDateFrom({ calendar: 'bs', year: 2081, month: 2, day: 33 }, today).reason, 'invalid');
});
test('income bands by currency', () => {
  assert.deepEqual(plain(about.incomeBands('NPR').map((b) => b.label)), ['Under Rs 25K', 'Rs 25K–75K', 'Rs 75K–2L', 'Rs 2L+']);
  assert.deepEqual(plain(about.incomeBands('USD').map((b) => b.label)), ['Under $1K', '$1K–3K', '$3K–6K', '$6K+']);
  assert.equal(about.incomeBands('JPY'), null);
});
test('no bank or wallet skips the SMS step', () => {
  assert.equal(about.skipsSms(['cash', 'card']), true);
  assert.equal(about.skipsSms(['cash', 'wallet']), false);
});

// Part A: About you reaches the account (src/sync/profile.ts pushAboutYou).
test('about you pushes once per change and only when signed in', async () => {
  const updates = []; let session = { user: { id: 'u1', is_anonymous: false } };
  const current = { aboutAnsweredAt: '2026-10-24T10:00:00Z', aboutSyncedAt: '', birthDate: '2000-05-14', lifeStage: 'student', goal: 'save', moneyKinds: ['bank'], incomeBand: 'none' };
  const api = load('src/sync/profile.ts', {
    '@/lib/settings': { getSettings: () => current, updateSettings: async (p) => Object.assign(current, p) },
    './auth': { signOut: async () => {} }, './identity': { identityOf: () => null, profilePatch: () => ({}) },
    './client': { supabase: { auth: { getSession: async () => ({ data: { session } }) },
      from: () => ({ update: (row) => ({ eq: () => ({ select: async () => { updates.push(row); return { data: [{ id: 'u1' }], error: null }; } }) }) }) } },
  });
  assert.equal(await api.pushAboutYou(), true);
  assert.equal(updates[0].birth_date, '2000-05-14');
  assert.equal(await api.pushAboutYou(), false);
  session = null; current.aboutAnsweredAt = '2026-10-25T10:00:00Z';
  assert.equal(await api.pushAboutYou(), false);
  // Offline or a failed write leaves it pending for the next signed-in launch.
  assert.ok(current.aboutSyncedAt < current.aboutAnsweredAt);
});

// Final review fixes.
test('legacy Kathmandu time zone ID is Nepal too', () => {
  const { regionCurrency } = load('src/lib/locale.ts', { 'expo-localization': { getLocales: () => [], getCalendars: () => [] } });
  assert.equal(regionCurrency({ timeZone: 'Asia/Katmandu', regionCode: 'US', currencyCode: 'USD' }), 'NPR');
});
test('a currency never saved is pinned on first launch: what you saw if you have payments, else your country', () => {
  const { pinCurrency } = load('src/lib/settings.ts', { react: {}, './locale': { deviceLocale: () => ({}), regionCurrency: () => 'NPR', inNepal: () => false } });
  assert.equal(pinCurrency(false, true, 'USD', 'NPR'), 'USD');
  assert.equal(pinCurrency(false, false, 'USD', 'NPR'), 'NPR');
  assert.equal(pinCurrency(true, false, 'USD', 'NPR'), null);
});
test('a bank SMS never replaces a currency you picked, and an automatic switch stays automatic', async () => {
  const picked = scanner({ currency: 'USD', settings: { currencySource: 'you' } }); picked.startImport(); await finish(picked);
  assert.equal(picked.current.currency, 'USD');
  assert.equal(picked.getImportState().otherCurrency, 1);
  const auto = scanner({ currency: 'USD', settings: { currencySource: 'auto' } }); auto.startImport(); await finish(auto);
  assert.equal(auto.current.currency, 'NPR');
  assert.equal(auto.current.currencySource, 'auto');
  assert.ok(auto.patches.some((p) => p.currency === 'NPR' && p.currencySource === 'auto'));
});

// Duplicate bank cards: masks, merges, old demo data (src/lib/accountNumbers.ts, src/db/cleanup.ts).
const numbers = load('src/lib/accountNumbers.ts', { './parties': parties });
test('account numbers match across bank masks, never across real accounts', () => {
  assert.equal(numbers.numbersMatch('2345', '345'), true);
  assert.equal(numbers.numbersMatch('4821', '4821'), true);
  assert.equal(numbers.numbersMatch('4821', '5678'), false);
  assert.equal(numbers.numbersMatch('21', '4821'), false);
  // The last digits shown after the mask are the account's tail.
  assert.equal(parseSms('SBL', 'A/C 0012XXXX345 Dr. NPR 300.00 on 22/10/2026').last4, '345');
  assert.equal(parseSms('NABIL_ALERT', 'Your A/C 0123XXXXXX4821 has been debited by NPR 1,250.00').last4, '4821');
});
test('same bank, matching numbers merge into the busier account; different numbers stay apart', () => {
  const a = (id, institution, last4, kind = 'bank', aliases = []) => ({ id, institution, name: institution ?? 'Cash', last4, kind, aliases });
  const merges = numbers.accountMerges([
    a('1', 'Siddhartha Bank', '2345'), a('2', 'Siddhartha Bank', '345'),
    a('3', 'Nabil Bank', '4821'), a('4', 'Nabil Bank', '5678'),
    a('5', null, null, 'cash'), a('6', null, null, 'cash'),
    a('7', 'eSewa', null, 'wallet'), a('8', 'eSewa', null, 'wallet'),
  ], { 1: 9, 2: 1, 5: 0, 6: 4, 7: 2, 8: 5 });
  assert.deepEqual(plain(merges), [['2', '1'], ['5', '6'], ['7', '8']]);
});
test('a no-number account joins its bank only when there is one numbered account', () => {
  const a = (id, last4) => ({ id, institution: 'NMB Bank', name: 'NMB Bank', last4, kind: 'bank', aliases: [] });
  assert.deepEqual(plain(numbers.accountMerges([a('1', '5544'), a('2', null)], {})), [['2', '1']]);
  assert.deepEqual(plain(numbers.accountMerges([a('1', '5544'), a('2', '9988'), a('3', null)], {})), []);
});
test('old demo payments are recognised by payee, amount and no SMS key; real ones are not', () => {
  assert.equal(numbers.isDemoPayment({ partyName: 'Himalayan Java', direction: 'out', amount: 45000, sourceKey: null }), true);
  assert.equal(numbers.isDemoPayment({ partyName: 'Himalayan Java', direction: 'out', amount: 45000, sourceKey: 'abc' }), false);
  assert.equal(numbers.isDemoPayment({ partyName: 'Himalayan Java', direction: 'out', amount: 46000, sourceKey: null }), false);
  assert.equal(numbers.isDemoPayment({ partyName: 'Sagarmatha Digital', direction: 'in', amount: 8500000, sourceKey: null }), true);
});
test('cleanup removes seeded demo data, keeps real SMS payments, and merges masked duplicates', async () => {
  const { db, saveSms, mutations, rows, sqlite } = openDb();
  const schema = load('src/db/schema.ts', { 'drizzle-orm': require('drizzle-orm'), 'drizzle-orm/sqlite-core': require('drizzle-orm/sqlite-core'), './id': { newId: require('node:crypto').randomUUID } });
  const settings = { demoCleanedAt: '' };
  const cleanup = load('src/db/cleanup.ts', {
    'drizzle-orm': require('drizzle-orm'), '@/lib/accountNumbers': numbers,
    '@/lib/categoryMerges': load('src/lib/categoryMerges.ts', { './parties': parties }),
    '@/lib/settings': { getSettings: () => settings, updateSettings: async (p) => Object.assign(settings, p) },
    './client': { db }, './mutations': mutations, './schema': schema,
  });
  // Seeded demo: account Nabil ••4821 with Himalayan Java Rs 450, no SMS key.
  sqlite.exec("INSERT INTO accounts (id, name, kind, institution, last4, updated_at) VALUES ('demo', 'Nabil', 'bank', 'Nabil Bank', '4821', 'x')");
  sqlite.exec("INSERT INTO counterparties (id, name, kind, updated_at) VALUES ('java', 'Himalayan Java', 'merchant', 'x')");
  sqlite.exec("INSERT INTO transactions (id, account_id, direction, amount, occurred_at, counterparty_id, source, updated_at) VALUES ('t-demo', 'demo', 'out', 45000, '2026-10-01T00:00:00.000Z', 'java', 'manual', 'x')");
  // Real SMS: the same bank shown as …2345 and …345.
  for (const [id, body] of [['1', 'A/C 0012XXXX2345 Dr. NPR 300.00 on 22/10/2026'], ['2', 'A/C 0012XXXX345 Dr. NPR 200.00 on 23/10/2026']]) {
    const s = sms(id, 'SBL', body); await saveSms(s.message, s.parsed);
  }
  // An older build may have split them before tails matched.
  sqlite.exec("INSERT INTO accounts (id, name, kind, institution, last4, updated_at) VALUES ('old', 'Siddhartha Bank', 'bank', 'Siddhartha Bank', '345', 'x')");
  sqlite.exec("UPDATE transactions SET account_id = 'old' WHERE amount = 20000");
  await cleanup.cleanUpAccounts();
  const live = rows('SELECT * FROM accounts WHERE deleted_at IS NULL AND kind = \'bank\'');
  assert.deepEqual(live.map((a) => a.institution), ['Siddhartha Bank']);
  assert.equal(rows("SELECT deleted_at FROM transactions WHERE id = 't-demo'")[0].deleted_at !== null, true);
  assert.equal(rows('SELECT COUNT(*) AS n FROM transactions WHERE deleted_at IS NULL')[0].n, 2);
  assert.notEqual(settings.demoCleanedAt, '');
});

// Reinstall on a new phone: SMS get new message IDs (saveSms sameSms).
test('the same bank SMS on another phone is not saved twice, even with a new message ID', async () => {
  const { saveSms, rows } = openDb();
  const body = 'A/C ##4821 debited by NPR 450.00 at HIMALAYAN JAVA. Avl Bal NPR 10,000.00';
  const first = { id: '17', sender: 'NABIL', body, timestamp: 1790000000000 };
  assert.equal(await saveSms(first, parseSms('NABIL', body)), true);
  // New phone: provider ID 903, received a few seconds later after a restore.
  assert.equal(await saveSms({ ...first, id: '903', timestamp: first.timestamp + 20000 }, parseSms('NABIL', body)), false);
  // A real second payment: same shop and amount, later, with a new balance.
  const again = 'A/C ##4821 debited by NPR 450.00 at HIMALAYAN JAVA. Avl Bal NPR 9,550.00';
  assert.equal(await saveSms({ id: '904', sender: 'NABIL', body: again, timestamp: first.timestamp + 20000 }, parseSms('NABIL', again)), true);
  assert.equal(rows('SELECT COUNT(*) AS n FROM transactions')[0].n, 2);
});
test('after a reinstall, sign-in brings About you back instead of asking again', async () => {
  const current = { aboutAnsweredAt: '', aboutSyncedAt: '', name: '', nameSource: 'account' };
  let row = { birth_date: '2000-05-14', life_stage: 'working', goal: 'save', money_kinds: ['bank', 'cash'], income_band: 'b2', about_answered_at: '2026-10-20T10:00:00+00:00' };
  const api = load('src/sync/profile.ts', {
    '@/lib/settings': { getSettings: () => current, updateSettings: async (p) => Object.assign(current, p) },
    './auth': { signOut: async () => {} }, './identity': { identityOf: () => ({ name: '', email: 'a@b.com', provider: 'google', photo: '' }), profilePatch: () => ({}) },
    './client': { supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', is_anonymous: false } } } }) },
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }), update: () => ({ eq: async () => ({ error: null }) }) }) } },
  });
  await api.refreshAccountProfile();
  assert.equal(current.birthDate, '2000-05-14');
  assert.equal(current.lifeStage, 'working');
  assert.deepEqual(plain(current.moneyKinds), ['bank', 'cash']);
  assert.equal(current.aboutAnsweredAt, '2026-10-20T10:00:00+00:00');
  assert.equal(current.aboutSyncedAt, current.aboutAnsweredAt);
  // Answers on this phone are never replaced by the account's.
  current.goal = 'split'; row = { ...row, goal: 'shop' };
  await api.refreshAccountProfile();
  assert.equal(current.goal, 'split');
});

// Must-fix list, 2026-10-25.
test('a profile save that updates no row is not counted as saved', async () => {
  const current = { aboutAnsweredAt: '2026-10-24T10:00:00Z', aboutSyncedAt: '', birthDate: '2000-05-14', lifeStage: 'student', goal: 'save', moneyKinds: ['bank'], incomeBand: 'none' };
  const api = load('src/sync/profile.ts', {
    '@/lib/settings': { getSettings: () => current, updateSettings: async (p) => Object.assign(current, p) },
    './auth': { signOut: async () => {} }, './identity': { identityOf: () => null, profilePatch: () => ({}) },
    './client': { supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', is_anonymous: false } } } }) },
      from: () => ({ update: () => ({ eq: () => ({ select: async () => ({ data: [], error: null }) }) }) }) } },
  });
  assert.equal(await api.pushAboutYou(), false);
  assert.equal(current.aboutSyncedAt, '');
});
test('BS calendar by default in Nepal, read from the time zone too', () => {
  const s = load('src/lib/settings.ts', { react: {}, './locale': { deviceLocale: () => ({ regionCode: 'US' }), regionCurrency: () => 'NPR', inNepal: () => true } });
  assert.equal(s.defaultSettings().calendar, 'bs');
  const away = load('src/lib/settings.ts', { react: {}, './locale': { deviceLocale: () => ({ regionCode: 'US' }), regionCurrency: () => 'USD', inNepal: () => false } });
  assert.equal(away.defaultSettings().calendar, 'gregorian');
});
test('continuing without an account lands where that user belongs', () => {
  const { withoutAccount } = load('src/features/onboarding/nextStep.ts');
  assert.equal(withoutAccount({ onboarded: false, aboutAnsweredAt: '' }), 'about');
  // Already set up but never answered: ask once, then back to the timeline.
  assert.equal(withoutAccount({ onboarded: true, aboutAnsweredAt: '' }), 'aboutExisting');
  assert.equal(withoutAccount({ onboarded: true, aboutAnsweredAt: 'x' }), 'timeline');
  assert.equal(withoutAccount({ onboarded: false, aboutAnsweredAt: 'x' }), 'smsSetup');
});
test('a big import looks payees up without re-reading them for every SMS', async () => {
  const { saveSms, queries } = openDb();
  const before = queries.length;
  for (let i = 0; i < 40; i++) {
    const body = i % 2 ? `A/C ##4821 debited by NPR ${100 + i}.00 at MOUNTAIN VIEW.` : `A/C ##4821 debited by NPR ${100 + i}.00 at DARAZ.`;
    const s = sms(String(i), 'NABIL', body);
    await saveSms({ ...s.message, timestamp: 1790000000000 + i * 3_600_000 }, s.parsed);
  }
  const fullReads = queries.slice(before).filter((q) => /^select .* from "counterparties" where "counterparties"."deleted_at" is null/.test(q)).length;
  assert.ok(fullReads <= 4, `payees read ${fullReads} times`);
});
test('the payee lookup notices a payee deleted outside the import', async () => {
  const { saveSms, rows, sqlite } = openDb();
  const first = sms('1', 'NABIL', 'A/C ##4821 debited by NPR 450.00 at MOUNTAIN VIEW.');
  await saveSms(first.message, first.parsed);
  sqlite.exec("UPDATE counterparties SET deleted_at = '2026-10-25', updated_at = '2026-10-25T00:00:00.000Z'");
  const second = sms('2', 'NABIL', 'A/C ##4821 debited by NPR 300.00 at MOUNTAIN VIEW.');
  await saveSms({ ...second.message, timestamp: 1790000000000 + 7_200_000 }, second.parsed);
  assert.equal(rows('SELECT COUNT(*) AS n FROM counterparties WHERE deleted_at IS NULL')[0].n, 1);
  assert.equal(rows('SELECT COUNT(*) AS n FROM counterparties')[0].n, 2);
});

// Phase 1: Paste a message.
test('paste: the payment date is read from the text, never in the future', () => {
  const now = new Date(2026, 9, 25, 15, 0);
  const day = (t) => { const d = classifyDate(t, now); return d && [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-'); };
  assert.equal(day('debited by NPR 450.00 on 23-10-2026 at DARAZ'), '2026-10-23');
  assert.equal(day('Dr. NPR 300.00 on 20/10/2026'), '2026-10-20');
  assert.equal(day('credited with NPR 85,000.00 on 2026-10-01'), '2026-10-1');
  assert.equal(day('withdrawn at ATM on 21-OCT-26'), '2026-10-21');
  assert.equal(day('debited on 01/12/2026'), null);
  assert.equal(day('debited NPR 300'), null);
});
function classifyDate(text, now) { return parseModule.dateFromText(text, now); }
const parseModule = load('src/features/onboarding/parseSms.ts');
test('paste: a message with no sender is read, and the bank comes from the text when it can', () => {
  const named = parseModule.classifySms('', 'Your A/C XX4821 has been debited by NPR 450.00 at DARAZ. Nabil Bank', { pasted: true });
  assert.equal(named.parsed.institution, 'Nabil Bank');
  const unnamed = parseModule.classifySms('', 'You have paid Rs 500 to DARAZ', { pasted: true });
  assert.equal(unnamed.parsed.amount, 50000);
  assert.equal(unnamed.parsed.institution, '');
  // Without the paste flag an unknown sender still needs proof it is a bank alert.
  assert.equal(parseModule.classifySms('', 'You have paid Rs 500 to DARAZ').skip, 'weakSender');
});
test('paste: the same bank and amount on the same day counts as maybe already saved', async () => {
  const { saveSms, sameDayPayment } = openDb();
  const s = sms('1', 'NABIL', 'A/C ##4821 debited by NPR 450.00 at DARAZ.');
  const at = new Date(2026, 9, 23, 9, 30).getTime();
  await saveSms({ ...s.message, timestamp: at }, s.parsed);
  assert.equal(sameDayPayment(s.parsed, new Date(2026, 9, 23, 12, 0).getTime()), true);
  assert.equal(sameDayPayment(s.parsed, new Date(2026, 9, 24, 12, 0).getTime()), false);
  assert.equal(sameDayPayment({ ...s.parsed, amount: 46000 }, new Date(2026, 9, 23, 12, 0).getTime()), false);
});

// Phase 1: lent money and paid back.
test('lent to a person: they owe it, it is Lending, and undo puts it back', async () => {
  const { saveSms, mutations, rows, sqlite } = openDb();
  sqlite.exec("INSERT INTO categories (id, name, direction, excluded_from_spending, updated_at) VALUES ('lend', 'Lending', 'out', 1, 'x'), ('back', 'Repayment received', 'in', 1, 'x')");
  const out = sms('1', 'NABIL', 'A/C ##4821 debited by NPR 2,000.00 for fund transfer to RAM THAPA.');
  await saveSms(out.message, out.parsed);
  const [txn] = rows('SELECT * FROM transactions');
  mutations.setLent(txn.id, true);
  const [entry] = rows('SELECT * FROM ledger_entries WHERE deleted_at IS NULL');
  assert.equal(entry.amount, 200000);
  assert.equal(entry.kind, 'lent');
  assert.equal(rows(`SELECT category_id FROM transactions WHERE id = '${txn.id}'`)[0].category_id, 'lend');
  assert.equal(rows(`SELECT kind FROM counterparties WHERE id = '${txn.counterparty_id}'`)[0].kind, 'person');
  mutations.setLent(txn.id, false);
  assert.equal(rows('SELECT COUNT(*) AS n FROM ledger_entries WHERE deleted_at IS NULL')[0].n, 0);
  assert.equal(rows(`SELECT category_id FROM transactions WHERE id = '${txn.id}'`)[0].category_id, null);
});
test('paid back: it comes off what they owe, never below zero, and undo restores it', async () => {
  const { saveSms, mutations, rows, sqlite } = openDb();
  sqlite.exec("INSERT INTO categories (id, name, direction, excluded_from_spending, updated_at) VALUES ('lend', 'Lending', 'out', 1, 'x'), ('back', 'Repayment received', 'in', 1, 'x')");
  const out = sms('1', 'NABIL', 'A/C ##4821 debited by NPR 2,000.00 for fund transfer to RAM THAPA.');
  await saveSms(out.message, out.parsed);
  mutations.setLent(rows('SELECT id FROM transactions')[0].id, true);
  const back = sms('2', 'NABIL', 'A/C ##4821 credited by NPR 3,000.00 by RAM THAPA.');
  await saveSms({ ...back.message, timestamp: back.message.timestamp + 3_600_000 }, back.parsed);
  const incoming = rows('SELECT id FROM transactions WHERE direction = \'in\'')[0].id;
  assert.equal(mutations.owedFor(incoming), 200000);
  mutations.setRepaid(incoming, true);
  const repay = rows("SELECT * FROM ledger_entries WHERE kind = 'repayment' AND deleted_at IS NULL")[0];
  assert.equal(repay.amount, -200000);
  assert.equal(rows(`SELECT category_id FROM transactions WHERE id = '${incoming}'`)[0].category_id, 'back');
  mutations.setRepaid(incoming, false);
  assert.equal(rows("SELECT COUNT(*) AS n FROM ledger_entries WHERE kind = 'repayment' AND deleted_at IS NULL")[0].n, 0);
});
test('editing About you shows the saved date of birth in BS or AD', () => {
  assert.deepEqual(plain(about.birthFields('2000-04-13', 'bs')), { day: '1', month: '1', year: '2057' });
  assert.deepEqual(plain(about.birthFields('2000-04-13', 'ad')), { day: '13', month: '4', year: '2000' });
  assert.deepEqual(plain(about.birthFields('', 'ad')), { day: '', month: '', year: '' });
});

// v1 step 2: profession under status.
test('profession is asked only of people who work, and Other text is tidied', () => {
  assert.equal(about.asksProfession('working'), true);
  assert.equal(about.asksProfession('self_employed'), true);
  assert.equal(about.asksProfession('student'), false);
  assert.equal(about.cleanProfessionOther('   graphic    designer  '), 'graphic designer');
  assert.equal(about.cleanProfessionOther('x'.repeat(60)).length, 40);
});
test('profession goes to the account and comes back after a reinstall', async () => {
  const updates = [];
  const current = { aboutAnsweredAt: '2026-10-25T10:00:00Z', aboutSyncedAt: '', birthDate: '2000-05-14', lifeStage: 'working', goal: 'save',
    moneyKinds: ['bank'], incomeBand: 'none', profession: 'other', professionOther: 'Graphic designer' };
  const stub = (row) => ({
    '@/lib/settings': { getSettings: () => current, updateSettings: async (p) => Object.assign(current, p) },
    './auth': { signOut: async () => {} }, './identity': { identityOf: () => ({ name: '', email: 'a@b.com', provider: 'google', photo: '' }), profilePatch: () => ({}) },
    './client': { supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', is_anonymous: false } } } }) },
      from: () => ({
        update: (r) => ({ eq: () => ({ select: async () => { updates.push(r); return { data: [{ id: 'u1' }], error: null }; } }) }),
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }),
      }) } },
  });
  await load('src/sync/profile.ts', stub(null)).pushAboutYou();
  assert.equal(updates[0].profession, 'other');
  assert.equal(updates[0].profession_other, 'Graphic designer');
  Object.assign(current, { aboutAnsweredAt: '', aboutSyncedAt: '', profession: '', professionOther: '' });
  await load('src/sync/profile.ts', stub({ birth_date: '2000-05-14', life_stage: 'working', goal: 'save', money_kinds: ['bank'], income_band: 'b1',
    profession: 'it', profession_other: null, about_answered_at: '2026-10-25T10:00:00+00:00' })).refreshAccountProfile();
  assert.equal(current.profession, 'it');
  assert.equal(current.professionOther, '');
});

// Duplicate categories after reinstalls (src/lib/categoryMerges.ts, cleanup).
test('categories with the same name and direction merge into the most used one', () => {
  const { categoryMerges } = load('src/lib/categoryMerges.ts', { './parties': parties });
  const c = (id, name, direction = 'out') => ({ id, name, direction });
  assert.deepEqual(plain(categoryMerges([
    c('1', 'Food & drinks'), c('2', 'food & Drinks'), c('3', 'Food and drinks'),
    c('4', 'Salary', 'in'), c('5', 'Salary', 'in'), c('6', 'Salary', 'out'),
  ], { 2: 5, 1: 1, 5: 3 })), [['1', '2'], ['4', '5']]);
});
test('cleanup merges duplicate categories and moves payments and payee rules', async () => {
  const { db, saveSms, mutations, rows, sqlite } = openDb();
  const schema = load('src/db/schema.ts', { 'drizzle-orm': require('drizzle-orm'), 'drizzle-orm/sqlite-core': require('drizzle-orm/sqlite-core'), './id': { newId: require('node:crypto').randomUUID } });
  const settings = { demoCleanedAt: 'done' };
  const cleanup = load('src/db/cleanup.ts', {
    'drizzle-orm': require('drizzle-orm'), '@/lib/accountNumbers': numbers,
    '@/lib/categoryMerges': load('src/lib/categoryMerges.ts', { './parties': parties }),
    '@/lib/settings': { getSettings: () => settings, updateSettings: async (p) => Object.assign(settings, p) },
    './client': { db }, './mutations': mutations, './schema': schema,
  });
  sqlite.exec("INSERT INTO categories (id, name, direction, updated_at) VALUES ('a', 'Food & drinks', 'out', 'x'), ('b', 'Food & drinks', 'out', 'x')");
  const s = sms('1', 'NABIL', 'A/C ##4821 debited by NPR 450.00 at MOUNTAIN VIEW.');
  await saveSms(s.message, s.parsed);
  sqlite.exec("UPDATE transactions SET category_id = 'b'");
  sqlite.exec("UPDATE counterparties SET default_category_id = 'a'");
  await cleanup.cleanUpAccounts();
  assert.deepEqual(rows("SELECT id FROM categories WHERE deleted_at IS NULL AND name = 'Food & drinks'").map((r) => r.id), ['b']);
  assert.equal(rows('SELECT category_id FROM transactions')[0].category_id, 'b');
  assert.equal(rows('SELECT default_category_id FROM counterparties')[0].default_category_id, 'b');
});

// Real-life categories (src/db/seed.ts, parseSms hints).
test('starter categories cover daily life in Nepal and are added once', async () => {
  const { db, rows } = openDb();
  const seed = load('src/db/seed.ts', { 'drizzle-orm': require('drizzle-orm'), './schema': load('src/db/schema.ts', { 'drizzle-orm': require('drizzle-orm'), 'drizzle-orm/sqlite-core': require('drizzle-orm/sqlite-core'), './id': { newId: require('node:crypto').randomUUID } }) });
  await seed.seedStarterData(db);
  await seed.seedStarterData(db);
  const names = rows('SELECT name FROM categories').map((r) => r.name);
  for (const name of ['Fuel', 'Bills & utilities', 'Education', 'Entertainment', 'Travel', 'Personal care', 'Gifts & donations', 'EMI & loans', 'Savings & investments', 'Business income', 'Interest', 'Refund & cashback']) {
    assert.ok(names.includes(name), name);
  }
  assert.equal(new Set(names).size, names.length);
  assert.equal(rows("SELECT excluded_from_spending FROM categories WHERE name = 'Savings & investments'")[0].excluded_from_spending, 1);
});
test('SMS wording suggests real-life categories', () => {
  const cat = (sender, body) => parseSms(sender, body).category;
  assert.equal(cat('NABIL', 'A/C ##4821 debited by NPR 2,400.00 for NEA electricity bill.'), 'Bills & utilities');
  assert.equal(cat('NABIL', 'A/C ##4821 debited by NPR 3,000.00 at SHREE PETROL PUMP.'), 'Fuel');
  assert.equal(cat('NABIL', 'A/C ##4821 debited by NPR 15,000.00 to KATHMANDU SCHOOL for tuition fee.'), 'Education');
  assert.equal(cat('NIMB', 'A/C XXX4410 credited by NPR 125.50 interest.'), 'Interest');
  assert.equal(cat('ESEWA', 'Rs 200 has been credited to your eSewa as cashback.'), 'Refund & cashback');
  assert.equal(cat('NABIL', 'A/C ##4821 debited by NPR 12,000.00 for loan EMI.'), 'EMI & loans');
});
test('receive tags: money in beyond a salary, and which of it is not income', async () => {
  const cat = (sender, body) => parseSms(sender, body).category;
  assert.equal(cat('NABIL', 'A/C ##4821 credited by NPR 4,000.00 IPO refund.'), 'Shares & IPO refund');
  assert.equal(cat('NABIL', 'A/C ##4821 credited by NPR 2,150.00 cash dividend.'), 'Dividend');
  assert.equal(cat('NABIL', 'A/C ##4821 credited by NPR 50,000.00 FD matured incl. interest.'), 'Savings & fund withdrawal');
  assert.equal(cat('NIMB', 'A/C XXX4410 credited by NPR 1,250.00 interest on fixed deposit.'), 'Interest');
  assert.equal(cat('NABIL', 'A/C ##4821 credited by NPR 60,000.00 IME remittance.'), 'Remittance');
  assert.equal(cat('NABIL', 'A/C ##4821 credited by NPR 30,000.00 from PAYONEER.'), 'Freelance & online work');
  assert.equal(cat('NABIL', 'A/C ##4821 credited by NPR 4,000.00 old age allowance.'), 'Pension & allowance');
  assert.equal(cat('NABIL', 'A/C ##4821 credited by NPR 200,000.00 loan disbursement.'), 'Borrowed money');
  assert.equal(cat('NABIL', 'A/C ##4821 debited by NPR 4,000.00 for IPO.'), 'Savings & investments');

  const { db, rows } = openDb();
  const seed = load('src/db/seed.ts', { 'drizzle-orm': require('drizzle-orm'), './schema': load('src/db/schema.ts', { 'drizzle-orm': require('drizzle-orm'), 'drizzle-orm/sqlite-core': require('drizzle-orm/sqlite-core'), './id': { newId: require('node:crypto').randomUUID } }) });
  await seed.seedStarterData(db);
  const notIncome = rows("SELECT name FROM categories WHERE direction = 'in' AND excluded_from_spending = 1").map((r) => r.name).sort();
  assert.deepEqual(notIncome, ['Borrowed money', 'Repayment received', 'Savings & fund withdrawal', 'Shares & IPO refund']);
});

// Step 3: payment search (src/features/search/searchPayments.ts).
const search = load('src/features/search/searchPayments.ts', { '@/lib/parties': parties });
const pay = (id, extra) => ({ id, amount: 45000, direction: 'out', needsReview: false, partyName: null, partyAliases: [], categoryName: null,
  accountName: 'Nabil Bank', accountLast4: '4821', note: null, occurredAt: '2026-10-20T10:00:00.000Z', ...extra });
const book = [
  pay('1', { partyName: 'Bhatbhateni', partyAliases: ['BHAT-BHATENI SUPERMARKET'], categoryName: 'Groceries', amount: 125000 }),
  pay('2', { partyName: 'Himalayan Java', categoryName: 'Food & drinks', amount: 45000, note: 'coffee with Ram' }),
  pay('3', { partyName: 'Ram Thapa', direction: 'in', amount: 200000, needsReview: true, accountName: 'eSewa', accountLast4: null }),
  pay('4', { partyName: 'Daraz', categoryName: 'Shopping', amount: 145050, accountLast4: '0193', accountName: 'NIC Asia' }),
];
const ids = (rows) => rows.map((r) => r.id);
test('search finds payees by any saved spelling, category, bank and note', () => {
  assert.deepEqual(ids(search.searchPayments(book, 'bhat bhateni', 'all')), ['1']);
  assert.deepEqual(ids(search.searchPayments(book, 'supermarket', 'all')), ['1']);
  assert.deepEqual(ids(search.searchPayments(book, 'food', 'all')), ['2']);
  assert.deepEqual(ids(search.searchPayments(book, 'nic asia', 'all')), ['4']);
  // Every word must match: "ram coffee" is the note, not Ram Thapa.
  assert.deepEqual(ids(search.searchPayments(book, 'ram coffee', 'all')), ['2']);
  assert.deepEqual(ids(search.searchPayments(book, 'ram', 'all')), ['2', '3']);
});
test('search finds amounts with or without commas, and account digits', () => {
  assert.deepEqual(ids(search.searchPayments(book, '450', 'all')), ['2']);
  assert.deepEqual(ids(search.searchPayments(book, '1,250', 'all')), ['1']);
  assert.deepEqual(ids(search.searchPayments(book, 'Rs 1450', 'all')), ['4']);
  assert.deepEqual(ids(search.searchPayments(book, '0193', 'all')), ['4']);
});
test('search filters by money out, money in and needs a look; blank shows nothing until a filter is picked', () => {
  assert.equal(search.searchPayments(book, '  ', 'all'), null);
  assert.deepEqual(ids(search.searchPayments(book, '', 'in')), ['3']);
  assert.deepEqual(ids(search.searchPayments(book, '', 'review')), ['3']);
  assert.deepEqual(ids(search.searchPayments(book, 'ram', 'out')), ['2']);
  assert.deepEqual(plain(search.searchSummary(search.searchPayments(book, 'ram', 'all'))), { count: 2, out: 45000, in: 200000 });
});

// UI/UX pass: Capture settings "Scan last 90 days again".
test('scanning again reads all 90 days and skips what is already saved', async () => {
  const now = 1_800_000_000_000;
  const api = scanner({ settings: { smsScannedAt: now - 3_600_000, smsImportedAt: 'x' } });
  const result = await api.scan.rescanAll(now);
  assert.equal(api.ranges[0][0], now - 90 * 86_400_000);
  assert.equal(result.added.length, 1);
  assert.equal(api.current.smsScannedAt, now);
});

// Step 5: evening reminder lines (src/features/reminder/reminderText.ts).
const reminder = load('src/features/reminder/reminderText.ts', { '@/i18n/en': load('src/i18n/en.ts') });
const rs = (n) => 'Rs ' + (n / 100).toLocaleString('en-IN');
const day = (extra) => ({ spentToday: 125000, usualDay: 100000, needsLook: 0, duplicates: 0, paymentsToday: 2, ...extra });
test('reminder: a quiet day, a normal day, a big day and payments to check each get their own kind of line', () => {
  assert.equal(reminder.reminderKind(day({ spentToday: 0, paymentsToday: 0 })), 'zero');
  assert.equal(reminder.reminderKind(day({})), 'normal');
  assert.equal(reminder.reminderKind(day({ spentToday: 250000 })), 'big');
  assert.equal(reminder.reminderKind(day({ needsLook: 3 })), 'review');
  // A big day still wins over things to check: it is the bigger story.
  assert.equal(reminder.reminderKind(day({ spentToday: 250000, needsLook: 3 })), 'big');
});
test('reminder: real numbers in every line, a different line on the next day, and no exclamation marks', () => {
  const a = reminder.reminderLine(day({ needsLook: 3 }), 100, rs);
  const b = reminder.reminderLine(day({ needsLook: 3 }), 101, rs);
  assert.ok(a.title.includes('Rs 1,250'));
  assert.ok(a.text.includes('3'));
  assert.notEqual(a.text, b.text);
  for (const kind of ['zero', 'normal', 'big', 'review']) {
    for (let d = 0; d < 8; d++) {
      const line = reminder.reminderLine(day(kind === 'zero' ? { spentToday: 0, paymentsToday: 0 } : kind === 'big' ? { spentToday: 250000 } : kind === 'review' ? { needsLook: 2 } : {}), d, rs);
      assert.equal(/!/.test(line.title + line.text), false, line.text);
    }
  }
});
test('reminder numbers: today\'s spending, a usual day over 30 days, things to check', () => {
  const { statsFromRows } = load('src/features/reminder/dayStats.ts', { '@/features/timeline/selectors': selectors });
  const now = new Date(2026, 9, 26, 20, 0);
  const at = (daysAgo, h = 12) => new Date(2026, 9, 26 - daysAgo, h).toISOString();
  const rows = [
    row('1', at(0, 9), 'out', 125000), row('2', at(0, 10), 'in', 500000),
    row('3', at(1), 'out', 300000), row('4', at(10), 'out', 300000), row('5', at(40), 'out', 999900),
    row('6', at(0, 11), 'out', 10000, { excluded: true }),
  ];
  const s = statsFromRows(rows, 4, now);
  assert.equal(s.spentToday, 125000);
  assert.equal(s.paymentsToday, 3);
  assert.equal(s.usualDay, 20000);
  assert.equal(s.needsLook, 4);
  assert.equal(s.duplicates, 0);
});
test('reminder times read the way people say them', () => {
  assert.equal(reminder.clockLabel('20:30'), '8:30 pm');
  assert.equal(reminder.clockLabel('19:00'), '7 pm');
  assert.equal(reminder.clockLabel('22:00'), '10 pm');
});
