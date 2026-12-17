import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('API error diagnostics', () => {
  it('shows which endpoint returned a JSON error and preserves its HTTP status', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ error: 'Something went wrong. Please try again.' }),
      { status: 500, headers: { 'content-type': 'application/json' } },
    )));

    await expect(api.subjects()).rejects.toMatchObject({
      message: 'GET /api/subjects: Something went wrong. Please try again.',
      status: 500,
    });
  });

  it('explains when the API proxy returns an HTML error page', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      '<html><body>Bad Gateway</body></html>',
      { status: 502, headers: { 'content-type': 'text/html' } },
    )));

    await expect(api.currentUser()).rejects.toMatchObject({
      message: 'GET /api/auth/me failed with HTTP 502. The server returned a web page instead of API JSON; check that the /api proxy is running.',
      status: 502,
    });
  });

  it('identifies the endpoint when the network request cannot connect', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(api.progress()).rejects.toMatchObject({
      message: 'Could not reach GET /api/progress. Check the connection to StudySpace and try again (Failed to fetch).',
      status: 0,
    });
  });
});
