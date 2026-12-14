import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createDatabase } from './database.js';

test('SQLite records survive closing and reopening the database', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'study-space-'));
  const filename = path.join(directory, 'test.sqlite');
  try {
    const first = createDatabase(filename);
    first.prepare('INSERT INTO subjects (id, name, color) VALUES (?, ?, ?)')
      .run('subject-persist-test', 'Geography', '#6688aa');
    first.close();

    const second = createDatabase(filename);
    const saved = second.prepare('SELECT name, color FROM subjects WHERE id = ?').get('subject-persist-test');
    assert.equal(saved.name, 'Geography');
    assert.equal(saved.color, '#6688aa');
    second.close();
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('grade examples migrate once for an existing fictional demo database', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'study-space-grade-migration-'));
  const filename = path.join(directory, 'test.sqlite');
  try {
    const existing = createDatabase(filename);
    existing.prepare('DELETE FROM grade_items').run();
    existing.exec('PRAGMA user_version = 0');
    existing.close();

    const migrated = createDatabase(filename);
    assert.equal(migrated.prepare('SELECT COUNT(*) AS count FROM grade_items').get().count, 3);
    migrated.prepare('DELETE FROM grade_items').run();
    migrated.close();

    const reopened = createDatabase(filename);
    assert.equal(reopened.prepare('SELECT COUNT(*) AS count FROM grade_items').get().count, 0);
    reopened.close();
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
