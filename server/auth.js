import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const SCRYPT_COST = 1 << 17;
const SCRYPT_BLOCK_SIZE = 8;
const SCRYPT_PARALLELIZATION = 1;
const KEY_LENGTH = 64;
const SALT_LENGTH = 16;
const SESSION_COOKIE = 'studyspace_session';
const DUMMY_SALT = Buffer.from('studyspace-login-dummy-salt');
const SCRYPT_OPTIONS = {
  N: SCRYPT_COST,
  r: SCRYPT_BLOCK_SIZE,
  p: SCRYPT_PARALLELIZATION,
  maxmem: 256 * 1024 * 1024,
};

function deriveKey(password, salt) {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, SCRYPT_OPTIONS, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password) {
  const salt = randomBytes(SALT_LENGTH);
  const key = await deriveKey(password, salt);
  return `scrypt$${SCRYPT_COST}$${SCRYPT_BLOCK_SIZE}$${SCRYPT_PARALLELIZATION}$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

export async function verifyPassword(password, encodedHash) {
  const [algorithm, cost, blockSize, parallelization, saltText, keyText, extra] = String(encodedHash || '').split('$');
  if (
    algorithm !== 'scrypt'
    || Number(cost) !== SCRYPT_COST
    || Number(blockSize) !== SCRYPT_BLOCK_SIZE
    || Number(parallelization) !== SCRYPT_PARALLELIZATION
    || !saltText
    || !keyText
    || extra !== undefined
  ) {
    await deriveKey(password, DUMMY_SALT);
    return false;
  }

  const salt = Buffer.from(saltText, 'base64url');
  const expectedKey = Buffer.from(keyText, 'base64url');
  if (salt.length !== SALT_LENGTH || expectedKey.length !== KEY_LENGTH) {
    await deriveKey(password, DUMMY_SALT);
    return false;
  }

  const actualKey = await deriveKey(password, salt);
  return timingSafeEqual(actualKey, expectedKey);
}

export function newSessionToken() {
  return randomBytes(32).toString('base64url');
}

export function hashSessionToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export function readSessionCookie(cookieHeader) {
  const prefix = `${SESSION_COOKIE}=`;
  const cookie = String(cookieHeader || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix));
  return cookie ? cookie.slice(prefix.length) : '';
}

export function readSessionToken(request) {
  const customToken = String(request.headers['x-studyspace-session'] || '');
  if (/^[A-Za-z0-9_-]{1,128}$/.test(customToken)) return customToken;
  const authorization = String(request.headers.authorization || '');
  const bearer = /^Bearer ([A-Za-z0-9_-]{1,128})$/i.exec(authorization);
  return bearer?.[1] || readSessionCookie(request.headers.cookie);
}

export function isArenaPreviewRequest(request) {
  if (String(request.headers['x-studyspace-preview-session'] || '').toLowerCase() === 'arena') return true;
  const hostValues = [request.headers.host, request.headers['x-forwarded-host']];
  for (const value of [request.headers.origin, request.headers.referer]) {
    try {
      if (value) hostValues.push(new URL(value).hostname);
    } catch { /* Ignore malformed optional Origin and Referer headers. */ }
  }
  return hostValues.some((value) => String(value || '').split(':')[0].toLowerCase().endsWith('.e2b.app'));
}

function secureCookie(request) {
  return isArenaPreviewRequest(request)
    || request.secure
    || request.headers['x-forwarded-proto'] === 'https'
    || process.env.NODE_ENV === 'production';
}

function cookieSameSite(request) {
  return isArenaPreviewRequest(request) ? 'SameSite=None' : 'SameSite=Lax';
}

export function sessionCookie(request, token, maxAgeSeconds) {
  const preview = isArenaPreviewRequest(request);
  const attributes = [`${SESSION_COOKIE}=${token}`, 'Path=/', 'HttpOnly', cookieSameSite(request)];
  if (Number.isFinite(maxAgeSeconds)) attributes.push(`Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`);
  if (secureCookie(request)) attributes.push('Secure');
  if (preview) attributes.push('Partitioned');
  return attributes.join('; ');
}

export function clearSessionCookie(request) {
  const preview = isArenaPreviewRequest(request);
  const attributes = [`${SESSION_COOKIE}=`, 'Path=/', 'HttpOnly', cookieSameSite(request), 'Max-Age=0'];
  if (secureCookie(request)) attributes.push('Secure');
  if (preview) attributes.push('Partitioned');
  return attributes.join('; ');
}
