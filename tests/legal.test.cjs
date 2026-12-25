const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const ts = require('typescript');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const legal = {};
vm.runInNewContext(ts.transpileModule(read('src/i18n/legal.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: legal });
const text = (file) => read(file).replace(/<[^>]*>/g, '').replace(/&amp;/g, '&');

test('the public privacy page says what the app says', () => {
  const page = text('site/privacy.html');
  assert.ok(page.includes(legal.privacy.updated));
  for (const { heading, body } of legal.privacy.sections) {
    assert.ok(page.includes(heading), heading);
    assert.ok(page.includes(body), `site/privacy.html differs under "${heading}"`);
  }
});
test('every page the app links to exists and names the developer and contact', () => {
  for (const url of [legal.PRIVACY_URL, legal.DELETE_ACCOUNT_URL]) {
    const page = text(`site/${url.split('/').pop()}`);
    assert.ok(page.includes(legal.DEVELOPER));
    assert.ok(page.includes(legal.CONTACT_EMAIL));
  }
});
