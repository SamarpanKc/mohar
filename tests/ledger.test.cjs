const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const ts = require('typescript');
function load(file) {
  const exports = {};
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(js, { exports, require: name => { throw Error(name); }, Number, Math });
  return exports;
}
// Objects made inside the vm come from another realm, so compare plain copies.
const plain = v => (v === null ? v : JSON.parse(JSON.stringify(v)));
const same = (a, b) => assert.deepEqual(plain(a), b);
const { planLedger, balanceAfter, categoryNameFor, ledgerForCategory } = load('src/features/people/ledger.ts');

test('gave with nothing owed is a loan', () => {
  same(planLedger('gave', 500, 0), [{ kind: 'lent', amount: 500 }]);
  same(planLedger('gave', 500, 270), [{ kind: 'lent', amount: 500 }]);
});

test('got with nothing owed is borrowing', () => {
  same(planLedger('got', 300, 0), [{ kind: 'borrowed', amount: -300 }]);
  same(planLedger('got', 300, -100), [{ kind: 'borrowed', amount: -300 }]);
});

test('money first pays off what is owed the other way', () => {
  same(planLedger('got', 100, 270), [{ kind: 'repayment', amount: -100 }]);
  same(planLedger('got', 270, 270), [{ kind: 'repayment', amount: -270 }]);
  same(planLedger('gave', 200, -500), [{ kind: 'repayment', amount: 200 }]);
});

test('paying more than owed splits into pay back and a new loan', () => {
  same(planLedger('got', 300, 270), [{ kind: 'repayment', amount: -270 }, { kind: 'borrowed', amount: -30 }]);
  same(planLedger('gave', 700, -500), [{ kind: 'repayment', amount: 500 }, { kind: 'lent', amount: 200 }]);
  assert.equal(balanceAfter('got', 300, 270), -30);
});

test('zero or bad amounts make nothing', () => {
  same(planLedger('gave', 0, 0), []);
  same(planLedger('got', -5, 0), []);
  same(planLedger('got', 1.5, 0), []);
});

test('the bigger part picks the category', () => {
  assert.equal(categoryNameFor('gave', [{ kind: 'lent', amount: 500 }]), 'Lending');
  assert.equal(categoryNameFor('got', [{ kind: 'repayment', amount: -270 }, { kind: 'borrowed', amount: -30 }]), 'Repayment received');
  assert.equal(categoryNameFor('got', [{ kind: 'repayment', amount: -30 }, { kind: 'borrowed', amount: -270 }]), 'Borrowed money');
  assert.equal(categoryNameFor('gave', [{ kind: 'repayment', amount: 200 }]), 'Repayment paid');
});

test('Quick add: Borrowed money is borrowing, not paying back', () => {
  same(ledgerForCategory('Borrowed money', 400), { kind: 'borrowed', amount: -400 });
  same(ledgerForCategory('Lending', 400), { kind: 'lent', amount: 400 });
  same(ledgerForCategory('Repayment received', 400), { kind: 'repayment', amount: -400 });
  same(ledgerForCategory('Repayment paid', 400), { kind: 'repayment', amount: 400 });
  assert.equal(ledgerForCategory('Savings & investments', 400), null);
  assert.equal(ledgerForCategory('Shares & IPO refund', 400), null);
});
