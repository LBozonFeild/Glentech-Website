import { hashPassword } from './auth.js';
import { seedDemoAccountExtras, seedDemoData } from './database.js';

export const DEMO_ACCOUNT_HANDLE = 'studyspace_demo';
export const DEMO_ACCOUNT_PASSWORD = 'StudySpaceDemo2026!';
export const DEMO_ACCOUNT_ID = 'c46f92bc-e24f-4b18-b4df-ffb139eef313';

export async function ensureDemoAccount(db) {
  const isVercel = process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
  if (
    process.env.ENABLE_DEMO_ACCOUNT === 'false'
    || (process.env.NODE_ENV === 'production' && process.env.ENABLE_DEMO_ACCOUNT !== 'true' && !isVercel)
  ) {
    return null;
  }

  let demoUser = db.prepare('SELECT id FROM users WHERE handle = ?').get(DEMO_ACCOUNT_HANDLE);
  const passwordHash = demoUser ? null : await hashPassword(DEMO_ACCOUNT_PASSWORD);

  db.exec('BEGIN IMMEDIATE;');
  try {
    demoUser = db.prepare('SELECT id FROM users WHERE handle = ?').get(DEMO_ACCOUNT_HANDLE);
    if (!demoUser) {
      demoUser = { id: DEMO_ACCOUNT_ID };
      const usablePasswordHash = passwordHash ?? await hashPassword(DEMO_ACCOUNT_PASSWORD);
      db.prepare('INSERT INTO users (id, handle, password_hash) VALUES (?, ?, ?)')
        .run(demoUser.id, DEMO_ACCOUNT_HANDLE, usablePasswordHash);
    }
    seedDemoData(db, demoUser.id);
    seedDemoAccountExtras(db, demoUser.id);
    db.exec('COMMIT;');
  } catch (error) {
    try { db.exec('ROLLBACK;'); } catch { /* No transaction remains to roll back. */ }
    throw error;
  }

  return { id: demoUser.id, handle: DEMO_ACCOUNT_HANDLE };
}
