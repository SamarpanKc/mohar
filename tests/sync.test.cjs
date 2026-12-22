// The sync engine against a real SQLite and a pretend account: what it sends, what it reads
// back, and that it stays off the network when there is nothing to do.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const crypto = require('node:crypto');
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
  const dbListeners = new Set();
  const changed = (sql) => {
    const table = /(?:INSERT INTO|UPDATE)\s+(\w+)/i.exec(sql)?.[1];
    if (table) queueMicrotask(() => dbListeners.forEach((fn) => fn({ tableName: table })));
  };
  const sqlite = {
    getFirstSync: (sql, ...args) => raw.prepare(sql).get(...args) ?? null,
    getAllSync: (sql, ...args) => raw.prepare(sql).all(...args),
    runSync: (sql, ...args) => { raw.prepare(sql).run(...args); changed(sql); },
    withTransactionSync: (work) => {
      raw.exec('BEGIN');
      try { work(); raw.exec('COMMIT'); } catch (error) { raw.exec('ROLLBACK'); throw error; }
    },
  };

  // The account: rows by table, with revisions, and Postgres' way of writing times.
  const cloud = Object.fromEntries(TABLES.map((name) => [name, new Map()]));
  const calls = { pushes: 0, reads: 0, rpc: 0 };
  const network = { loseNextAnswer: false, down: false };
  const pg = (value) => (typeof value === 'string' && /T.*Z$/.test(value) ? value.replace('Z', '+00:00') : value);
  const supabase = {
    rpc: async (name, args) => {
      calls.rpc += 1;
      if (network.down) return { data: null, error: { message: 'Network request failed' } };
      if (name === 'sync_open_dataset') return { data: 'NPR', error: null };
      calls.pushes += 1;
      const table = cloud[args.p_entity];
      const existing = table.get(args.p_record.id);
      if (existing && existing.revision !== args.p_expected) return { data: { status: 'conflict', record: existing }, error: null };
      const record = { ...Object.fromEntries(Object.entries(args.p_record).map(([k, v]) => [k, pg(v)])), user_id: USER, revision: (existing?.revision ?? 0) + 1 };
      table.set(record.id, record);
      if (network.loseNextAnswer) { network.loseNextAnswer = false; return { data: null, error: { message: 'Network request failed' } }; }
      return { data: { status: 'applied', record }, error: null };
    },
    from: (name) => {
      let after = '';
      const query = {
        select: () => query, eq: () => query, order: () => query, limit: () => query,
        gt: (_column, id) => { after = id; return query; },
        then: (ok, fail) => {
          calls.reads += 1;
          const data = [...cloud[name].values()].filter((r) => r.id > after).sort((a, b) => (a.id < b.id ? -1 : 1)).slice(0, 200);
          return Promise.resolve(network.down ? { data: null, error: { message: 'Network request failed' } } : { data, error: null }).then(ok, fail);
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
  const local = load('src/sync/local.ts', { '@/db/client': { sqlite }, '@/db/id': { newId: crypto.randomUUID }, './records': records });
  let status;
  const engine = load('src/sync/engine.ts', {
    '@react-native-community/netinfo': { default: { addEventListener: (fn) => { on.net = fn; return () => {}; } }, __esModule: true },
    'expo-sqlite': { addDatabaseChangeListener: (fn) => { dbListeners.add(fn); return { remove: () => dbListeners.delete(fn) }; } },
    'react-native': { AppState: { currentState: 'active', addEventListener: (_e, fn) => { on.app = fn; return { remove() {} }; } } },
    react: { useSyncExternalStore: (_subscribe, get) => get() },
    '@/db/cleanup': { cleanUpAccounts: async () => { cleanups.count += 1; } },
    '@/lib/settings': { getSettings: () => ({ currency: 'NPR' }) },
    './client': { supabase }, './records': records, './local': local,
  });
  const stop = engine.startSync();

  /** Moves the clock, running every timer that comes due, and lets each sync finish. */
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
  const add = (id, amount = 45000) => sqlite.runSync(
    "INSERT INTO transactions(id, updated_at, direction, amount, occurred_at, dirty) VALUES (?, 'x', 'out', ?, '2026-12-01T10:00:00.000Z', 1)", id, amount);
  const signIn = async () => { on.auth('INITIAL_SESSION', session); on.net({ isConnected: true, isInternetReachable: true }); await pass(5000); };
  const reset = () => { calls.pushes = 0; calls.reads = 0; calls.rpc = 0; };
  status = () => engine.useSyncStatus();
  return { engine, local, raw, sqlite, cloud, calls, network, on, session, cleanups, pass, add, signIn, reset, status, stop };
}

test('an open app with nothing new stays off the network, and reads again after 15 minutes', async () => {
  const s = setup();
  await s.signIn();
  assert.equal(s.status().status, 'synced');
  assert.equal(s.calls.reads, TABLES.length);
  s.reset();
  await s.pass(10 * 60_000);
  assert.deepEqual(s.calls, { pushes: 0, reads: 0, rpc: 0 });
  await s.pass(6 * 60_000);
  assert.equal(s.calls.reads, TABLES.length);
});

test('a payment is sent once, without reading the whole account back', async () => {
  const s = setup();
  await s.signIn();
  s.reset();
  s.add('t1');
  await s.pass(3 * 60_000);
  assert.equal(s.calls.pushes, 1);
  assert.equal(s.calls.reads, 0);
  assert.equal(s.cloud.transactions.size, 1);
  assert.equal(s.status().status, 'synced');
  assert.equal(s.status().pending, 0);
});

test('signal changes and token refreshes ask for nothing; coming back online or to the app does', async () => {
  const s = setup();
  await s.signIn();
  await s.pass(2 * 60_000);
  s.reset();
  s.on.net({ isConnected: true, isInternetReachable: true });
  s.on.auth('TOKEN_REFRESHED', s.session);
  await s.pass(5000);
  assert.equal(s.calls.rpc + s.calls.reads, 0);
  assert.equal(s.status().status, 'synced');
  s.on.net({ isConnected: false });
  assert.equal(s.status().status, 'offline');
  s.on.net({ isConnected: true, isInternetReachable: true });
  await s.pass(5000);
  assert.equal(s.calls.reads, TABLES.length);
  await s.pass(2 * 60_000);
  s.reset();
  s.on.app('background');
  s.on.app('active');
  await s.pass(5000);
  assert.equal(s.calls.reads, TABLES.length);
});

test('a sync that failed is tried again each minute, reading included', async () => {
  const s = setup();
  s.network.down = true;
  await s.signIn();
  assert.equal(s.status().status, 'error');
  s.network.down = false;
  await s.pass(65_000);
  assert.equal(s.status().status, 'synced');
  assert.equal(s.local.lastSync() !== null, true);
});

test('"Sync now" always reads the account', async () => {
  const s = setup();
  await s.signIn();
  s.reset();
  await s.engine.syncNow();
  assert.equal(s.calls.reads, TABLES.length);
});

test('an edit whose answer was lost on a bad connection is not a conflict', async () => {
  const s = setup();
  await s.signIn();
  s.network.loseNextAnswer = true;
  s.add('t1');
  await s.pass(3 * 60_000);
  assert.equal(s.cloud.transactions.get('t1').revision, 1);
  assert.equal(s.raw.prepare('SELECT count(*) n FROM sync_conflicts').get().n, 0);
  assert.equal(s.status().status, 'synced');
});

test('a real conflict is still kept for you to choose', async () => {
  const s = setup();
  await s.signIn();
  s.add('t1');
  await s.pass(5000);
  Object.assign(s.cloud.transactions.get('t1'), { amount: 99900, revision: 2 });
  s.sqlite.runSync("UPDATE transactions SET amount=10000, dirty=1 WHERE id='t1'");
  await s.pass(5000);
  assert.equal(s.status().status, 'conflict');
  assert.equal(s.raw.prepare("SELECT amount FROM transactions WHERE id='t1'").get().amount, 10000);
});

test('a long history arrives in full, later changes too, and rows already here are left alone', async () => {
  const s = setup();
  const row = (i, amount) => ({
    id: `t${String(i).padStart(4, '0')}`, account_id: null, to_account_id: null, direction: 'out', amount, occurred_at: '2026-12-01T10:00:00+00:00',
    counterparty_id: null, category_id: null, note: null, source: 'sms', source_key: null, balance_after: null, needs_review: false, deleted_at: null,
    user_id: USER, revision: 1,
  });
  for (let i = 0; i < 450; i++) s.cloud.transactions.set(row(i, 100).id, row(i, 100));
  await s.signIn();
  assert.equal(s.raw.prepare('SELECT count(*) n FROM transactions').get().n, 450);
  assert.equal(s.cleanups.count, 1);
  s.cloud.transactions.set('t0420', { ...row(420, 777), revision: 2 });
  s.raw.exec("UPDATE transactions SET updated_at='untouched'");
  await s.engine.syncNow();
  assert.equal(s.raw.prepare("SELECT amount FROM transactions WHERE id='t0420'").get().amount, 777);
  assert.equal(s.raw.prepare("SELECT count(*) n FROM transactions WHERE updated_at='untouched'").get().n, 449);
  assert.equal(s.cleanups.count, 2);
  await s.engine.syncNow();
  assert.equal(s.cleanups.count, 2);
});
