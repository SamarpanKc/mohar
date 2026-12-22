// The account's old copy against a real SQLite and a pretend account: it is read back once,
// nothing on the phone is lost, and nothing is ever sent.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const ts = require('typescript');

const USER = 'user-1';
const TABLES = ['categories', 'accounts', 'counterparties', 'category_rules', 'transactions', 'ledger_entries'];
const settle = () => new Promise((resolve) => setImmediate(() => setImmediate(resolve)));

function setup() {
  const clock = { now: 1_800_000_000_000 };
  const timers = new Map();
  let timerId = 0;
  class FakeDate extends Date {
    constructor(...args) { super(...(args.length ? args : [clock.now])); }
    static now() { return clock.now; }
  }
  const load = (file, imports) => {
    const exports = {};
    const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    vm.runInNewContext(js, {
      exports, Date: FakeDate, Promise, Error,
      setTimeout: (fn, ms) => { timers.set(++timerId, { at: clock.now + ms, fn }); return timerId; },
      clearTimeout: (id) => timers.delete(id),
      setInterval: (fn, ms) => { timers.set(++timerId, { at: clock.now + ms, fn, every: ms }); return timerId; },
      clearInterval: (id) => timers.delete(id),
      require: (name) => { if (name in imports) return imports[name]; throw Error(name); },
    });
    return exports;
  };

  const { DatabaseSync } = require('node:sqlite');
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON');
  for (const file of fs.readdirSync('src/db/migrations').filter((f) => f.endsWith('.sql')).sort()) {
    for (const statement of fs.readFileSync('src/db/migrations/' + file, 'utf8').split('--> statement-breakpoint')) raw.exec(statement);
  }
  const sqlite = {
    getFirstSync: (sql, ...args) => raw.prepare(sql).get(...args) ?? null,
    getAllSync: (sql, ...args) => raw.prepare(sql).all(...args),
    runSync: (sql, ...args) => { raw.prepare(sql).run(...args); },
    withTransactionSync: (work) => {
      raw.exec('BEGIN');
      try { work(); raw.exec('COMMIT'); } catch (error) { raw.exec('ROLLBACK'); throw error; }
    },
  };

  // The account: rows by table, as older versions left them.
  const cloud = Object.fromEntries(TABLES.map((name) => [name, new Map()]));
  const calls = { writes: 0, reads: 0 };
  const network = { down: false, failOn: '' };
  const account = { currency: 'NPR' };
  const write = () => { calls.writes += 1; throw new Error('nothing may be sent'); };
  const supabase = {
    rpc: write,
    from: (name) => {
      let after = '';
      const failed = () => network.down || network.failOn === name;
      const query = {
        insert: write, update: write, upsert: write, delete: write,
        select: () => query, eq: () => query, order: () => query, limit: () => query,
        gt: (_column, id) => { after = id; return query; },
        maybeSingle: async () => (failed() ? { data: null, error: { message: 'Network request failed' } }
          : { data: account.currency ? { currency: account.currency } : null, error: null }),
        then: (ok, fail) => {
          calls.reads += 1;
          const data = [...cloud[name].values()].filter((r) => r.id > after).sort((a, b) => (a.id < b.id ? -1 : 1)).slice(0, 200);
          return Promise.resolve(failed() ? { data: null, error: { message: 'Network request failed' } } : { data, error: null }).then(ok, fail);
        },
      };
      return query;
    },
    auth: { onAuthStateChange: (fn) => { on.auth = fn; return { data: { subscription: { unsubscribe() {} } } }; } },
  };
  const on = {};
  const session = { user: { id: USER, email: 'a@example.com' } };
  const cleanups = { count: 0 };

  const records = load('src/sync/records.ts', {});
  const local = load('src/sync/local.ts', { '@/db/client': { sqlite }, './records': records });
  const engine = load('src/sync/engine.ts', {
    '@react-native-community/netinfo': { default: { addEventListener: (fn) => { on.net = fn; return () => {}; } }, __esModule: true },
    'react-native': { AppState: { currentState: 'active', addEventListener: (_e, fn) => { on.app = fn; return { remove() {} }; } } },
    react: { useSyncExternalStore: (_subscribe, get) => get() },
    '@/db/cleanup': { cleanUpAccounts: async () => { cleanups.count += 1; } },
    '@/lib/settings': { getSettings: () => ({ currency: 'NPR' }) },
    './client': { supabase }, './records': records, './local': local,
  });
  const stop = engine.startAccountCopy();

  /** Moves the clock, running every timer that comes due, and lets each read finish. */
  const pass = async (ms) => {
    await settle();
    const until = clock.now + ms;
    for (;;) {
      const [id, timer] = [...timers].filter(([, t]) => t.at <= until).sort((a, b) => a[1].at - b[1].at)[0] ?? [];
      if (!timer) break;
      clock.now = Math.max(clock.now, timer.at);
      if (timer.every) timer.at += timer.every; else timers.delete(id);
      timer.fn();
      for (let i = 0; i < 60; i++) await settle();
    }
    clock.now = until;
  };
  const add = (id, amount = 45000, dirty = 1) => sqlite.runSync(
    "INSERT INTO transactions(id, updated_at, direction, amount, occurred_at, dirty) VALUES (?, 'x', 'out', ?, '2026-12-01T10:00:00.000Z', ?)", id, amount, dirty);
  const signIn = async () => { on.auth('INITIAL_SESSION', session); on.net({ isConnected: true, isInternetReachable: true }); await pass(5000); };
  const status = () => engine.useAccountCopy().status;
  const payments = () => raw.prepare('SELECT id, amount, deleted_at FROM transactions ORDER BY id').all().map((r) => ({ ...r }));
  return { engine, local, raw, sqlite, cloud, calls, network, account, on, session, cleanups, pass, add, signIn, status, payments, stop };
}

