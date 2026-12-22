const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const ts = require('typescript');
const js = ts.transpileModule(fs.readFileSync('src/lib/analytics.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
let options;
class PostHog { constructor(_key, given) { options = given; } }
const mod = {};
vm.runInNewContext(js, { exports: mod, process: { env: { EXPO_PUBLIC_POSTHOG_KEY: 'test' } }, require: () => ({ PostHog }) });
mod.startAnalytics();

test('the link that opened the app, with its sign-in code, is never sent', () => {
  const sent = options.before_send({ event: 'Application Opened', properties: { url: 'mohar://auth/callback?code=secret', from_background: false } });
  assert.equal(JSON.stringify(sent), JSON.stringify({ event: 'Application Opened', properties: { from_background: false } }));
});
test('an event without properties still goes through', () => {
  assert.equal(options.before_send({ event: 'payment_deleted' }).event, 'payment_deleted');
});
test('session replay stays off', () => {
  assert.equal(options.enableSessionReplay, false);
});
