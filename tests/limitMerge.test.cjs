const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const ts = require('typescript');
const mod = {};
const js = ts.transpileModule(fs.readFileSync('src/sync/limitMerge.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
vm.runInNewContext(js, { exports: mod, Math, Number });
// Copied out of the sandbox so deepEqual compares plain objects.
const limitStep = (...args) => ({ ...mod.limitStep(...args) });
const T1 = '2026-12-01T10:00:00.000Z';
const T2 = '2026-12-10T10:00:00.000Z';

test('a fresh install takes the limit saved in the account', () => {
  assert.deepEqual(limitStep({ monthlyLimit: 0, limitChangedAt: '' }, { monthly_limit: 2500000, monthly_limit_at: T1 }),
    { kind: 'pull', monthlyLimit: 2500000, at: T1 });
});
test('a newer change on this phone is sent to the account', () => {
  assert.deepEqual(limitStep({ monthlyLimit: 3000000, limitChangedAt: T2 }, { monthly_limit: 2500000, monthly_limit_at: T1 }),
    { kind: 'push', monthlyLimit: 3000000, at: T2 });
});
test('a newer change in the account replaces this phone', () => {
  assert.deepEqual(limitStep({ monthlyLimit: 3000000, limitChangedAt: T1 }, { monthly_limit: 0, monthly_limit_at: T2 }),
    { kind: 'pull', monthlyLimit: 0, at: T2 });
});
test('an account with no limit gets the one from this phone', () => {
  assert.deepEqual(limitStep({ monthlyLimit: 900000, limitChangedAt: '1970-01-01T00:00:00.000Z' }, { monthly_limit: null, monthly_limit_at: null }),
    { kind: 'push', monthlyLimit: 900000, at: '1970-01-01T00:00:00.000Z' });
});
test('in step, nothing happens', () => {
  assert.deepEqual(limitStep({ monthlyLimit: 900000, limitChangedAt: T1 }, { monthly_limit: 900000, monthly_limit_at: T1 }), { kind: 'none' });
  assert.deepEqual(limitStep({ monthlyLimit: 0, limitChangedAt: '' }, { monthly_limit: null, monthly_limit_at: null }), { kind: 'none' });
});

test('the account writes the same moment as +00:00: nothing to send again', () => {
  const local = { monthlyLimit: 5000000, limitChangedAt: '2026-12-10T10:00:00.120Z' };
  assert.equal(limitStep(local, { monthly_limit: 5000000, monthly_limit_at: '2026-12-10T10:00:00.12+00:00' }).kind, 'none');
});
