const assert = require('node:assert/strict');
const { test } = require('node:test');

const { parseDurationMs, resolveSessionConfig } = require('../config/authSession');

test('session duration parser accepts supported JWT durations', () => {
  assert.equal(parseDurationMs('30m'), 30 * 60 * 1000);
  assert.equal(parseDurationMs('8h'), 8 * 60 * 60 * 1000);
  assert.equal(parseDurationMs('2d'), 2 * 24 * 60 * 60 * 1000);
  assert.equal(parseDurationMs('invalid'), null);
});

test('short Render JWT_EXPIRE values cannot create one-minute sessions', () => {
  const config = resolveSessionConfig('1m');
  assert.equal(config.jwtExpiry, '8h');
  assert.equal(config.sessionDurationMs, 8 * 60 * 60 * 1000);
});

test('longer configured JWT expiry remains supported', () => {
  const config = resolveSessionConfig('12h');
  assert.equal(config.jwtExpiry, '12h');
  assert.equal(config.sessionDurationMs, 12 * 60 * 60 * 1000);
});
