import test from 'node:test';
import assert from 'node:assert/strict';
import { clearSessionCookie, sessionCookie } from './auth.js';

test('keeps local session cookies SameSite=Lax and non-partitioned', () => {
  const request = { secure: false, headers: { host: 'localhost:3002', 'x-forwarded-proto': 'http' } };
  const cookie = sessionCookie(request, 'opaque-token', 3600);

  assert.match(cookie, /SameSite=Lax/);
  assert.doesNotMatch(cookie, /Secure|Partitioned/);
  assert.match(clearSessionCookie(request), /SameSite=Lax/);
  assert.doesNotMatch(clearSessionCookie(request), /Secure|Partitioned/);
});

test('uses secure partitioned cookies for the cross-site Arena preview', () => {
  const request = {
    secure: false,
    headers: {
      host: '127.0.0.1:3002',
      origin: 'https://3001-sandbox-id.e2b.app',
      'x-forwarded-proto': 'http',
    },
  };
  const cookie = sessionCookie(request, 'opaque-token', 3600);
  const clearedCookie = clearSessionCookie(request);

  for (const value of [cookie, clearedCookie]) {
    assert.match(value, /SameSite=None/);
    assert.match(value, /Secure/);
    assert.match(value, /Partitioned/);
    assert.doesNotMatch(value, /SameSite=Lax/);
  }
  assert.match(clearedCookie, /Max-Age=0/);
});
