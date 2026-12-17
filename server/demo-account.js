import { randomUUID } from 'node:crypto';
import { hashPassword } from './auth.js';
import { seedDemoData } from './database.js';

export const DEMO_ACCOUNT_EMAIL = 'demo@studyspace.local';
export const DEMO_ACCOUNT_PASSWORD = 'StudySpaceDemo2026!';

export async function ensureDemoAccount(db) {
  const isVercel = process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
  if (
    process.env.ENABLE_DEMO_ACCOUNT === 'false'
    || (process.env.NODE_ENV === 'production' && process.env.ENABLE_DEMO_ACCOUNT !== 'true' && !isVercel)
  ) {
    return null;
  }

  let demoUser = db.prepare('SELECT id FROM users WHERE email = ?').get(DEMO_ACCOUNT_EMAIL);
  const passwordHash = demoUser ? null : await hashPassword(DEMO_ACCOUNT_PASSWORD);

  db.exec('BEGIN IMMEDIATE;');
  try {
    demoUser = db.prepare('SELECT id FROM users WHERE email = ?').get(DEMO_ACCOUNT_EMAIL);
    if (!demoUser) {
      demoUser = { id: randomUUID() };
      const usablePasswordHash = passwordHash ?? await hashPassword(DEMO_ACCOUNT_PASSWORD);
      db.prepare('INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)')
        .run(demoUser.id, 'StudySpace Demo', DEMO_ACCOUNT_EMAIL, usablePasswordHash);
    }
    seedDemoData(db, demoUser.id);
    db.exec('COMMIT;');
  } catch (error) {
    try { db.exec('ROLLBACK;'); } catch { /* No transaction remains to roll back. */ }
    throw error;
  }

  return { id: demoUser.id, email: DEMO_ACCOUNT_EMAIL };
}
