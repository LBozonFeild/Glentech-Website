import test from 'node:test';
import assert from 'node:assert/strict';
import { createVercelApiHandler } from './vercel-handler.js';

test('restores the original API path and query after Vercel rewrites it', () => {
  const calls = [];
  const app = (request, response) => {
    calls.push({ url: request.url, cacheControl: response.headers.get('Cache-Control') });
  };
  const handler = createVercelApiHandler(app);
  const response = {
    headers: new Map(),
    setHeader(name, value) { this.headers.set(name, value); },
    end() {},
  };
  const request = { url: '/api/index?__vercel_path=auth%2Fme&next=%2Ftoday' };

  handler(request, response);

  assert.equal(request.url, '/api/auth/me?next=%2Ftoday');
  assert.deepEqual(calls, [{ url: '/api/auth/me?next=%2Ftoday', cacheControl: 'no-store' }]);
});

test('returns JSON 404 when no rewritten API path is present', () => {
  const handler = createVercelApiHandler(() => assert.fail('Express should not receive an unrouted request'));
  const headers = new Map();
  let responseBody = '';
  const response = {
    statusCode: 200,
    setHeader(name, value) { headers.set(name, value); },
    end(value) { responseBody = value; },
  };

  handler({ url: '/api/index' }, response);

  assert.equal(response.statusCode, 404);
  assert.equal(headers.get('Content-Type'), 'application/json; charset=utf-8');
  assert.equal(headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(JSON.parse(responseBody), { error: 'API route not found.' });
});
