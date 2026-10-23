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
const { parseSms } = load('src/features/onboarding/parseSms.ts');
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
test('personal and unknown senders are ignored', () => {
  assert.equal(parseSms('+9779800000000', base), null);
  assert.equal(parseSms('UNSUPPORTED', base), null);
});
function importer({ denied = false, unavailable = false, fail = false } = {}) {
  const saved = new Set();
  let calls = 0;
  const patches = [];
  const messages = [{ id: '1', sender: 'NABIL', body: base, timestamp: Date.now() }];
  const api = load('src/features/onboarding/importer.ts', {
    react: { useSyncExternalStore: () => {} },
    '@/lib/calendar': { addDays: (date, days) => new Date(date.getTime() + days * 86400000), monthRange: () => ({ name: 'October' }) },
    '@/lib/captureAccess': { checkSms: async () => denied ? 'denied' : 'granted' },
    '@/lib/settings': { getSettings: () => ({ currency: 'NPR' }), updateSettings: async patch => { patches.push(patch); } },
    '@/lib/smsReader': { smsReaderAvailable: !unavailable, readSmsPage: async () => { calls++; if (fail) throw Error('provider unavailable'); return calls % 90 === 1 ? messages : []; } },
    './parseSms': { parseSms },
    './saveSms': { saveSms: async message => { if (saved.has(message.id)) return false; saved.add(message.id); return true; } },
  });
  return { ...api, calls: () => calls, patches };
}
async function finish(api) {
  for (let i = 0; i < 1000 && api.getImportState().status === 'running'; i++) await Promise.resolve();
}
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
const authStubs = { './local': { bindOwner: () => true }, './google': { clearGmailAccess: () => {} } };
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

test('SQLite saves parsed fields atomically, reuses accounts, and deduplicates soft-deleted payments', async () => {
  const { DatabaseSync } = require('node:sqlite');
  const crypto = require('node:crypto');
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  for (const file of ['0000_init.sql', '0001_settings_and_default_category.sql']) sqlite.exec(fs.readFileSync('src/db/migrations/' + file, 'utf8'));
  const schema = load('src/db/schema.ts', {
    'drizzle-orm': require('drizzle-orm'),
    'drizzle-orm/sqlite-core': require('drizzle-orm/sqlite-core'),
    './id': { newId: crypto.randomUUID },
  });
  const { drizzle } = require('drizzle-orm/expo-sqlite/driver');
  const db = drizzle({ prepareSync(sql) {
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
  const { saveSms } = load('src/features/onboarding/saveSms.ts', {
    'drizzle-orm': require('drizzle-orm'),
    'expo-crypto': { CryptoDigestAlgorithm: { SHA256: 'sha256' }, digestStringAsync: async (algorithm, text) => crypto.createHash(algorithm).update(text).digest('hex') },
    '@/db/client': { db }, '@/db/schema': schema,
  });
  const message = { id: '1', timestamp: 1790000000000, body: base, sender: 'NABIL' };
  const parsed = parseSms(message.sender, message.body);
  assert.equal(await saveSms(message, parsed), true);
  assert.equal(await saveSms(message, parsed), false);
  assert.equal(await saveSms({ ...message, id: '2' }, parsed), true);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM transactions').get().n, 2);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM accounts').get().n, 1);
  const saved = sqlite.prepare('SELECT * FROM transactions LIMIT 1').get();
  assert.equal(saved.amount, 45000);
  assert.equal(saved.needs_review, 1);
  assert.equal(saved.note, null);
  assert.equal(saved.source_key.length, 64);
  sqlite.exec("UPDATE transactions SET deleted_at = '2026-10-23'");
  assert.equal(await saveSms(message, parsed), false);
  // A broken timestamp fails after creating a new account; the transaction must roll it back.
  await assert.rejects(saveSms({ ...message, id: '3', timestamp: NaN }, { ...parsed, last4: '9999' }));
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM accounts').get().n, 1);
  sqlite.close();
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
test('every sign-in asks for SMS only when it is not already allowed', () => {
  assert.equal(nextAfterSignIn('denied', true, ''), 'smsSetup');
  assert.equal(nextAfterSignIn('blocked', true, '2026-10-24T00:00:00Z'), 'smsSetup');
  assert.equal(nextAfterSignIn('granted', true, ''), 'import');
  assert.equal(nextAfterSignIn('granted', true, '2026-10-24T00:00:00Z'), 'timeline');
});
test('no SMS prompt or import where SMS cannot be read', () => {
  assert.equal(nextAfterSignIn('unsupported', false, ''), 'timeline');
  assert.equal(nextAfterSignIn('granted', false, ''), 'timeline');
});