const row = (id, amount = 100, more = {}) => ({
  id, account_id: null, to_account_id: null, direction: 'out', amount, occurred_at: '2026-12-01T10:00:00+00:00',
  counterparty_id: null, category_id: null, note: null, source: 'sms', source_key: null, balance_after: null, needs_review: false, deleted_at: null,
  user_id: USER, revision: 1, ...more,
});
const put = (s, ...rows) => rows.forEach((r) => s.cloud.transactions.set(r.id, r));

test('signed in, payments added or edited on this phone are never sent', async () => {
  const s = setup();
  s.add('before');
  await s.signIn();
  s.add('after');
  s.sqlite.runSync("UPDATE transactions SET amount=1, dirty=1 WHERE id='before'");
  s.on.app('background'); s.on.app('active');
  s.on.net({ isConnected: false }); s.on.net({ isConnected: true, isInternetReachable: true });
  await s.engine.readAccountCopy();
  await s.pass(20 * 60_000);
  assert.equal(s.calls.writes, 0);
  assert.equal(s.status(), 'done');
  assert.deepEqual(s.payments().map((p) => p.id), ['after', 'before']);
});

test('no code in src uploads anything but the profile', () => {
  const files = fs.readdirSync('src', { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f));
  const code = files.map((f) => fs.readFileSync('src/' + f, 'utf8')).join('\n');
  assert.deepEqual([...code.matchAll(/\.rpc\(\s*'(\w+)'/g)].map((m) => m[1]), ['delete_my_account']);
  const writes = [...code.matchAll(/\.from\(([^)]*)\)\s*\.(?:insert|update|upsert|delete)\(/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(writes.filter((name) => /'/.test(name)))], ["'profiles'"]);
});

test('an account copy arrives in full, once, and is never read again', async () => {
  const s = setup();
  for (let i = 0; i < 450; i++) put(s, row(`t${String(i).padStart(4, '0')}`));
  await s.signIn();
  assert.equal(s.payments().length, 450);
  assert.equal(s.cleanups.count, 1);
  const reads = s.calls.reads;
  s.on.app('background'); s.on.app('active');
  await s.pass(30 * 60_000);
  assert.equal(s.calls.reads, reads);
});

test('the phone keeps its own payments and edits; only what is missing or older is filled in', async () => {
  const s = setup();
  s.add('only-here', 500);
  s.add('edited-here', 700);
  s.add('older-here', 100, 0);
  put(s, row('edited-here', 1, { revision: 9 }), row('older-here', 200, { revision: 2 }), row('only-there', 300));
  await s.signIn();
  assert.deepEqual(s.payments().map((p) => [p.id, p.amount]), [['edited-here', 700], ['older-here', 200], ['only-here', 500], ['only-there', 300]]);
});

test('an emptied account, signing out and signing in again remove nothing from the phone', async () => {
  const s = setup();
  put(s, row('t1'), row('t2'));
  await s.signIn();
  s.add('t3');
  const before = s.payments();
  s.cloud.transactions.clear(); s.account.currency = '';
  s.on.auth('SIGNED_OUT', null);
  await s.pass(5000);
  assert.equal(s.status(), 'signedOut');
  s.on.auth('SIGNED_IN', s.session);
  await s.pass(5000);
  s.sqlite.runSync("DELETE FROM settings WHERE key='account_copy_read'");
  await s.engine.readAccountCopy();
  assert.equal(s.status(), 'done');
  assert.deepEqual(s.payments(), before);
});

test('a read that stops half way is not counted, and is tried again each minute', async () => {
  const s = setup();
  put(s, row('t1'));
  s.network.failOn = 'ledger_entries';
  await s.signIn();
  assert.equal(s.status(), 'error');
  assert.equal(s.local.copyReadFor(USER), false);
  s.network.failOn = '';
  await s.pass(65_000);
  assert.equal(s.status(), 'done');
  assert.equal(s.local.copyReadFor(USER), true);
});

test('a copy in another currency is not mixed in', async () => {
  const s = setup();
  s.account.currency = 'USD';
  put(s, row('t1'));
  await s.signIn();
  assert.equal(s.status(), 'currencyMismatch');
  assert.equal(s.payments().length, 0);
});

test("another account's copy never reaches this phone", async () => {
  const s = setup();
  s.local.bindOwner('someone-else');
  put(s, row('t1'));
  await s.signIn();
  assert.equal(s.status(), 'wrongAccount');
  assert.equal(s.calls.reads, 0);
});
