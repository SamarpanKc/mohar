const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const ts = require('typescript');
function load(file, imports = {}) {
  const exports = {};
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(js, { exports, require: name => {
    if (name in imports) return imports[name];
    // Analytics sends nothing in tests.
    if (name === '@/lib/analytics' || name === './analytics') return { track: () => undefined };
    // Pure helpers load as they are.
    if (name === './limitMerge') return load('src/sync/limitMerge.ts');
    if (name === '@/features/people/ledger') return load('src/features/people/ledger.ts');
    throw Error(name);
  }, Date, Set, Promise, Math, Number });
  return exports;
}
const { parseSms, classifySms, normalizeInstitutionName, depositedReference } = load('src/features/onboarding/parseSms.ts');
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
  const noCards = { newBatch: () => ({ loads: [], charges: [], deposited: new Set() }), settleCards: async () => [] };
  const scan = load('src/features/onboarding/scan.ts', {
    ...shared,
    './parseSms': { classifySms, depositedReference },
    './cards': noCards,
    './saveSms': { hasPayments: () => paymentsExist, saveSms: async message => { if (saved.has(message.id)) return false; saved.add(message.id); return true; } },
  });
  const api = load('src/features/onboarding/importer.ts', {
    ...shared,
    react: { useSyncExternalStore: () => {} },
    '@/lib/calendar': { addDays: (date, days) => new Date(date.getTime() + days * 86400000), monthRange: () => ({ name: 'October' }) },
    './scan': scan, './cards': noCards,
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
test('new password: saved, saved elsewhere, weak, same, expired', async () => {
  let error = null;
  let signedOut = false;
  const auth = {
    updateUser: async () => ({ data: { user: error ? null : { id: 'user-1' } }, error }),
    signOut: async () => { signedOut = true; return { error: null }; },
  };
  const api = load('src/sync/auth.ts', { '@/sync/client': { supabase: { auth } }, ...authStubs });
  assert.equal(await api.setNewPassword('longenough'), 'saved');
  assert.equal(signedOut, false);
  // A reset link for another account keeps the password but signs that account out here.
  const other = load('src/sync/auth.ts', { '@/sync/client': { supabase: { auth } }, './local': { bindOwner: () => false } });
  assert.equal(await other.setNewPassword('longenough'), 'savedElsewhere');
  assert.equal(signedOut, true);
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
  for (const file of ['0000_init.sql', '0001_settings_and_default_category.sql', '0002_sync.sql', '0003_balance_anchor.sql', '0004_payment_method.sql', '0005_review_rules.sql', '0006_rule_key_index.sql']) {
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
  const reviewKeys = load('src/features/review/keys.ts', { '@/lib/parties': parties });
  const reviewMetrics = load('src/features/review/metrics.ts', {
    'drizzle-orm': require('drizzle-orm'),
    '@/db/client': { db },
    '@/db/schema': schema,
  });
  const saveModule = load('src/features/onboarding/saveSms.ts', {
    'drizzle-orm': require('drizzle-orm'),
    'expo-crypto': { CryptoDigestAlgorithm: { SHA256: 'sha256' }, digestStringAsync: async (algorithm, text) => crypto.createHash(algorithm).update(text).digest('hex') },
    '@/db/client': { db }, '@/db/schema': schema, '@/lib/parties': parties, '@/lib/accountNumbers': load('src/lib/accountNumbers.ts', { './parties': parties }),
    '@/features/review/keys': reviewKeys,
    '@/features/review/metrics': reviewMetrics,
  });
  const { saveSms, sameDayPayment } = saveModule;
  const mutations = load('src/db/mutations.ts', {
    'drizzle-orm': require('drizzle-orm'),
    './client': { db },
    './schema': schema,
    '@/lib/parties': parties,
    '@/features/review/keys': reviewKeys,
    '@/features/review/metrics': reviewMetrics,
  });
  const rows = (sql) => sqlite.prepare(sql).all();
  return { sqlite, db, schema, saveModule, saveSms, sameDayPayment, mutations, reviewKeys, reviewMetrics, rows, queries };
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

test('removing an account keeps its payments, undo brings it back, and Cash always stays', async () => {
  const { sqlite, saveSms, mutations, rows } = openDb();
  const a = sms('1', 'NABIL', 'A/C ##4821 debited by NPR 450.00.');
  await saveSms(a.message, a.parsed);
  const [bank] = rows("SELECT * FROM accounts WHERE kind = 'bank'");
  sqlite.exec('UPDATE accounts SET dirty = 0');
  mutations.removeAccount(bank.id);
  const [gone] = rows(`SELECT * FROM accounts WHERE id = '${bank.id}'`);
  assert.ok(gone.deleted_at);
  assert.equal(gone.dirty, 1);
  const [payment] = rows('SELECT * FROM transactions');
  assert.equal(payment.account_id, bank.id);
  assert.equal(payment.deleted_at, null);
  // Reading the same SMS again doesn't bring it back.
  assert.equal(await saveSms(a.message, a.parsed), false);
  assert.equal(rows("SELECT * FROM accounts WHERE kind = 'bank' AND deleted_at IS NULL").length, 0);
  mutations.restoreAccount(bank.id);
  assert.equal(rows(`SELECT * FROM accounts WHERE id = '${bank.id}'`)[0].deleted_at, null);
  const cash = mutations.addAccount({ name: 'Cash', kind: 'cash', last4: null });
  mutations.removeAccount(cash);
  assert.equal(rows(`SELECT * FROM accounts WHERE id = '${cash}'`)[0].deleted_at, null);
});

// The account card stack (src/features/accounts/deck.ts).
const { nextDeck, EMPTY_DECK, wrap } = load('src/features/accounts/deck.ts');
test('the card stack loops, and keeps its order when accounts are re-sorted', () => {
  assert.equal(wrap(-1, 3), 2);
  assert.equal(wrap(3, 3), 0);
  const deck = nextDeck(EMPTY_DECK, ['a', 'b', 'c'], null);
  assert.equal(deck.front, 'a');
  assert.equal(deck.entry, 'still');
  assert.equal(nextDeck(deck, ['c', 'a', 'b'], null), deck);
  const moved = nextDeck(deck, ['a', 'b', 'c'], 'b');
  assert.equal(moved.front, 'b');
  assert.equal(moved.ring, deck.ring);
});
test('removing the front card brings the next one forward; undo puts it back in the same place', () => {
  const deck = nextDeck(nextDeck(EMPTY_DECK, ['a', 'b', 'c'], null), ['a', 'b', 'c'], 'c');
  const after = nextDeck(deck, ['a', 'b'], 'c');
  assert.equal([after.front, after.entry, after.ring.join('')].join(), 'a,closeUp,ab');
  const undone = nextDeck(after, ['a', 'b', 'c'], 'c');
  assert.equal([undone.front, undone.entry, undone.ring.join('')].join(), 'c,flyIn,cab');
});
test('an account from a new SMS joins the back and leaves the front card alone', () => {
  const deck = nextDeck(nextDeck(EMPTY_DECK, ['a', 'b'], null), ['a', 'b'], 'b');
  const after = nextDeck(deck, ['n', 'a', 'b'], 'b');
  assert.equal([after.front, after.entry, after.ring.join('')].join(), 'b,still,anb');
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
  // Alerts alone skip the step; the timeline offers bank SMS.
  assert.equal(nextAfterSignIn('denied', 'granted', true, ''), 'timeline');
});
test('no capture prompt or import where SMS cannot be read', () => {
  assert.equal(nextAfterSignIn('unsupported', 'unsupported', false, ''), 'timeline');
  assert.equal(nextAfterSignIn('granted', 'unsupported', false, ''), 'timeline');
});
// The SMS page's "Allow SMS access" (src/features/onboarding/nextStep.ts).
test('allowing SMS opens the import; saying no stays, so payments can be added by hand', () => {
  const { afterSmsAnswer } = load('src/features/onboarding/nextStep.ts');
  assert.equal(afterSmsAnswer('granted', true), 'import');
  assert.equal(afterSmsAnswer('granted', false), 'timeline');
  assert.equal(afterSmsAnswer('unsupported', false), 'timeline');
  assert.equal(afterSmsAnswer('denied', true), 'stay');
  assert.equal(afterSmsAnswer('blocked', true), 'stay');
});
// The bank SMS offer on the timeline (src/features/capture/smsNudge.ts).
test('bank SMS is offered while it is off, and stays away 30 days after a no', () => {
  const { offerSms } = load('src/features/capture/smsNudge.ts');
  const now = Date.parse('2026-10-30T12:00:00Z');
  assert.equal(offerSms({ sms: 'denied', dismissedAt: 0, now }), true);
  assert.equal(offerSms({ sms: 'blocked', dismissedAt: 0, now }), true);
  assert.equal(offerSms({ sms: 'granted', dismissedAt: 0, now }), false);
  assert.equal(offerSms({ sms: 'unsupported', dismissedAt: 0, now }), false);
  assert.equal(offerSms({ sms: 'denied', dismissedAt: now - 29 * 86_400_000, now }), false);
  assert.equal(offerSms({ sms: 'denied', dismissedAt: now - 30 * 86_400_000, now }), true);
});
// Google Play bans getting SMS any other way than the SMS permission.
test('the alert reader watches no messages app', () => {
  const kotlin = require('node:fs').readFileSync(require('node:path').join(__dirname, '../plugins/sms/MoharAlerts.kt'), 'utf8');
  assert.doesNotMatch(kotlin, /messaging"|\.mms"|truecaller"|MessagingStyle/);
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
    '@/features/onboarding/parseSms': { normalizeInstitutionName },
    '@/features/review/keys': load('src/features/review/keys.ts', { '@/lib/parties': parties }),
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
  assert.equal(withoutAccount({ onboarded: false, aboutAnsweredAt: '' }), 'name');
  assert.equal(withoutAccount({ onboarded: false, aboutAnsweredAt: 'x' }), 'alerts');
  // Already set up: straight back, with no questions, answered or not.
  assert.equal(withoutAccount({ onboarded: true, aboutAnsweredAt: '' }), 'timeline');
  assert.equal(withoutAccount({ onboarded: true, aboutAnsweredAt: 'x' }), 'timeline');
});
test('payment alerts on: Android 13 and later ask about notifications once, Android 10 goes straight in', () => {
  const { afterAlertAccess } = load('src/features/onboarding/nextStep.ts');
  assert.equal(afterAlertAccess('denied', 'granted'), 'stay');
  assert.equal(afterAlertAccess('granted', 'denied'), 'nudge');
  // Before Android 13, checkNotifications always answers 'granted'.
  assert.equal(afterAlertAccess('granted', 'granted'), 'app');
  assert.equal(afterAlertAccess('unsupported', 'unsupported'), 'app');
});
test('what Mohar calls you: first name, "ji" only in Nepal, a nickname never replaces your full name', async () => {
  const { callIdeas, callNameOf } = load('src/lib/callName.ts');
  assert.deepEqual(plain(callIdeas('  Samarpan   KC ', true, 'Boss')), ['Samarpan', 'Samarpan ji', 'Boss']);
  assert.deepEqual(plain(callIdeas('Samarpan KC', false, 'Boss')), ['Samarpan', 'Boss']);
  assert.deepEqual(plain(callIdeas('', true, 'Boss')), ['Boss']);
  assert.equal(callNameOf({ name: 'Samarpan KC', callName: '' }), 'Samarpan');
  assert.equal(callNameOf({ name: 'Samarpan KC', callName: 'Boss' }), 'Boss');
  assert.equal(callNameOf({ name: '', callName: '' }), '');
  const current = { name: 'Samarpan KC', callName: 'Samarpan ji', nameSource: 'you' };
  const api = load('src/sync/profile.ts', {
    '@/lib/settings': { getSettings: () => current, updateSettings: async (p) => Object.assign(current, p) },
    './auth': { signOut: async () => {} }, './identity': {}, './client': { supabase: null },
  });
  await api.saveYourName('Sita Rai');
  assert.equal(callNameOf(current), 'Sita');
});
test('the example on the permission pages is what Mohar really reads from that message: no payee', () => {
  const { sample } = load('src/i18n/en.ts').en.onboarding;
  const read = parseSms('NABIL', sample.body);
  assert.equal(read.amount, 45000);
  assert.equal(read.direction, 'out');
  assert.equal(read.category, sample.category);
  assert.ok(!read.party, String(read.party));
});
test('the evening reminder uses your name, and reads fine without one', () => {
  assert.equal(reminder.reminderLine(day({}), 1, rs, 'Sam ji').title, 'Sam ji, Rs 1,250 spent today');
  assert.equal(reminder.reminderLine(day({}), 1, rs).title, 'Rs 1,250 spent today');
});
test('a name-only profile comes back after a reinstall, so nothing is asked again', async () => {
  const current = { aboutAnsweredAt: '', aboutSyncedAt: '', name: '', nameSource: 'account', callName: '' };
  const row = { birth_date: null, life_stage: null, goal: null, money_kinds: [], income_band: null, about_answered_at: '2026-12-17T10:00:00+00:00', display_name: 'Sita Rai' };
  const api = load('src/sync/profile.ts', {
    '@/lib/settings': { getSettings: () => current, updateSettings: async (p) => Object.assign(current, p) },
    './auth': { signOut: async () => {} }, './identity': { identityOf: () => ({ name: '', email: 'a@b.com', provider: 'email', photo: '' }), profilePatch: () => ({}) },
    './client': { supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', is_anonymous: false } } } }) },
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }) }) } },
  });
  await api.refreshAccountProfile();
  assert.equal(current.aboutAnsweredAt, row.about_answered_at);
  assert.equal(current.name, 'Sita Rai');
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
    '@/features/onboarding/parseSms': { normalizeInstitutionName },
    '@/features/review/keys': load('src/features/review/keys.ts', { '@/lib/parties': parties }),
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
  for (const name of ['Fuel', 'Bills & utilities', 'Education', 'Digital subscriptions', 'Entertainment', 'Travel', 'Personal care', 'Gifts & donations', 'EMI & loans', 'Savings & investments', 'Business income', 'Interest', 'Refund & cashback']) {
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

test('Nepal money always uses commas and dot decimals, even on European OS locales', () => {
  const currencies = load('src/lib/currencies.ts');
  const euroInNepal = load('src/lib/locale.ts', {
    'expo-localization': {
      getLocales: () => [{ languageTag: 'en-SE', regionCode: 'SE', currencyCode: 'SEK', decimalSeparator: ',', digitGroupingSeparator: ' ' }],
      getCalendars: () => [{ timeZone: 'Asia/Kathmandu', uses24hourClock: false }],
    },
  });
  assert.equal(euroInNepal.deviceLocale().groupSeparator, ',');
  assert.equal(euroInNepal.deviceLocale().decimalSeparator, '.');
  const money = load('src/lib/money.ts', {
    './currencies': currencies,
    './locale': euroInNepal,
    './settings': { getSettings: () => ({ currency: 'NPR' }) },
  });
  assert.equal(money.formatMoney(1234560), 'Rs 12,345.60');
  assert.equal(money.formatMoney(26140050), 'Rs 2,61,400.50');
  assert.equal(money.formatMoneyShort(125000), 'Rs 1.3K');
  // Even outside Nepal, NPR uses Nepal format, while EUR keeps European separators.
  const euroAbroad = load('src/lib/locale.ts', {
    'expo-localization': {
      getLocales: () => [{ languageTag: 'fr-FR', regionCode: 'FR', currencyCode: 'EUR', decimalSeparator: ',', digitGroupingSeparator: ' ' }],
      getCalendars: () => [{ timeZone: 'Europe/Paris', uses24hourClock: true }],
    },
  });
  const moneyAbroad = load('src/lib/money.ts', {
    './currencies': currencies,
    './locale': euroAbroad,
    './settings': { getSettings: () => ({ currency: 'NPR' }) },
  });
  assert.equal(moneyAbroad.formatMoney(1234560), 'Rs 12,345.60');
  assert.equal(moneyAbroad.formatMoney(1234560, 'out', currencies.currencyInfo('EUR')), '12 345,60 €');
});

test('bank sender IDs like GBIME map to clean bank names and cleanup fixes saved accounts', async () => {
  const smsBody = 'A/C XXXX4321 debited by NPR 500.00 on 22/10/2026.';
  assert.equal(parseSms('GBIME', smsBody).institution, 'Global IME');
  assert.equal(parseSms('AD-GBIME_ALERT', smsBody).institution, 'Global IME');
  assert.equal(parseSms('GIBL', smsBody).institution, 'Global IME');
  assert.equal(parseSms('CZBIL', smsBody).institution, 'Citizens Bank');
  assert.equal(parseSms('SRBL', smsBody).institution, 'Laxmi Sunrise');
  assert.equal(parseSms('NICA', smsBody).institution, 'NIC Asia');
  assert.equal(normalizeInstitutionName('Gbime'), 'Global IME');
  assert.equal(normalizeInstitutionName('Nabil'), null);
  assert.equal(normalizeInstitutionName('Nabil Savings'), null);

  const { db, mutations, rows, sqlite } = openDb();
  const schema = load('src/db/schema.ts', { 'drizzle-orm': require('drizzle-orm'), 'drizzle-orm/sqlite-core': require('drizzle-orm/sqlite-core'), './id': { newId: require('node:crypto').randomUUID } });
  const settings = { demoCleanedAt: 'done' };
  const cleanup = load('src/db/cleanup.ts', {
    'drizzle-orm': require('drizzle-orm'), '@/lib/accountNumbers': numbers,
    '@/features/onboarding/parseSms': { normalizeInstitutionName },
    '@/features/review/keys': load('src/features/review/keys.ts', { '@/lib/parties': parties }),
    '@/lib/categoryMerges': load('src/lib/categoryMerges.ts', { './parties': parties }),
    '@/lib/settings': { getSettings: () => settings, updateSettings: async (p) => Object.assign(settings, p) },
    './client': { db }, './mutations': mutations, './schema': schema,
  });
  sqlite.exec("INSERT INTO accounts (id, name, kind, institution, last4, updated_at) VALUES ('g1', 'Gbime', 'bank', 'Gbime', '4321', 'x'), ('g2', 'Global IME', 'bank', 'Global IME', '4321', 'x')");
  await cleanup.cleanUpAccounts();
  const live = rows("SELECT name, institution, last4 FROM accounts WHERE deleted_at IS NULL AND kind = 'bank'");
  assert.deepEqual(plain(live), [{ name: 'Global IME', institution: 'Global IME', last4: '4321' }]);
});

test('rowDisplay formats time, method, short account and category guess without repeats', () => {
  const labels = {
    unknownPayee: 'Unknown payee',
    paidFrom: (a) => `Paid from ${a}`,
    receivedIn: (a) => `Received in ${a}`,
    movedFrom: (a) => `Moved from ${a}`,
    methods: { qr: 'QR', card: 'Card', transfer: 'Transfer', atm: 'ATM' },
  };
  assert.deepEqual(
    plain(selectors.rowDisplay({ partyName: 'Himalayan Java', categoryName: null, direction: 'out', paymentMethod: 'qr', accountName: 'Nabil Bank', accountKind: 'bank', accountLast4: '4821' }, 'Nabil', labels, '10:42 am')),
    { title: 'Himalayan Java', meta: '10:42 am · QR · Nabil', categoryTag: 'Food & drinks', icon: 'Coffee' },
  );
  assert.deepEqual(
    plain(selectors.rowDisplay({ partyName: null, categoryName: null, direction: 'out', paymentMethod: null, accountName: 'Nabil Bank', accountKind: 'bank', accountLast4: null }, 'Nabil', labels, '8:00 pm')),
    { title: 'Paid from Nabil', meta: '8:00 pm', categoryTag: null, icon: 'Landmark' },
  );
  assert.deepEqual(
    plain(selectors.rowDisplay({ partyName: null, categoryName: null, direction: 'out', paymentMethod: 'qr', accountName: 'Global IME', accountKind: 'bank', accountLast4: '4321' }, 'Global IME', labels, '9:15 am')),
    { title: 'Paid from Global IME', meta: '9:15 am · QR · ••4321', categoryTag: null, icon: 'Landmark' },
  );
  assert.deepEqual(
    plain(selectors.rowDisplay({ partyName: null, categoryName: 'Salary', categoryIcon: 'BriefcaseBusiness', direction: 'in', paymentMethod: null, accountName: 'Nabil Bank', accountKind: 'bank', accountLast4: '4821' }, 'Nabil', labels, '11:00 am')),
    { title: 'Salary', meta: '11:00 am · Nabil', categoryTag: null, icon: 'BriefcaseBusiness' },
  );
  assert.deepEqual(
    plain(selectors.rowDisplay({ partyName: null, categoryName: null, direction: 'out', paymentMethod: null, accountName: null, accountKind: null, accountLast4: null }, null, labels)),
    { title: 'Unknown payee', meta: '', categoryTag: null, icon: 'Landmark' },
  );
  // In lists, an unnamed payment says Paid or Received and keeps its bank on the second line.
  const list = { ...labels, unnamed: { out: 'Paid', in: 'Received' } };
  const bank = { partyName: null, categoryName: null, paymentMethod: 'qr', accountName: 'Global IME', accountKind: 'bank', accountLast4: '4321' };
  const shown = (direction) => { const d = selectors.rowDisplay({ ...bank, direction }, 'Global IME', list, '9:15 am'); return [d.title, d.meta]; };
  assert.deepEqual(shown('out'), ['Paid', '9:15 am · QR · Global IME ••4321']);
  assert.deepEqual(shown('in'), ['Received', '9:15 am · QR · Global IME ••4321']);
  assert.equal(shown('transfer')[0], 'Moved from Global IME');
});

test('SMS detects payment method (QR, card, transfer, ATM) and saves it locally', async () => {
  assert.equal(parseSms('NABIL', 'Your A/C XX4821 debited by NPR 450.00 for Fonepay QR payment to HIMALAYAN JAVA.').method, 'qr');
  assert.equal(parseSms('NABIL', 'Your debit card XX1234 was used for NPR 2,340.00 at BHAT-BHATENI SUPERMARKET.').method, 'card');
  assert.equal(parseSms('GIBL', 'NPR 5,000.00 withdrawn from A/C ***7712 at ATM GIBL THAMEL.').method, 'atm');
  assert.equal(parseSms('NMB', 'Your A/C XX5544 debited by NPR 2,500.00 via ConnectIPS fund transfer to SITA GURUNG.').method, 'transfer');

  const { saveSms, rows } = openDb();
  const s = sms('1', 'NABIL', 'Your A/C XX4821 debited by NPR 450.00 for QR payment to SHYAM KIRANA PASAL.');
  await saveSms(s.message, s.parsed);
  assert.equal(rows('SELECT payment_method FROM transactions')[0].payment_method, 'qr');
});

test('buildFeed counts payments per day so single-payment headers omit the day total', () => {
  const feedSelectors = load('src/features/timeline/selectors.ts', {
    '@/lib/calendar': { dayKey: (d) => d.toISOString().slice(0, 10), formatDayHeader: (d) => d.toISOString().slice(0, 10) },
  });
  const feed = feedSelectors.buildFeed([
    row('1', '2026-10-10T10:00:00.000Z', 'out', 17000),
    row('2', '2026-10-09T12:00:00.000Z', 'out', 30000),
    row('3', '2026-10-09T09:00:00.000Z', 'out', 20000),
  ], new Date('2026-10-10T12:00:00.000Z'));
  const headers = feed.filter((item) => item.type === 'header');
  assert.equal(headers[0].count, 1);
  assert.equal(headers[0].spent, 17000);
  assert.equal(headers[1].count, 2);
  assert.equal(headers[1].spent, 50000);
});

test('timeline insights, Sunday weekly story, no-spend streak and thin-data prompts', () => {
  const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const accountsLib = load('src/lib/accounts.ts', { '@/features/onboarding/parseSms': { normalizeInstitutionName } });
  const insights = load('src/features/timeline/insights.ts', {
    '@/lib/calendar': {
      dayKey, startOfDay, addDays,
      formatShortDate: (d) => `${d.getMonth() + 1}/${d.getDate()}`,
      formatWeekdayShort: (d) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()],
    },
    '@/lib/accounts': accountsLib,
    './selectors': selectors,
  });

  // 1. One-sentence month insight with percentage comparison against previous month.
  const nov = { start: new Date(2026, 10, 1), end: new Date(2026, 11, 1), name: 'Mangsir' };
  const oct = { start: new Date(2026, 9, 1), end: new Date(2026, 10, 1), name: 'Kartik' };
  const insight = insights.timelineInsight([
    row('1', new Date(2026, 10, 5, 10).toISOString(), 'out', 420000, { categoryName: 'Food & drinks' }),
    row('2', new Date(2026, 9, 10, 10).toISOString(), 'out', 512000, { categoryName: 'Food & drinks' }),
  ], nov, oct);
  assert.deepEqual(plain(insight), {
    category: 'Food & drinks', total: 420000, previous: 512000, percentChange: -18, previousMonthName: 'Kartik',
  });

  // 2. Weekly story appears only on Sundays.
  const sunday = new Date(2026, 10, 15, 10, 0); // Sunday Nov 15, 2026
  const monday = new Date(2026, 10, 16, 10, 0);
  const weekRows = [
    row('1', new Date(2026, 10, 10, 12).toISOString(), 'out', 120000, { categoryName: 'Food & drinks' }),
    row('2', new Date(2026, 10, 12, 12).toISOString(), 'out', 80000, { categoryName: 'Transport' }),
  ];
  assert.equal(insights.weeklyStory(weekRows, monday), null);
  const story = insights.weeklyStory(weekRows, sunday);
  assert.equal(story.spent, 200000);
  assert.equal(story.count, 2);
  assert.equal(story.noSpendDays, 5);
  assert.equal(story.topCategory.name, 'Food & drinks');

  // 3. No-spend streak counts consecutive zero-spend days ending today.
  assert.deepEqual(plain(insights.spendStreak(weekRows, sunday)), { kind: 'noSpendStreak', days: 3 });

  // 4. Thin-data prompts show balance & unnamed payee actions until data fills out.
  const prompts = insights.thinDataPrompts(
    [
      row('1', new Date(2026, 10, 14, 10).toISOString(), 'out', 50000, { partyName: null, accountKind: 'bank' }),
      row('2', new Date(2026, 10, 14, 12).toISOString(), 'out', 30000, { partyName: null, accountKind: 'bank' }),
      row('3', new Date(2026, 10, 14, 14).toISOString(), 'out', 20000, { partyName: null, accountKind: 'bank' }),
    ],
    [{ account: { id: 'a1', name: 'Nabil Bank', kind: 'bank' }, source: { kind: 'sum' } }],
  );
  assert.deepEqual(plain(prompts), [
    { id: 'balance', accountName: 'Nabil', kind: 'bank' },
    { id: 'payees', count: 3, firstPaymentId: '1' },
    { id: 'cash' },
  ]);
});

test('a rule does not auto-file before 3 hits, and one override demotes it', async () => {
  const { saveSms, mutations, reviewMetrics, rows, sqlite } = openDb();
  sqlite.exec("INSERT INTO categories (id, name, direction, updated_at) VALUES ('food', 'Food & drinks', 'out', 'x'), ('shop', 'Shopping', 'out', 'x')");

  // Three unnamed QR payments under Rs 300 on the same account share one band rule key.
  for (const [id, amt] of [['1', '120.00'], ['2', '180.00'], ['3', '220.00']]) {
    const s = sms(id, 'NABIL', `A/C ##1234 debited by NPR ${amt} for QR payment. Avl Bal NPR 9,000.00`);
    await saveSms(s.message, s.parsed);
  }
  const initial = rows('SELECT id, review_key, needs_review FROM transactions ORDER BY occurred_at');
  assert.equal(initial.length, 3);
  const ruleKey = initial[0].review_key;
  assert.equal(ruleKey.startsWith('band:'), true);

  // Hit 1: suggestion only; a new matching SMS still needs review.
  mutations.sortReviewBatch({ paymentIds: [initial[0].id], choice: { kind: 'category', categoryId: 'food', categoryName: 'Food & drinks' }, ruleKey });
  assert.equal(rows('SELECT hits, overrides FROM category_rules')[0].hits, 1);
  const s4 = sms('4', 'NABIL', 'A/C ##1234 debited by NPR 150.00 for QR payment. Avl Bal NPR 8,850.00');
  await saveSms(s4.message, s4.parsed);
  assert.equal(rows('SELECT needs_review FROM transactions ORDER BY occurred_at DESC LIMIT 1')[0].needs_review, 1);

  // Hit 2: still under 3 hits -> suggestion only.
  mutations.sortReviewBatch({ paymentIds: [initial[1].id], choice: { kind: 'category', categoryId: 'food', categoryName: 'Food & drinks' }, ruleKey });
  assert.equal(rows('SELECT hits FROM category_rules')[0].hits, 2);
  const s5 = sms('5', 'NABIL', 'A/C ##1234 debited by NPR 160.00 for QR payment. Avl Bal NPR 8,690.00');
  await saveSms(s5.message, s5.parsed);
  assert.equal(rows('SELECT needs_review FROM transactions ORDER BY occurred_at DESC LIMIT 1')[0].needs_review, 1);

  // Hit 3: rule reaches 3 clean hits -> next matching SMS auto-files silently!
  mutations.sortReviewBatch({ paymentIds: [initial[2].id], choice: { kind: 'category', categoryId: 'food', categoryName: 'Food & drinks' }, ruleKey });
  assert.equal(rows('SELECT hits FROM category_rules')[0].hits, 3);
  const s6 = sms('6', 'NABIL', 'A/C ##1234 debited by NPR 190.00 for QR payment. Avl Bal NPR 8,500.00');
  await saveSms(s6.message, s6.parsed);
  const autoRow = rows('SELECT id, category_id, needs_review, auto_sorted FROM transactions ORDER BY occurred_at DESC LIMIT 1')[0];
  assert.equal(autoRow.needs_review, 0);
  assert.equal(autoRow.auto_sorted, 1);
  assert.equal(autoRow.category_id, 'food');

  // One single-row override demotes the rule back to a suggestion immediately.
  mutations.pickCategory(autoRow.id, null, 'shop');
  const demoted = rows('SELECT hits, overrides FROM category_rules')[0];
  assert.equal(demoted.hits, 0);
  assert.equal(demoted.overrides, 1);

  const s7 = sms('7', 'NABIL', 'A/C ##1234 debited by NPR 140.00 for QR payment. Avl Bal NPR 8,360.00');
  await saveSms(s7.message, s7.parsed);
  assert.equal(rows('SELECT needs_review FROM transactions ORDER BY occurred_at DESC LIMIT 1')[0].needs_review, 1);
  assert.equal(reviewMetrics.readReviewMetrics().overridesTotal >= 1, true);
});

test('undo restores rows, payee default, ledger entries and demotes the rule as an override', async () => {
  const { saveSms, mutations, rows, sqlite } = openDb();
  sqlite.exec("INSERT INTO categories (id, name, direction, updated_at) VALUES ('food', 'Food & drinks', 'out', 'x'), ('lend', 'Lending', 'out', 'x')");

  for (const [id, amt] of [['1', '200.00'], ['2', '250.00'], ['3', '180.00']]) {
    const s = sms(id, 'NABIL', `A/C ##1234 debited by NPR ${amt} for QR payment. MID: FP77889.`);
    await saveSms(s.message, s.parsed);
  }
  const list = rows('SELECT id, review_key FROM transactions');
  const ruleKey = list[0].review_key;
  // Build up to 3 hits, then undo the batch.
  mutations.sortReviewBatch({ paymentIds: [list[0].id], choice: { kind: 'category', categoryId: 'food', categoryName: 'Food & drinks' }, ruleKey });
  mutations.sortReviewBatch({ paymentIds: [list[1].id], choice: { kind: 'category', categoryId: 'food', categoryName: 'Food & drinks' }, ruleKey });
  const snap = mutations.sortReviewBatch({ paymentIds: [list[2].id], choice: { kind: 'category', categoryId: 'food', categoryName: 'Food & drinks' }, ruleKey });
  assert.equal(rows('SELECT hits FROM category_rules')[0].hits, 3);

  mutations.undoReviewBatch(snap);
  const restored = rows(`SELECT category_id, needs_review FROM transactions WHERE id = '${list[2].id}'`)[0];
  assert.equal(restored.category_id, null);
  assert.equal(restored.needs_review, 1);
  const rule = rows('SELECT hits, overrides FROM category_rules')[0];
  assert.equal(rule.hits, 0);
  assert.equal(rule.overrides, 1);

  // Person "Lent" batch creates ledger entries, and Undo soft-deletes them too.
  const pSms = sms('10', 'NMB', 'Your A/C XX5544 debited by NPR 2,000.00 and credited to A/C of RAM THAPA. Ref: FT12345');
  await saveSms(pSms.message, pSms.parsed);
  const pRow = rows("SELECT id, counterparty_id FROM transactions WHERE counterparty_id IS NOT NULL")[0];
  const lentSnap = mutations.sortReviewBatch({
    paymentIds: [pRow.id],
    partyId: pRow.counterparty_id,
    choice: { kind: 'person', action: 'lent', label: 'Lent' },
  });
  assert.equal(rows('SELECT COUNT(*) AS n FROM ledger_entries WHERE deleted_at IS NULL')[0].n, 1);
  mutations.undoReviewBatch(lentSnap);
  assert.equal(rows('SELECT COUNT(*) AS n FROM ledger_entries WHERE deleted_at IS NULL')[0].n, 0);
  assert.equal(rows(`SELECT needs_review FROM transactions WHERE id = '${pRow.id}'`)[0].needs_review, 1);
});

test('a batch write is atomic: if it fails, nothing changes', async () => {
  const { saveSms, mutations, rows } = openDb();
  const s1 = sms('1', 'NABIL', 'A/C ##1234 debited by NPR 210.00 for QR payment. MID: FP11223.');
  const s2 = sms('2', 'NABIL', 'A/C ##1234 debited by NPR 240.00 for QR payment. MID: FP11223.');
  await saveSms(s1.message, s1.parsed);
  await saveSms(s2.message, s2.parsed);
  const txns = rows('SELECT id, review_key FROM transactions');

  assert.throws(() =>
    mutations.sortReviewBatch({
      paymentIds: txns.map((t) => t.id),
      ruleKey: txns[0].review_key,
      choice: { kind: 'category', categoryId: 'non-existent-category-fk', categoryName: 'Ghost' },
    }),
  );

  // Neither transactions nor category_rules were altered.
  assert.equal(rows('SELECT COUNT(*) AS n FROM transactions WHERE needs_review = 1 AND category_id IS NULL')[0].n, 2);
  assert.equal(rows('SELECT COUNT(*) AS n FROM category_rules')[0].n, 0);
});

test('the ring denominator stays fixed while new SMS arrive', () => {
  const keys = load('src/features/review/keys.ts', { '@/lib/parties': load('src/lib/parties.ts') });
  let session = keys.createReviewSession(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
  assert.equal(session.denominator, 10);

  // User clears 4 items -> 40% progress.
  let step = keys.updateReviewSession(session, ['5', '6', '7', '8', '9', '10']);
  session = step.session;
  assert.equal(step.denominator, 10);
  assert.equal(step.progress, 0.4);

  // Three brand-new SMS arrive mid-session: denominator stays 10 and progress stays 0.4 (never drops!).
  step = keys.updateReviewSession(session, ['5', '6', '7', '8', '9', '10', '11', '12', '13']);
  session = step.session;
  assert.equal(step.denominator, 10);
  assert.equal(step.progress, 0.4);

  // Undoing two of the four moves the ring back.
  assert.equal(keys.updateReviewSession(session, ['3', '4', '5', '6', '7', '8', '9', '10', '11']).progress, 0.2);

  // Clearing everything finishes at 1.0.
  step = keys.updateReviewSession(session, []);
  assert.equal(step.done, true);
  assert.equal(step.progress, 1);
});

test('grouping key prefers payee, then QR merchant ID, then account + method + amount band', async () => {
  const qr1 = parseSms('NABIL', 'Your A/C XX1234 debited by NPR 220.00 for Fonepay QR payment. MID: FP99887.');
  const qr2 = parseSms('NABIL', 'Your A/C XX1234 debited by NPR 1,450.00 for Fonepay QR payment. Merchant ID: FP99887.');
  assert.equal(qr1.merchantCode, 'FP99887');
  assert.equal(qr2.merchantCode, 'FP99887');

  const keys = load('src/features/review/keys.ts', { '@/lib/parties': load('src/lib/parties.ts') });
  // Same QR merchant ID groups together even across Rs 220 and Rs 1,450.
  const k1 = keys.computeReviewKey({ accountId: 'acc1', direction: 'out', paymentMethod: 'qr', merchantCode: qr1.merchantCode, amount: qr1.amount });
  const k2 = keys.computeReviewKey({ accountId: 'acc1', direction: 'out', paymentMethod: 'qr', merchantCode: qr2.merchantCode, amount: qr2.amount });
  assert.equal(k1, 'mcode:FP99887:out');
  assert.equal(k1, k2);

  // Without payee or merchant ID, momo (Rs 180), groceries (Rs 1,200) and rent (Rs 18,000) never mix.
  const momo = keys.computeReviewKey({ accountId: 'acc1', direction: 'out', paymentMethod: 'qr', amount: 18000 });
  const grocery = keys.computeReviewKey({ accountId: 'acc1', direction: 'out', paymentMethod: 'qr', amount: 120000 });
  const rent = keys.computeReviewKey({ accountId: 'acc1', direction: 'out', paymentMethod: 'qr', amount: 1800000 });
  assert.equal(new Set([momo, grocery, rent]).size, 3);
});

test('leaving payments older than 30 days unsorted clears review and leaves totals unchanged', async () => {
  const { mutations, rows, sqlite } = openDb();
  sqlite.exec("INSERT INTO accounts (id, name, kind, opening_balance, updated_at) VALUES ('acc', 'Nabil Bank', 'bank', 500000, 'x')");
  sqlite.exec(`
    INSERT INTO transactions (id, account_id, direction, amount, occurred_at, source, needs_review, updated_at) VALUES
      ('old-out', 'acc', 'out', 45000, '2026-08-10T10:00:00.000Z', 'import', 1, 'x'),
      ('old-in',  'acc', 'in',  120000, '2026-08-15T10:00:00.000Z', 'import', 1, 'x'),
      ('recent',  'acc', 'out', 30000, '2026-10-20T10:00:00.000Z', 'sms',    1, 'x')
  `);

  const allRange = { start: new Date('2026-01-01T00:00:00.000Z'), end: new Date('2027-01-01T00:00:00.000Z') };
  const readSummaryRows = () =>
    rows('SELECT id, account_id AS accountId, to_account_id AS toAccountId, direction, amount, occurred_at AS occurredAt, balance_after AS balanceAfter FROM transactions WHERE deleted_at IS NULL')
      .map((r) => ({ ...r, excluded: false }));

  const beforeMonth = selectors.monthSummary(readSummaryRows(), allRange);
  const beforeBalance = accountBalance({ id: 'acc', opening_balance: 500000, balance_as_of: null }, readSummaryRows()).balance;

  const snap = mutations.leaveOlderUnsorted(new Date('2026-09-25T00:00:00.000Z'));
  assert.equal(snap.count, 2);
  assert.equal(rows('SELECT COUNT(*) AS n FROM transactions WHERE needs_review = 1')[0].n, 1);
  assert.equal(rows('SELECT COUNT(*) AS n FROM transactions WHERE unsorted = 1 AND needs_review = 0')[0].n, 2);

  const afterMonth = selectors.monthSummary(readSummaryRows(), allRange);
  const afterBalance = accountBalance({ id: 'acc', opening_balance: 500000, balance_as_of: null }, readSummaryRows()).balance;
  assert.deepEqual(plain(afterMonth), plain(beforeMonth));
  assert.equal(afterBalance, beforeBalance);

  // Even the 30-day action supports Undo.
  mutations.undoReviewBatch(snap);
  assert.equal(rows('SELECT COUNT(*) AS n FROM transactions WHERE needs_review = 1')[0].n, 3);
  assert.equal(rows('SELECT COUNT(*) AS n FROM transactions WHERE unsorted = 1')[0].n, 0);
});

const CATS = "INSERT INTO categories (id, name, direction, updated_at) VALUES ('food', 'Food & drinks', 'out', 'x'), ('shop', 'Shopping', 'out', 'x'), ('lend', 'Lending', 'out', 'x'), ('paid', 'Repayment paid', 'out', 'x'), ('got', 'Repayment received', 'in', 'x')";
const asFood = { kind: 'category', categoryId: 'food', categoryName: 'Food & drinks' };
function cleanupFor({ db, mutations }) {
  const schema = load('src/db/schema.ts', { 'drizzle-orm': require('drizzle-orm'), 'drizzle-orm/sqlite-core': require('drizzle-orm/sqlite-core'), './id': { newId: require('node:crypto').randomUUID } });
  return load('src/db/cleanup.ts', {
    'drizzle-orm': require('drizzle-orm'), '@/lib/accountNumbers': numbers,
    '@/features/onboarding/parseSms': { normalizeInstitutionName },
    '@/features/review/keys': load('src/features/review/keys.ts', { '@/lib/parties': parties }),
    '@/lib/categoryMerges': load('src/lib/categoryMerges.ts', { './parties': parties }),
    '@/lib/settings': { getSettings: () => ({ demoCleanedAt: 'done' }), updateSettings: async () => undefined },
    './client': { db }, './mutations': mutations, './schema': schema,
  });
}
/** The review queue hook, run once against the test database. */
function queueFor({ db }) {
  const schema = load('src/db/schema.ts', { 'drizzle-orm': require('drizzle-orm'), 'drizzle-orm/sqlite-core': require('drizzle-orm/sqlite-core'), './id': { newId: require('node:crypto').randomUUID } });
  return load('src/features/review/useReviewQueue.ts', {
    'drizzle-orm': require('drizzle-orm'),
    '@/db/useLiveQuery': { useLiveQuery: (q) => ({ data: q.all(), updatedAt: new Date() }) },
    '@/db/client': { db }, '@/db/schema': schema,
    '@/features/timeline/selectors': selectors,
    '@/i18n/en': load('src/i18n/en.ts'),
    '@/lib/accounts': load('src/lib/accounts.ts', { '@/features/onboarding/parseSms': { normalizeInstitutionName } }),
    '@/lib/calendar': { monthRange: (d) => ({ start: new Date(d.getFullYear(), d.getMonth(), 1) }) },
    '@/lib/money': { formatMoney: (n) => `Rs ${n / 100}` },
    './keys': load('src/features/review/keys.ts', { '@/lib/parties': parties }),
  }).useReviewQueue(new Date());
}

test('the same rule learned on two phones becomes one, and disagreeing copies go back to a suggestion', async () => {
  const o = openDb();
  o.sqlite.exec(CATS);
  o.sqlite.exec(`INSERT INTO category_rules (id, updated_at, key, category_id, hits, overrides, last_used, dirty) VALUES
    ('a', 'x', 'mcode:FP1:out', 'food', 2, 0, '2026-12-01T00:00:00.000Z', 0),
    ('b', 'x', 'mcode:FP1:out', 'food', 4, 1, '2026-12-10T00:00:00+00:00', 0),
    ('c', 'x', 'mcode:FP2:out', 'food', 5, 0, '2026-12-01T00:00:00.000Z', 0),
    ('d', 'x', 'mcode:FP2:out', 'shop', 3, 0, '2026-12-10T00:00:00.000Z', 0)`);
  await cleanupFor(o).cleanUpAccounts();
  assert.deepEqual(plain(o.rows('SELECT id, category_id, hits, overrides, dirty FROM category_rules WHERE deleted_at IS NULL ORDER BY id')), [
    { id: 'a', category_id: 'food', hits: 4, overrides: 1, dirty: 1 },
    { id: 'c', category_id: 'shop', hits: 0, overrides: 0, dirty: 1 },
  ]);
  assert.equal(o.rows('SELECT COUNT(*) AS n FROM category_rules WHERE deleted_at IS NOT NULL AND dirty = 1')[0].n, 2);
});

test('sorting part of a split group teaches neither the payee nor a rule', async () => {
  const o = openDb();
  o.sqlite.exec(CATS);
  for (const id of ['1', '2', '3']) {
    const s = sms(id, 'NABIL', `A/C ##1234 debited by NPR ${id},000.00 for QR payment to SHYAM STORE.`);
    await o.saveSms(s.message, s.parsed);
  }
  const [first] = o.rows('SELECT id, counterparty_id, review_key FROM transactions');
  o.mutations.sortReviewBatch({ paymentIds: [first.id], partyId: first.counterparty_id, ruleKey: 'mcode:FP1:out', teach: false, choice: asFood });
  assert.equal(o.rows('SELECT default_category_id AS d FROM counterparties')[0].d, null);
  assert.equal(o.rows('SELECT COUNT(*) AS n FROM category_rules')[0].n, 0);
  await cleanupFor(o).cleanUpAccounts();
  assert.equal(o.rows('SELECT COUNT(*) AS n FROM transactions WHERE needs_review = 1')[0].n, 2);
});

test('picking a category on one unsorted payment counts as a hit or an override', async () => {
  const o = openDb();
  o.sqlite.exec(CATS);
  for (const [id, amount] of [['1', '120'], ['2', '130'], ['3', '140']]) {
    const s = sms(id, 'NABIL', `A/C ##1234 debited by NPR ${amount}.00 for QR payment.`);
    await o.saveSms(s.message, s.parsed);
  }
  const ids = o.rows('SELECT id FROM transactions ORDER BY occurred_at').map((r) => r.id);
  const rule = () => plain(o.rows('SELECT category_id, hits, overrides FROM category_rules')[0]);
  o.mutations.pickCategory(ids[0], null, 'food');
  o.mutations.pickCategory(ids[0], null, 'food');
  assert.deepEqual(rule(), { category_id: 'food', hits: 1, overrides: 0 });
  o.mutations.pickCategory(ids[1], null, 'food');
  assert.equal(rule().hits, 2);
  o.mutations.pickCategory(ids[2], null, 'shop');
  assert.deepEqual(rule(), { category_id: 'shop', hits: 1, overrides: 1 });
});

test('a "Paid back" batch is capped at what is owed, in both directions', async () => {
  const o = openDb();
  o.sqlite.exec(CATS);
  o.sqlite.exec("INSERT INTO counterparties (id, name, kind, updated_at) VALUES ('ram', 'Ram', 'person', 'x')");
  o.sqlite.exec(`INSERT INTO transactions (id, direction, amount, occurred_at, counterparty_id, source, needs_review, updated_at) VALUES
    ('in1', 'in', 500000, '2026-12-01T00:00:00.000Z', 'ram', 'sms', 1, 'x'), ('in2', 'in', 300000, '2026-12-02T00:00:00.000Z', 'ram', 'sms', 1, 'x'),
    ('out1', 'out', 400000, '2026-12-03T00:00:00.000Z', 'ram', 'sms', 1, 'x')`);
  const balance = () => o.rows('SELECT COALESCE(SUM(amount), 0) AS n FROM ledger_entries WHERE deleted_at IS NULL')[0].n;
  const paidBack = (paymentIds) => o.mutations.sortReviewBatch({ paymentIds, partyId: 'ram', choice: { kind: 'person', action: 'repaid', label: 'Paid back' } });
  o.mutations.undoReviewBatch(paidBack(['in1', 'in2']));
  assert.equal(balance(), 0);
  // Ram owes 6,000 and sends 8,000: the debt ends at zero.
  o.sqlite.exec("INSERT INTO ledger_entries (id, counterparty_id, amount, kind, occurred_at, updated_at) VALUES ('l1', 'ram', 600000, 'lent', 'x', 'x')");
  paidBack(['in1', 'in2']);
  assert.equal(balance(), 0);
  // You owe Ram 1,000 and pay back 4,000.
  o.sqlite.exec("INSERT INTO ledger_entries (id, counterparty_id, amount, kind, occurred_at, updated_at) VALUES ('l2', 'ram', -100000, 'borrowed', 'x', 'x')");
  paidBack(['out1']);
  assert.equal(balance(), 0);
  assert.equal(o.rows("SELECT category_id FROM transactions WHERE id = 'out1'")[0].category_id, 'paid');
});

test('groups are ordered by this month, then by money, not by count twice', () => {
  const keys = load('src/features/review/keys.ts', { '@/lib/parties': parties });
  const g = (name, count, totalAmount, latestAt) => ({ name, count, totalAmount, latestAt });
  const list = [g('old', 1, 9000000, '2026-11-01T00:00:00Z'), g('momo', 40, 400000, '2026-12-10T00:00:00Z'), g('rent', 1, 1800000, '2026-12-02T00:00:00Z')];
  list.sort((a, b) => keys.compareReviewGroups(a, b, Date.parse('2026-12-01T00:00:00Z')));
  assert.deepEqual(list.map((x) => x.name), ['rent', 'momo', 'old']);
});

test('a TID is not a merchant code: it can be the transaction ID, new on every payment', () => {
  assert.equal(parseSms('NABIL', 'A/C ##1234 debited by NPR 900.00 for QR payment. TID: 998877665.').merchantCode, null);
  assert.equal(parseSms('NABIL', 'A/C ##1234 debited by NPR 900.00 for POS purchase. Terminal ID: 40012233.').merchantCode, '40012233');
});

test('the queue counts every old payment, hides nothing that is waiting, and sends unguessed singles to row review', () => {
  const o = openDb();
  const at = (days) => new Date(Date.now() - days * 86_400_000).toISOString();
  o.sqlite.exec(CATS);
  o.sqlite.exec("INSERT INTO category_rules (id, updated_at, key, category_id, hits) VALUES ('r', 'x', 'mcode:FP1:out', 'food', 3)");
  o.sqlite.exec("INSERT INTO counterparties (id, name, kind, updated_at) VALUES ('p', 'Zyx Qwerty', 'other', 'x')");
  o.sqlite.exec(`INSERT INTO transactions (id, direction, amount, occurred_at, counterparty_id, merchant_code, review_key, category_id, source, needs_review, updated_at) VALUES
    ('t1', 'out', 20000, '${at(60)}', NULL, 'FP1', 'mcode:FP1:out', NULL, 'sms', 1, 'x'),
    ('t2', 'out', 20000, '${at(45)}', NULL, 'FP1', 'mcode:FP1:out', NULL, 'sms', 1, 'x'),
    ('t3', 'out', 20000, '${at(2)}',  NULL, 'FP1', 'mcode:FP1:out', NULL, 'sms', 1, 'x'),
    ('t4', 'out', 90000, '${at(1)}',  'p',  NULL,  'party:p:out',   NULL, 'sms', 1, 'x'),
    ('t5', 'out', 90000, '${at(1)}',  NULL, NULL,  'band:a:out:any:300to2000', 'food', 'sms', 1, 'x')`);
  const queue = queueFor(o);
  assert.equal(queue.olderCount, 2);
  assert.equal(queue.totalPayments, queue.groups.reduce((n, g) => n + g.count, 0));
  assert.deepEqual(plain(queue.lowGroups.map((g) => g.paymentIds)), [['t4']]);
  assert.equal(o.mutations.leaveOlderUnsorted(new Date(Date.now() - 30 * 86_400_000)).count, queue.olderCount);
});

test('merging accounts and categories carries their rules along', async () => {
  const o = openDb();
  o.sqlite.exec("INSERT INTO accounts (id, name, kind, institution, updated_at) VALUES ('old', 'Nabil Bank', 'bank', 'N1', 'x'), ('new', 'Nabil', 'bank', 'N2', 'x')");
  o.sqlite.exec("INSERT INTO categories (id, name, direction, updated_at) VALUES ('f1', 'Food', 'out', 'x'), ('f2', 'food', 'out', 'x')");
  o.sqlite.exec("INSERT INTO category_rules (id, updated_at, key, category_id, hits) VALUES ('r', 'x', 'band:old:out:qr:under300', 'f2', 3)");
  o.sqlite.exec("INSERT INTO transactions (id, account_id, direction, amount, occurred_at, review_key, category_id, source, needs_review, updated_at) VALUES ('t', 'old', 'out', 100, 'x', 'band:old:out:qr:under300', NULL, 'sms', 1, 'x'), ('u', 'new', 'out', 100, 'x', NULL, 'f1', 'sms', 0, 'x')");
  o.mutations.mergeAccounts('old', 'new');
  assert.equal(o.rows('SELECT key FROM category_rules')[0].key, 'band:new:out:qr:under300');
  assert.equal(o.rows("SELECT review_key FROM transactions WHERE id = 't'")[0].review_key, 'band:new:out:qr:under300');
  await cleanupFor(o).cleanUpAccounts();
  assert.equal(o.rows('SELECT category_id FROM category_rules')[0].category_id, 'f1');
});

test('a trusted payee default beats the category guessed from the SMS', async () => {
  const o = openDb();
  o.sqlite.exec(CATS);
  o.sqlite.exec("INSERT INTO counterparties (id, name, kind, default_category_id, updated_at) VALUES ('p', 'Shyam', 'merchant', 'food', 'x')");
  o.sqlite.exec("INSERT INTO transactions (id, direction, amount, occurred_at, counterparty_id, category_id, source, needs_review, updated_at) VALUES ('t', 'out', 100, 'x', 'p', 'shop', 'sms', 1, 'x')");
  await cleanupFor(o).cleanUpAccounts();
  assert.deepEqual(plain(o.rows('SELECT category_id, needs_review FROM transactions')[0]), { category_id: 'food', needs_review: 0 });
});

test('review metrics skip imported SMS, and undoing a batch counts every payment in it', async () => {
  const o = openDb();
  o.sqlite.exec(CATS);
  o.reviewMetrics.recordSmsMetric(true, Date.now() - 40 * 86_400_000);
  o.reviewMetrics.recordSmsMetric(false, Date.now());
  assert.equal(o.reviewMetrics.readReviewMetrics().smsTotal, 1);
  for (const id of ['1', '2']) {
    const s = sms(id, 'NABIL', `A/C ##1234 debited by NPR 1${id}0.00 for QR payment.`);
    await o.saveSms(s.message, s.parsed);
  }
  const list = o.rows('SELECT id, review_key FROM transactions');
  const snap = o.mutations.sortReviewBatch({ paymentIds: list.map((r) => r.id), ruleKey: list[0].review_key, choice: asFood });
  o.mutations.undoReviewBatch(snap);
  assert.equal(o.reviewMetrics.readReviewMetrics().overridesTotal, 2);
  assert.deepEqual(plain(o.rows('SELECT category_id, hits FROM category_rules')[0]), { category_id: null, hits: 0 });
});

test('a burst of row changes re-runs each live query once', async () => {
  const listeners = new Set();
  const cleanups = [];
  let draws = 0;
  const { sqliteTable, text } = require('drizzle-orm/sqlite-core');
  const js = ts.transpileModule(fs.readFileSync('src/db/useLiveQuery.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mocks = {
    'expo-sqlite': { addDatabaseChangeListener: (fn) => { listeners.add(fn); return { remove: () => listeners.delete(fn) }; } },
    'drizzle-orm/sqlite-core': require('drizzle-orm/sqlite-core'),
    react: { useMemo: (make) => make(), useSyncExternalStore: (subscribe, get) => { cleanups.push(subscribe(() => { draws += 1; })); return get(); } },
  };
  const exports = {};
  vm.runInNewContext(js, { exports, require: (name) => mocks[name], Date, Set, Promise, setTimeout, clearTimeout });
  const query = (name) => {
    const q = { runs: 0, config: { table: sqliteTable(name, { id: text('id') }) }, then(done) { q.runs += 1; done([]); } };
    return q;
  };
  const payments = query('transactions');
  const people = query('counterparties');
  exports.useLiveQuery(payments);
  exports.useLiveQuery(people);
  const settle = () => new Promise((resolve) => setTimeout(resolve, 120));
  await settle();
  assert.equal(payments.runs, 1);
  for (let i = 0; i < 208; i += 1) for (const fn of listeners) fn({ tableName: 'transactions' });
  await settle();
  assert.equal(payments.runs, 2);
  assert.equal(people.runs, 1);
  for (const fn of listeners) fn({ tableName: 'transactions' });
  await settle();
  assert.equal(payments.runs, 3);
  // The rows came back the same each time, so each query was drawn once.
  assert.equal(draws, 2);
  for (const stop of cleanups) stop();
  assert.equal(listeners.size, 0);
});

test('a sort card only highlights a category something supports, never one guessed from the amount', () => {
  const o = openDb();
  o.sqlite.exec(CATS);
  o.sqlite.exec("INSERT INTO accounts (id, name, kind, institution, updated_at) VALUES ('a', 'Nabil', 'bank', 'N1', 'x')");
  o.sqlite.exec("INSERT INTO category_rules (id, updated_at, key, category_id, hits) VALUES ('r', 'x', 'mcode:FP1:out', 'shop', 1)");
  o.sqlite.exec("INSERT INTO counterparties (id, name, kind, updated_at) VALUES ('cafe', 'Himalayan Java Cafe', 'merchant', 'x'), ('zyx', 'Zyx Qwerty', 'other', 'x')");
  const add = (id, key, { party = null, code = null, category = null } = {}) => o.sqlite.prepare(
    "INSERT INTO transactions (id, account_id, direction, amount, occurred_at, counterparty_id, merchant_code, review_key, category_id, source, needs_review, updated_at) VALUES (?, 'a', 'out', 20000, '2026-12-01T00:00:00.000Z', ?, ?, ?, ?, 'sms', 1, 'x')",
  ).run(id, party, code, key, category);
  add('b1', 'plain'); add('b2', 'plain');
  add('s1', 'stray', { category: 'food' }); add('s2', 'stray'); add('s3', 'stray');
  add('h1', 'hinted', { category: 'shop' }); add('h2', 'hinted', { category: 'shop' }); add('h3', 'hinted');
  add('m1', 'mixed', { category: 'shop' }); add('m2', 'mixed', { category: 'food' });
  add('c1', 'mcode:FP1:out', { code: 'FP1' });
  add('p1', 'party:cafe:out', { party: 'cafe' });
  add('z1', 'party:zyx:out', { party: 'zyx' }); add('z2', 'party:zyx:out', { party: 'zyx' });
  const groups = new Map(queueFor(o).groups.map((g) => [g.key, g]));
  const suggested = (key) => groups.get(key).suggested?.id ?? null;
  assert.equal(suggested('plain'), null);
  assert.equal(suggested('stray'), null);
  assert.equal(suggested('mixed'), null);
  assert.equal(suggested('party:zyx:out'), null);
  assert.equal(suggested('hinted'), 'shop');
  assert.equal(suggested('mcode:FP1:out'), 'shop');
  assert.equal(suggested('party:cafe:out'), 'food');
  // Without a suggestion the choices are still there, as plain chips.
  assert.equal(groups.get('plain').alternatives[0].id, 'food');
  assert.equal(groups.get('plain').title, 'Under Rs 300 from Nabil');
});

test('sort cards list the newest payments first', () => {
  const keys = load('src/features/review/keys.ts', { '@/lib/parties': parties });
  const rows = ['2026-12-01T00:00:00.000Z', '2026-12-09T00:00:00.000Z', '2026-12-05T00:00:00.000Z'].map((occurredAt) => ({ occurredAt }));
  assert.deepEqual(plain(keys.newestFirst(rows).map((r) => r.occurredAt.slice(8, 10))), ['09', '05', '01']);
  assert.equal(rows[0].occurredAt.slice(8, 10), '01');
});

test('naming a batch is one step, and Undo puts every payment back', () => {
  const o = openDb();
  o.sqlite.exec("INSERT INTO counterparties (id, name, kind, updated_at) VALUES ('old', 'Momo Hut', 'merchant', 'x')");
  o.sqlite.exec(`INSERT INTO transactions (id, direction, amount, occurred_at, review_key, source, needs_review, updated_at) VALUES
    ('a', 'out', 10000, 'x', 'band:n:out:any:under300', 'sms', 1, 'x'), ('b', 'out', 12000, 'x', 'band:n:out:any:under300', 'sms', 1, 'x'),
    ('c', 'out', 13000, 'x', 'band:n:out:any:under300', 'sms', 1, 'x')`);
  const state = () => plain(o.rows('SELECT id, counterparty_id, review_key, needs_review FROM transactions ORDER BY id'));
  const live = () => o.rows('SELECT id FROM counterparties WHERE deleted_at IS NULL').length;
  const before = state();
  assert.equal(o.mutations.nameReviewBatch(['a'], '   '), null);

  const snap = o.mutations.nameReviewBatch(['a', 'b'], ' Java  Cafe ');
  assert.equal(snap.count, 2);
  assert.equal(snap.targetLabel, 'Java Cafe');
  const [a, b, c] = state();
  assert.equal(a.counterparty_id, b.counterparty_id);
  assert.equal(a.review_key, `party:${a.counterparty_id}:out`);
  assert.equal(a.needs_review, 1);
  assert.equal(c.counterparty_id, null);
  o.mutations.undoReviewBatch(snap);
  assert.deepEqual(state(), before);
  assert.equal(live(), 1);

  // A name you already have is reused, and Undo leaves that payee alone.
  const again = o.mutations.nameReviewBatch(['c'], 'momo hut');
  assert.equal(state()[2].counterparty_id, 'old');
  o.mutations.undoReviewBatch(again);
  assert.deepEqual(state(), before);
  assert.equal(live(), 1);
});

test('the week chart only collapses when nothing at all happened that week', () => {
  const dayKey = (d) => d.toISOString().slice(0, 10);
  const month = load('src/features/month/selectors.ts', {
    '@/lib/calendar': { dayKey, addDays: (d, n) => new Date(d.getTime() + n * 86400000), startOfWeek: () => new Date('2026-12-13T00:00:00.000Z') },
    '@/features/timeline/selectors': { isSpending: (r) => r.direction === 'out' },
  });
  const now = new Date('2026-12-15T09:00:00.000Z');
  const has = (rows) => month.hasPayments(rows, month.weekSpending(rows, now));
  assert.equal(has([]), false);
  assert.equal(has([row('1', '2026-12-12T10:00:00.000Z', 'out', 500)]), false);
  assert.equal(has([row('1', '2026-12-14T10:00:00.000Z', 'in', 500)]), true);
  assert.equal(has([row('1', '2026-12-13T10:00:00.000Z', 'out', 500)]), true);
});

// Month card: day line, average and change (src/features/timeline/pace.ts).
test('the month card: per day, average and the same point last month', () => {
  const pad = (n) => String(n).padStart(2, '0');
  const pace = load('src/features/timeline/pace.ts', {
    '@/lib/calendar': {
      dayKey: (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      addDays: (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n),
    },
    './selectors': selectors,
  });
  const at = (m, d, h = 10) => new Date(2026, m - 1, d, h).toISOString();
  const month = (m) => ({ start: new Date(2026, m - 1, 1), end: new Date(2026, m, 1) });
  const now = new Date(2026, 11, 4, 12);
  const rows = [
    row('1', at(12, 1), 'out', 1000), row('2', at(12, 4), 'out', 501), row('3', at(12, 4), 'in', 9000),
    row('4', at(12, 3), 'out', 700, { excluded: true }),
    row('5', at(11, 2), 'out', 2000), row('6', at(11, 4, 11), 'out', 100),
    // After this time of day last month: not reached yet.
    row('7', at(11, 4, 13), 'out', 5000), row('8', at(11, 20), 'out', 5000),
  ];
  const current = pace.monthPace(rows, month(12), month(11), now);
  assert.deepEqual([...current.days.map((d) => d.spent)], [1000, 0, 0, 501]);
  assert.equal(current.totalDays, 31);
  assert.equal(current.average, 375);
  assert.equal(Number.isInteger(current.average), true);
  // Nothing before November: last month may be half recorded, so no comparison.
  assert.equal(current.change, null);
  const longer = [...rows, row('9', at(10, 30), 'out', 1)];
  assert.equal(pace.monthPace(longer, month(12), month(11), now).change, 1501 - 2100);
  // An older month is whole against whole.
  const older = pace.monthPace([...longer, row('10', at(9, 30), 'out', 1)], month(11), month(10), now);
  assert.equal(older.days.length, 30);
  assert.equal(older.change, 12100 - 1);
  // March 31 against a February of 28 days stops at February's end.
  const march = pace.monthPace([row('a', at(1, 5), 'out', 1), row('b', at(2, 28, 23), 'out', 40), row('c', at(3, 1), 'out', 90)],
    month(3), month(2), new Date(2026, 2, 31, 12));
  assert.equal(march.change, 50);
  assert.equal(pace.dayAt(0, 300, 31, 15), 0);
  assert.equal(pace.dayAt(100, 300, 31, 15), 10);
  assert.equal(pace.dayAt(290, 300, 31, 15), 14);
  assert.equal(pace.dayAt(-20, 300, 31, 15), 0);
});

// Safe to spend today (src/features/timeline/safeToSpend.ts).
test('safe to spend: a fixed share for today, calm states past it, capped by what you have', () => {
  const { safeToSpend, roundLimit, limitSuggestions } = load('src/features/timeline/safeToSpend.ts');
  const base = { limit: 4000000, spent: 2725000, spentToday: 0, daysLeft: 15, totalDays: 30, available: null, major: 100 };
  const morning = safeToSpend(base);
  assert.equal(morning.status, 'ok');
  assert.equal(morning.amount, 85000);
  // Spending moves today's number by exactly that much, and the share itself stays.
  const noon = safeToSpend({ ...base, spent: 2725000 + 30050, spentToday: 30050 });
  assert.equal(noon.perDay, 85000);
  assert.equal(noon.amount, 85000 - 30050);
  const used = safeToSpend({ ...base, spent: 2725000 + 100000, spentToday: 100000 });
  assert.equal(used.status, 'used');
  assert.equal(used.amount, 0);
  assert.equal(used.tomorrow, 83900);
  const over = safeToSpend({ ...base, spent: 4100000, spentToday: 50000 });
  assert.equal(over.status, 'reached');
  assert.equal(over.over, 100000);
  assert.equal(safeToSpend({ ...base, spent: 4000000 }).over, 0);
  // Last day with a lot left: a normal day, never "spend it all".
  const last = safeToSpend({ ...base, daysLeft: 1 });
  assert.equal(last.amount, 133300);
  assert.equal(last.toSpare, 1275000 - 133300);
  assert.equal(morning.toSpare, 0);
  // Past today's share on the last day, but within the limit: not "limit reached".
  assert.equal(safeToSpend({ ...base, daysLeft: 1, spent: 2725000 + 200000, spentToday: 200000 }).status, 'used');
  assert.equal(last.tomorrow, 0);
  const poor = safeToSpend({ ...base, available: 20000 });
  assert.equal(poor.amount, 20000);
  assert.equal(poor.cappedByBalance, true);
  // No minor units (JPY).
  assert.equal(safeToSpend({ ...base, limit: 1000, spent: 0, daysLeft: 3, totalDays: 3, major: 1 }).amount, 333);
  assert.equal(roundLimit(4321800, 100), 4400000);
  assert.equal(roundLimit(4400000, 100), 4400000);
  assert.equal(roundLimit(700, 100), 700);
  const ask = { lastMonthSpent: 4321800, average: 100000, daysSoFar: 10, totalDays: 30, major: 100 };
  assert.deepEqual([...limitSuggestions(ask).map((x) => x.amount)], [4400000, 3900000]);
  assert.deepEqual([...limitSuggestions({ ...ask, lastMonthSpent: null }).map((x) => x.kind)], ['pace']);
  assert.equal(limitSuggestions({ ...ask, lastMonthSpent: null, daysSoFar: 3 }).length, 0);
});
test('the bell never calls the whole backlog today\'s payments', () => {
  const texts = [0, 1, 2, 3].map((d) => reminder.reminderLine(day({ needsLook: 40, paymentsToday: 2 }), d, rs).text);
  for (const line of texts) assert.equal(/40 payments today/.test(line), false, line);
  assert.ok(texts.includes('2 payments today. 40 in total need a name.'));
  // Nothing spent is said in your currency, not always in Rs.
  assert.equal(reminder.reminderLine(day({ spentToday: 0, paymentsToday: 0 }), 0, (n) => `$${n}`).title, '$0 spent today');
});
test('a transfer that cost a small bank fee is still one move; a bigger or later gap is not', () => {
  const pair = (out, into, minute = 1) =>
    findTransfers([txn('1', 0, 'out', out), txn('2', minute, 'in', into, { accountId: 'nic' })], [], '', { all: false, maxFee: 1500 });
  assert.deepEqual(plain(pair(321000, 320000).map((f) => [f.id, f.accountId, f.toAccountId])), [['1', 'nabil', null], ['2', null, 'nic']]);
  assert.equal(pair(322000, 320000).length, 0);
  assert.equal(pair(320000, 321000).length, 0);
  assert.equal(pair(321000, 320000, 10).length, 0);
  assert.equal(pair(11000, 10000).length, 0);
  // An exact partner wins over one that needs a fee to fit.
  const exact = findTransfers([txn('1', 0, 'out', 321000), txn('2', 0, 'in', 320000, { accountId: 'nic' }), txn('3', 2, 'in', 321000, { accountId: 'nic' })], [], '', { all: false, maxFee: 1500 });
  assert.deepEqual(plain(exact.map((f) => f.id)), ['1', '3']);
});
const lendingCategories = "INSERT INTO categories (id, name, direction, excluded_from_spending, updated_at) VALUES ('lend', 'Lending', 'out', 1, 'x'), ('back', 'Repayment received', 'in', 1, 'x')";
test('correcting a payment moves what was lent with it, and delete can be undone exactly', async () => {
  const { saveSms, mutations, rows, sqlite } = openDb();
  sqlite.exec(lendingCategories);
  const out = sms('1', 'NABIL', 'A/C ##4821 debited by NPR 2,000.00 for fund transfer to RAM THAPA.');
  await saveSms(out.message, out.parsed);
  const [{ id }] = rows('SELECT id FROM transactions');
  mutations.setLent(id, true);
  mutations.setLent(id, false);
  mutations.setLent(id, true);
  mutations.correctPayment(id, { amount: 150000, occurred_at: '2026-10-01T04:00:00.000Z' });
  const live = () => rows('SELECT * FROM ledger_entries WHERE deleted_at IS NULL');
  assert.deepEqual([live()[0].amount, live()[0].occurred_at], [150000, '2026-10-01T04:00:00.000Z']);
  assert.equal(rows('SELECT amount FROM transactions')[0].amount, 150000);
  mutations.correctPayment(id, { amount: 0 });
  mutations.correctPayment(id, { amount: 10.5 });
  assert.equal(rows('SELECT amount FROM transactions')[0].amount, 150000);
  await new Promise((resolve) => setTimeout(resolve, 5));
  // The entry switched off earlier stays off after an undo.
  const at = mutations.deleteTransaction(id);
  assert.equal(live().length, 0);
  mutations.restoreTransaction(id, at);
  assert.equal(live().length, 1);
  assert.equal(rows('SELECT deleted_at FROM transactions')[0].deleted_at, null);
});
test('a corrected repayment never goes past what was owed', async () => {
  const { saveSms, mutations, rows, sqlite } = openDb();
  sqlite.exec(lendingCategories);
  const out = sms('1', 'NABIL', 'A/C ##4821 debited by NPR 2,000.00 for fund transfer to RAM THAPA.');
  await saveSms(out.message, out.parsed);
  mutations.setLent(rows('SELECT id FROM transactions')[0].id, true);
  const back = sms('2', 'NABIL', 'A/C ##4821 credited by NPR 500.00 by RAM THAPA.');
  await saveSms({ ...back.message, timestamp: back.message.timestamp + 3_600_000 }, back.parsed);
  const incoming = rows("SELECT id FROM transactions WHERE direction = 'in'")[0].id;
  mutations.setRepaid(incoming, true);
  const repaid = () => rows("SELECT amount FROM ledger_entries WHERE kind = 'repayment' AND deleted_at IS NULL")[0].amount;
  assert.equal(repaid(), -50000);
  mutations.correctPayment(incoming, { amount: 120000 });
  assert.equal(repaid(), -120000);
  mutations.correctPayment(incoming, { amount: 900000 });
  assert.equal(repaid(), -200000);
});
test('switching a transfer off puts money that came in back as money in', async () => {
  const { saveSms, mutations, rows } = openDb();
  const back = sms('2', 'NABIL', 'A/C ##4821 credited by NPR 500.00 by RAM THAPA.');
  await saveSms(back.message, back.parsed);
  const [before] = rows('SELECT * FROM transactions');
  mutations.updateTransaction(before.id, { direction: 'transfer', account_id: null, to_account_id: before.account_id });
  mutations.setTransfer(before.id, false);
  const [after] = rows('SELECT * FROM transactions');
  assert.deepEqual([after.direction, after.account_id, after.to_account_id], ['in', before.account_id, null]);
});
test('a live query also runs again when a joined table changes', async () => {
  const listeners = new Set();
  const leave = [];
  const { sqliteTable, text } = require('drizzle-orm/sqlite-core');
  const js = ts.transpileModule(fs.readFileSync('src/db/useLiveQuery.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mocks = {
    'expo-sqlite': { addDatabaseChangeListener: (fn) => { listeners.add(fn); return { remove: () => listeners.delete(fn) }; } },
    'drizzle-orm/sqlite-core': require('drizzle-orm/sqlite-core'),
    react: { useMemo: (make) => make(), useSyncExternalStore: (subscribe, get) => { leave.push(subscribe(() => {})); return get(); } },
  };
  const exports = {};
  vm.runInNewContext(js, { exports, require: (name) => mocks[name], Date, Set, Promise, setTimeout, clearTimeout });
  const { drizzle } = require('drizzle-orm/sqlite-proxy');
  const { eq } = require('drizzle-orm');
  const payments = sqliteTable('transactions', { id: text('id'), party: text('party') });
  const parties = sqliteTable('counterparties', { id: text('id') });
  let runs = 0;
  const db = drizzle(async () => { runs += 1; return { rows: [] }; });
  const query = db.select().from(payments).leftJoin(parties, eq(payments.party, parties.id));
  exports.useLiveQuery(query);
  const settle = () => new Promise((resolve) => setTimeout(resolve, 120));
  await settle();
  for (const fn of listeners) fn({ tableName: 'counterparties' });
  await settle();
  assert.equal(runs, 2);
  for (const fn of listeners) fn({ tableName: 'accounts' });
  await settle();
  assert.equal(runs, 2);
  // A second screen showing the same query gets the rows already read, not a loading state.
  assert.notEqual(exports.useLiveQuery(query).updatedAt, undefined);
  await settle();
  assert.equal(runs, 2);
  // Once nobody shows it, it stops listening and starts fresh next time.
  leave.splice(0).forEach((stop) => stop());
  assert.equal(listeners.size, 0);
  assert.equal(exports.useLiveQuery(query).updatedAt, undefined);
  leave.splice(0).forEach((stop) => stop());
});
test('every setting that is saved is read back', async () => {
  let loaded;
  const { loadSettings } = load('src/db/settings.ts', {
    '@/lib/settings': { defaultSettings: () => ({ monthlyLimit: 0 }), hydrateSettings: (stored) => { loaded = stored; } },
    './schema': { settings: {} },
  });
  await loadSettings({ select: () => ({ from: async () => [{ key: 'monthlyLimit', value: 4000000 }, { key: 'sync_owner', value: 'x' }] }) });
  assert.deepEqual(plain(loaded), { monthlyLimit: 4000000 });
});

// A card loaded from your own account and paid in USD (src/features/onboarding/cards.ts, cardRate.ts).
// Global IME's wording; numbers, IDs and names made up.
const LOAD_OUT = (rs, id) => `Withdrawn Rs ${rs} From A/C:###4455 To A/C:###8822 with Remarks:MOS//Digital and Electronics charge:0\nTxn ID:${id}`;
const LOAD_IN = (rs, id) => `Deposited ${rs} from A/C:###4455 on 12/16/2026, 5:22:04 PM.\nTX ID: ${id}`;
const USD = (usd, shop = 'Openai* Chatgpt Subscr +1') => `Dear user, Your account ##8822 is debited by USD ${usd} on 2026-12-16 17:23:15 by from:POS/${shop} `;
const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 16, 11, 0);
function cardScan(o, currency = 'NPR') {
  const settings = { currency, currencySource: 'you', onboarded: true, smsScannedAt: 1, smsImportedAt: 'x' };
  const shared = { '@/lib/settings': { getSettings: () => settings, updateSettings: async (p) => Object.assign(settings, p) } };
  const cards = load('src/features/onboarding/cards.ts', {
    ...shared, 'drizzle-orm': require('drizzle-orm'), '@/db/client': { db: o.db }, '@/db/schema': o.schema,
    '@/lib/accountNumbers': load('src/lib/accountNumbers.ts', { './parties': parties }),
    './cardRate': load('src/features/onboarding/cardRate.ts'), './saveSms': o.saveModule,
  });
  let inbox = [];
  const scan = load('src/features/onboarding/scan.ts', {
    ...shared, '@/lib/captureAccess': { checkSms: async () => 'granted' },
    '@/lib/smsReader': { smsReaderAvailable: true, readSmsPage: async (start, end, after) => (after === '0' ? inbox : []) },
    './cards': cards, './parseSms': { classifySms, depositedReference }, './saveSms': o.saveModule,
  });
  const messages = (list) => list.map(([minute, body], i) => ({ id: String(i + 1), sender: 'GBIME_ALERT', body, timestamp: T0 + minute * MIN }));
  return {
    alerts: (list) => scan.saveAlerts(messages(list)),
    inbox: (list) => { inbox = messages(list); return scan.rescanAll(T0 + 86_400_000); },
  };
}
const live = (o) => o.rows(`SELECT t.direction, t.amount, t.note, t.needs_review AS review, f.last4 AS "from", x.last4 AS "to", c.name AS party
  FROM transactions t LEFT JOIN accounts f ON f.id = t.account_id LEFT JOIN accounts x ON x.id = t.to_account_id
  LEFT JOIN counterparties c ON c.id = t.counterparty_id WHERE t.deleted_at IS NULL ORDER BY t.occurred_at, t.id`).map((r) => ({ ...r }));

test('a credit by CIPS is money in, and a load names the account it went to', () => {
  const credit = parseSms('GBIME_ALERT', 'Dear user, Your account ##4455 is credited by NPR 3000 on 2026-12-16 17:16:34 by:CIPS/SITA GURUNG - TEST/NABIL');
  assert.equal(credit.amount, 300000);
  assert.equal(credit.direction, 'in');
  assert.equal(credit.last4, '4455');
  const out = parseSms('GBIME_ALERT', LOAD_OUT('2,951.00', 'AB12CD34EF5'));
  assert.equal(out.last4, '4455');
  assert.equal(out.toLast4, '8822');
  assert.equal(depositedReference(LOAD_IN('2,951.00', 'AB12CD34EF5')), out.reference);
  assert.equal(parseSms('NABIL', base).toLast4, null);
});
test('a USD card payment keeps its amount and shop', () => {
  const read = (...args) => classifySms('GBIME_ALERT', USD(...args)).charge;
  assert.deepEqual({ ...read('20') }, { institution: 'Global IME', last4: '8822', currency: 'USD', amount: 2000, party: 'OpenAI ChatGPT', category: 'Digital subscriptions' });
  assert.equal(read('19.990000000000002', 'Google Google*One 01m 650').amount, 1999);
  assert.equal(read('15', 'Higgsfield Inc. +14088370').party, 'Higgsfield Inc.');
  assert.equal(classifySms('GBIME_ALERT', 'Dear user, Your account ##8822 is credited by USD 0.86 on 2026-11-23 12:20:59 by REV45_25').charge, undefined);
});
test('subscriptions are filed as Digital subscriptions', () => {
  const read = (...args) => classifySms('GBIME_ALERT', USD(...args)).charge;
  assert.equal(read('20', 'Claude.ai Subscription +14').category, 'Digital subscriptions');
  assert.equal(read('9', 'Figma Monthly Subscr +1').category, 'Digital subscriptions');
  assert.equal(read('15', 'Higgsfield Inc. +14088370').category, null);
  assert.equal(read('5', 'FACEBK *ADS 650').category, null);
  const cat = (body) => parseSms('NABIL', body).category;
  assert.equal(cat('A/C ##4821 debited by NPR 1,499.00 for NETFLIX.COM.'), 'Digital subscriptions');
  assert.equal(cat('A/C ##4821 debited by NPR 800.00 at QFX CINEMAS for movie.'), 'Entertainment');
});
test('a full scan: money in, one transfer to your card, and the USD payment as the spending', async () => {
  const o = openDb();
  const list = [
    [0, 'Dear user, Your account ##4455 is credited by NPR 3000 on 2026-12-16 17:16:34 by:CIPS/SITA GURUNG - TEST/NABIL'],
    [1, 'Your One Time Password (OTP) for making an online payment of 20.00 USD is 123456'],
    [4, LOAD_IN('2,951.00', 'AB12CD34EF5')], [4, LOAD_OUT('2,951.00', 'AB12CD34EF5')], [6, USD('20')],
  ];
  const scan = cardScan(o);
  await scan.inbox(list);
  const expected = [
    { direction: 'in', amount: 300000, note: null, review: 1, from: '4455', to: null, party: null },
    { direction: 'transfer', amount: 295100, note: null, review: 0, from: '4455', to: '8822', party: null },
    { direction: 'out', amount: 295100, note: 'USD 20.00', review: 1, from: '8822', to: null, party: 'OpenAI ChatGPT' },
  ];
  assert.deepEqual(live(o), expected);
  await scan.inbox(list);
  assert.deepEqual(live(o), expected);
  // Deleted stays deleted.
  o.sqlite.exec("UPDATE transactions SET deleted_at = 'x' WHERE note IS NOT NULL");
  await scan.inbox(list);
  assert.equal(live(o).length, 2);
});
test('an import corrects loads you already sorted; a normal scan leaves them', async () => {
  const o = openDb();
  const scan = cardScan(o);
  await scan.alerts([[4, LOAD_OUT('2,951.00', 'AB12CD34EF5')]]);
  assert.equal(live(o)[0].direction, 'out');
  o.sqlite.exec('UPDATE transactions SET needs_review = 0');
  await scan.alerts([[4, LOAD_OUT('2,951.00', 'AB12CD34EF5')], [6, USD('20')]]);
  assert.deepEqual(live(o).map((r) => r.direction), ['out']);
  await scan.inbox([[4, LOAD_OUT('2,951.00', 'AB12CD34EF5')], [6, USD('20')]]);
  assert.deepEqual(live(o).map((r) => r.direction), ['transfer', 'out']);
});
test('paying someone else at the same bank stays spending', async () => {
  const o = openDb();
  await cardScan(o).inbox([[4, LOAD_OUT('2,951.00', 'AB12CD34EF5')], [5, LOAD_IN('2,951.00', 'ZZ99ZZ99ZZ9')]]);
  assert.deepEqual(live(o).map((r) => r.direction), ['out']);
});
test('a USD payment with no load to go by, or in another app currency, stays skipped', async () => {
  const o = openDb();
  await cardScan(o).inbox([[6, USD('20')]]);
  assert.equal(live(o).length, 0);
  const dollars = openDb();
  await cardScan(dollars, 'USD').inbox([[4, LOAD_OUT('2,951.00', 'AB12CD34EF5')], [6, USD('20')]]);
  assert.equal(live(dollars).length, 0);
});
test('rupees for a card payment: its own load, or the usual rate when the load was for something else', () => {
  const { rupeesFor } = load('src/features/onboarding/cardRate.ts');
  const hour = 3_600_000;
  const loads = [{ at: 0, amount: 290000 }, { at: 100 * hour, amount: 300000 }, { at: 200 * hour, amount: 1200000 }];
  const charges = [{ at: hour, amount: 2000 }, { at: 101 * hour, amount: 2000 }, { at: 201 * hour, amount: 2000 }, { at: 202 * hour, amount: 1000 }];
  assert.deepEqual({ ...rupeesFor(charges[1], loads, charges) }, { amount: 300000, estimated: false });
  assert.deepEqual({ ...rupeesFor(charges[2], loads, charges) }, { amount: 300000, estimated: true });
  assert.deepEqual({ ...rupeesFor(charges[3], loads, charges) }, { amount: 150000, estimated: true });
  assert.equal(rupeesFor(charges[0], [], charges), null);
});
test('one SMS saved by two installs becomes one payment, the same one on every phone', async () => {
  const o = openDb();
  o.sqlite.exec("INSERT INTO accounts (id, name, kind, institution, last4, updated_at) VALUES ('g', 'Global IME', 'bank', 'Global IME', '4455', 'x'), ('c', 'Global IME', 'bank', 'Global IME', '8822', 'x')");
  const add = (id, at, extra = {}) => o.sqlite.prepare('INSERT INTO transactions (id, account_id, to_account_id, direction, amount, occurred_at, source, source_key, updated_at) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(id, 'g', extra.to ?? null, extra.direction ?? 'out', 295100, at, extra.source ?? 'sms', id, 'x');
  add('a', '2026-12-16T11:37:07.122+00:00');
  add('b', '2026-12-16T11:37:07.122Z', { direction: 'transfer', to: 'c' });
  add('later', '2026-12-16T11:38:07.122Z');
  add('p1', '2026-12-15T00:00:00.000Z', { source: 'import' });
  add('p2', '2026-12-15T00:00:00.000Z', { source: 'import' });
  await cleanupFor(o).cleanUpAccounts();
  assert.deepEqual(o.rows('SELECT id, direction, to_account_id AS "to" FROM transactions WHERE deleted_at IS NULL ORDER BY id').map((r) => ({ ...r })), [
    { id: 'a', direction: 'transfer', to: 'c' }, { id: 'later', direction: 'out', to: null },
    { id: 'p1', direction: 'out', to: null }, { id: 'p2', direction: 'out', to: null },
  ]);
});

const fx = load('src/lib/fx.ts', { './network': {}, './settings': {} });
test('NRB rates: newest day, per unit, middle of buy and sell, NPR as 1', () => {
  const parsed = fx.nprPerUnit({ data: { payload: [
    { date: '2026-12-15', rates: [{ currency: { iso3: 'USD', unit: 1 }, buy: '130.00', sell: '131.00' }] },
    { date: '2026-12-16', rates: [
      { currency: { iso3: 'USD', unit: 1 }, buy: '133.00', sell: '134.00' },
      { currency: { iso3: 'INR', unit: 100 }, buy: '160.00', sell: '160.15' },
    ] },
  ] } });
  assert.equal(parsed.date, '2026-12-16');
  assert.equal(parsed.rates.USD, 133.5);
  assert.equal(parsed.rates.INR, 1.60075);
  assert.equal(parsed.rates.NPR, 1);
  assert.equal(fx.crossRate(parsed.rates, 'NPR', 'USD'), 1 / 133.5);
  assert.equal(fx.crossRate(parsed.rates, 'NPR', 'EUR'), 0);
  assert.equal(fx.nprPerUnit({ data: { payload: [] } }), null);
});

// The monthly limit lives in the account, so signing out or reinstalling never loses it.
test('the monthly limit comes back after signing in again, and a new one reaches the account', async () => {
  const current = { aboutAnsweredAt: 'x', aboutSyncedAt: 'x', name: 'Ram', nameSource: 'you', monthlyLimit: 0, limitChangedAt: '', limitOfferDismissed: false };
  let row = { monthly_limit: 2500000, monthly_limit_at: '2026-12-01T10:00:00+00:00' };
  const updates = [];
  const api = load('src/sync/profile.ts', {
    '@/lib/settings': { getSettings: () => current, updateSettings: async (p) => Object.assign(current, p) },
    './auth': { signOut: async () => {} }, './identity': { identityOf: () => ({ name: '', email: 'a@b.com', provider: 'google', photo: '' }), profilePatch: () => ({}) },
    './client': { supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', is_anonymous: false } } } }) },
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }),
        update: (patch) => { updates.push(patch); row = { ...row, ...patch }; return { eq: async () => ({ error: null }) }; } }) } },
  });
  await api.refreshAccountProfile();
  assert.equal(current.monthlyLimit, 2500000);
  assert.equal(current.limitOfferDismissed, true);
  await api.saveMonthlyLimit(3000000);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(updates.at(-1).monthly_limit, 3000000);
  assert.equal(updates.at(-1).monthly_limit_at, current.limitChangedAt);
  // A fresh phone (sign-out plus reinstall) gets the newest limit back.
  Object.assign(current, { monthlyLimit: 0, limitChangedAt: '', limitOfferDismissed: false });
  await api.refreshAccountProfile();
  assert.equal(current.monthlyLimit, 3000000);
});
// Google Play: each kind of reading is explained, and agreed to, before Android asks.
test('SMS and notification access are only asked for from their own pages', () => {
  const fs = require('node:fs'); const path = require('node:path');
  const root = path.join(__dirname, '../src');
  const files = fs.readdirSync(root, { recursive: true }).filter((f) => /\.tsx?$/.test(f)).map((f) => f.split(path.sep).join('/'));
  const using = (call) => files.filter((f) => f !== 'lib/captureAccess.ts' && fs.readFileSync(path.join(root, f), 'utf8').includes(call));
  assert.deepEqual(using('requestSms('), ['features/onboarding/SmsAccessPage.tsx']);
  assert.deepEqual(using('openAlertSettings('), ['features/onboarding/AlertsAccessPage.tsx']);
});
