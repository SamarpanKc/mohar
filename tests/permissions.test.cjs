const assert = require('node:assert/strict');
const test = require('node:test');
const { android } = require('../app.json').expo;

// The new-SMS and payment-alert services are HeadlessJsTaskService, which takes a wake lock.
// Without WAKE_LOCK the app crashes each time a bank SMS arrives.
test('the app asks for every permission SMS and alert capture needs', () => {
  for (const name of ['READ_SMS', 'RECEIVE_SMS', 'POST_NOTIFICATIONS', 'WAKE_LOCK']) {
    const permission = `android.permission.${name}`;
    assert.ok(android.permissions.includes(permission), `${name} is missing from app.json`);
    assert.ok(!(android.blockedPermissions ?? []).includes(permission), `${name} is blocked in app.json`);
  }
});
