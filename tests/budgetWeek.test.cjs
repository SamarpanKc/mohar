const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const ts = require('typescript');
function load(file, imports = {}) {
  const exports = {};
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(js, { exports, require: name => { if (name in imports) return imports[name]; throw Error(name); }, Date, Map, Math, Number, Infinity });
  return exports;
}
// The same day helpers as src/lib/calendar.ts, without its locale imports.
const pad2 = n => String(n).padStart(2, '0');
const calendar = {
  dayKey: d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
  startOfDay: d => new Date(d.getFullYear(), d.getMonth(), d.getDate()),
  addDays: (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n),
  startOfWeek: d => new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay()),
};
const selectors = { isSpending: row => row.direction === 'out' && row.excluded !== true };
const safe = load('src/features/timeline/safeToSpend.ts');
const { budgetWeek, WEEK_GOAL } = load('src/features/timeline/budgetWeek.ts', { '@/lib/calendar': calendar, './safeToSpend': safe, './selectors': selectors });

const monthOf = d => ({ start: new Date(d.getFullYear(), d.getMonth(), 1), end: new Date(d.getFullYear(), d.getMonth() + 1, 1) });
// Saturday 19 December 2026, so this week is Sunday the 13th to today.
const now = new Date(2026, 11, 19, 9, 0);
const day = (m, d) => new Date(2026, m, d, 12, 0).toISOString();
const pay = (at, amount) => ({ occurredAt: at, amount, direction: 'out' });
// Rs 30,000 a month: about Rs 967 a day in December.
const limit = 3000000;
const run = (rows, extra = {}) => budgetWeek({ rows, limit, now, major: 100, monthOf, ...extra });
/** Rs `rupees` every day from 1 November to the 19th of December, with some days changed. */
function daily(rupees, changes = {}) {
  const rows = [];
  for (let d = new Date(2026, 10, 1); d <= now; d = calendar.addDays(d, 1)) {
    const key = calendar.dayKey(d);
    const amount = key in changes ? changes[key] : rupees * 100;
    if (amount > 0) rows.push(pay(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).toISOString(), amount));
  }
  return rows;
}

test('every day within its share: six good days, today still open, a run of weeks and rupees kept', () => {
  const week = run(daily(500));
  assert.equal(WEEK_GOAL, 5);
  assert.deepEqual(Array.from(week.days, d => d.state), ['good', 'good', 'good', 'good', 'good', 'good', 'open']);
  assert.equal(week.good, 6);
  // 1 to 7 November through this week: 7 weeks.
  assert.equal(week.weeks, 7);
  assert.equal(week.best, 7);
  // December's share is Rs 967 a day; 18 finished days kept Rs 467 each.
  assert.equal(week.kept, 18 * 46700);
});

test('one big day is missed but the week still reaches the goal', () => {
  const week = run(daily(300, { '2026-12-14': 300000 }));
  assert.equal(week.days[1].state, 'missed');
  assert.equal(week.good, 5);
  assert.equal(week.weeks, 7);
});

test('today goes missed only once it is over its share; under it stays open', () => {
  assert.equal(run(daily(500, { '2026-12-19': 200000 })).days[6].state, 'missed');
  assert.equal(run(daily(500, { '2026-12-19': 0 })).days[6].state, 'open');
});

test('a week that misses the goal ends the run, but this week does not until it is over', () => {
  // Three missed days in the week of 6 December.
  const misses = { '2026-12-07': 300000, '2026-12-08': 300000, '2026-12-09': 300000 };
  const week = run(daily(100, misses));
  assert.equal(week.weeks, 1);
  assert.equal(week.best, 5);
  // This week with only 2 good days so far: the run is the weeks before it.
  const early = run(daily(100), { now: new Date(2026, 11, 15, 9, 0) });
  assert.equal(early.good, 2);
  assert.equal(early.weeks, 6);
});

test('days before any spending are not counted', () => {
  const rows = [pay(day(11, 16), 10000), pay(day(11, 17), 10000)];
  const week = run(rows);
  assert.deepEqual(Array.from(week.days, d => d.state), ['none', 'none', 'none', 'good', 'good', 'good', 'open']);
  assert.equal(week.good, 3);
  assert.equal(week.weeks, 0);
});

test('nothing to show without a limit, without spending, or when capture has been quiet for two weeks', () => {
  assert.equal(run(daily(500), { limit: 0 }), null);
  assert.equal(run([]), null);
  assert.equal(run([pay(day(10, 20), 10000)]), null);
});

test('transfers and money in do not count as spending', () => {
  const rows = [...daily(100), { occurredAt: day(11, 18), amount: 900000, direction: 'transfer' }, { occurredAt: day(11, 18), amount: 900000, direction: 'in' }];
  assert.equal(run(rows).days[5].state, 'good');
});
