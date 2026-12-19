import test from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from './database.js';
import { DEMO_ACCOUNT_HANDLE, DEMO_ACCOUNT_PASSWORD, ensureDemoAccount } from './demo-account.js';
import { verifyPassword } from './auth.js';

function restoreEnvironment(name, previous) {
  if (previous === undefined) delete process.env[name];
  else process.env[name] = previous;
}

test('seeds an idempotent demo account with its own sample workspace when enabled', async () => {
  const previous = process.env.ENABLE_DEMO_ACCOUNT;
  process.env.ENABLE_DEMO_ACCOUNT = 'true';
  const db = createDatabase(':memory:');

  try {
    const created = await ensureDemoAccount(db);
    assert.equal(created.handle, DEMO_ACCOUNT_HANDLE);
    const user = db.prepare('SELECT id, password_hash AS passwordHash FROM users WHERE handle = ?').get(DEMO_ACCOUNT_HANDLE);
    assert.equal(user.id, created.id);
    assert.equal(await verifyPassword(DEMO_ACCOUNT_PASSWORD, user.passwordHash), true);

    const counts = {
      subjects: db.prepare('SELECT COUNT(*) AS count FROM subjects WHERE user_id = ?').get(user.id).count,
      tasks: db.prepare('SELECT COUNT(*) AS count FROM tasks t JOIN subjects s ON s.id = t.subject_id WHERE s.user_id = ?').get(user.id).count,
      notes: db.prepare('SELECT COUNT(*) AS count FROM notes n JOIN subjects s ON s.id = n.subject_id WHERE s.user_id = ?').get(user.id).count,
      quizAttempts: db.prepare('SELECT COUNT(*) AS count FROM quiz_attempts q JOIN subjects s ON s.id = q.subject_id WHERE s.user_id = ?').get(user.id).count,
      grades: db.prepare('SELECT COUNT(*) AS count FROM grade_items g JOIN subjects s ON s.id = g.subject_id WHERE s.user_id = ?').get(user.id).count,
      coaching: db.prepare('SELECT COUNT(*) AS count FROM coaching_sessions WHERE user_id = ?').get(user.id).count,
    };
    assert.deepEqual(counts, { subjects: 6, tasks: 10, notes: 4, quizAttempts: 4, grades: 7, coaching: 2 });

    const repeated = await ensureDemoAccount(db);
    assert.deepEqual(repeated, created);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM users WHERE handle = ?').get(DEMO_ACCOUNT_HANDLE).count, 1);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM subjects WHERE user_id = ?').get(user.id).count, 6);
  } finally {
    db.close();
    restoreEnvironment('ENABLE_DEMO_ACCOUNT', previous);
  }
});

test('seeds the demo account for Vercel production deployments by default', async () => {
  const previous = {
    enable: process.env.ENABLE_DEMO_ACCOUNT,
    nodeEnv: process.env.NODE_ENV,
    vercel: process.env.VERCEL,
    vercelEnv: process.env.VERCEL_ENV,
  };
  delete process.env.ENABLE_DEMO_ACCOUNT;
  process.env.NODE_ENV = 'production';
  process.env.VERCEL = '1';
  delete process.env.VERCEL_ENV;
  const db = createDatabase(':memory:');

  try {
    const account = await ensureDemoAccount(db);
    assert.equal(account.handle, DEMO_ACCOUNT_HANDLE);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM subjects WHERE user_id = ?').get(account.id).count, 6);
  } finally {
    db.close();
    restoreEnvironment('ENABLE_DEMO_ACCOUNT', previous.enable);
    restoreEnvironment('NODE_ENV', previous.nodeEnv);
    restoreEnvironment('VERCEL', previous.vercel);
    restoreEnvironment('VERCEL_ENV', previous.vercelEnv);
  }
});

test('does not create the demo account when explicitly disabled', async () => {
  const previous = process.env.ENABLE_DEMO_ACCOUNT;
  process.env.ENABLE_DEMO_ACCOUNT = 'false';
  const db = createDatabase(':memory:');

  try {
    assert.equal(await ensureDemoAccount(db), null);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM users').get().count, 0);
  } finally {
    db.close();
    restoreEnvironment('ENABLE_DEMO_ACCOUNT', previous);
  }
});
