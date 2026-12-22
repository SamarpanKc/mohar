const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const ts = require('typescript');
const mod = {};
const js = ts.transpileModule(fs.readFileSync('src/features/onboarding/passwordTips.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
vm.runInNewContext(js, { exports: mod });
const met = (password) => mod.passwordTips(password).filter((p) => p.met).map((p) => p.tip).join(' ');

test('each password tip is ticked only when the password has it', () => {
  assert.equal(met(''), '');
  assert.equal(met('kathmandu'), 'length');
  assert.equal(met('Ktm'), 'capital');
  assert.equal(met('ktm 7'), 'number');
  assert.equal(met('ktm#'), 'symbol');
  assert.equal(met('Momo#Ktm27'), 'length capital number symbol');
});
