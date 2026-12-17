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

  it('uses a preview bearer fallback when embedded cookies are unavailable', async () => {
    const storage = () => {
      const values = new Map<string, string>();
      return {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
      };
    };
    const sessionStorage = storage();
    const localStorage = storage();
    vi.stubGlobal('window', {
      location: { hostname: 'preview-frame.internal' },
      self: {},
      top: {},
      sessionStorage,
      localStorage,
    });
    const token = 'a'.repeat(43);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        user: { id: 'preview-student', name: 'Preview Student', email: 'preview@example.test' },
        expiresAt: '2027-01-01T00:00:00.000Z',
        previewSessionToken: token,
      }), { status: 201, headers: { 'content-type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ user: { id: 'preview-student', name: 'Preview Student', email: 'preview@example.test' } }), { status: 200, headers: { 'content-type': 'application/json' } }))
      .mockResolvedValueOnce(new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);

    await api.register({ name: 'Preview Student', email: 'preview@example.test', password: 'A secure passphrase 2026', rememberMe: false });
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('x-studyspace-preview-session')).toBe('arena');
    expect(sessionStorage.getItem('studyspace-preview-session')).toBe(token);
    expect(new Headers(fetchMock.mock.calls[1][1]?.headers).get('authorization')).toBe(`Bearer ${token}`);
    expect(new Headers(fetchMock.mock.calls[1][1]?.headers).get('x-studyspace-session')).toBe(token);
    await expect(api.subjects()).resolves.toEqual([]);
    expect(new Headers(fetchMock.mock.calls[2][1]?.headers).get('authorization')).toBe(`Bearer ${token}`);
    expect(new Headers(fetchMock.mock.calls[2][1]?.headers).get('x-studyspace-session')).toBe(token);
    await api.logout();
    expect(sessionStorage.getItem('studyspace-preview-session')).toBeNull();
    expect(localStorage.getItem('studyspace-preview-session')).toBeNull();

    const rememberedToken = 'b'.repeat(43);
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({
        user: { id: 'preview-student', name: 'Preview Student', email: 'preview@example.test' },
        expiresAt: '2027-01-01T00:00:00.000Z',
        previewSessionToken: rememberedToken,
      }), { status: 200, headers: { 'content-type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ user: { id: 'preview-student', name: 'Preview Student', email: 'preview@example.test' } }), { status: 200, headers: { 'content-type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    await api.login({ email: 'preview@example.test', password: 'A secure passphrase 2026', rememberMe: true });
    expect(localStorage.getItem('studyspace-preview-session')).toBe(rememberedToken);
    await api.logout();
    expect(localStorage.getItem('studyspace-preview-session')).toBeNull();
  });
});
