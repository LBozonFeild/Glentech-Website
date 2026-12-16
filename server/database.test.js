import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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

test('migrates legacy subject ownership without breaking existing task references', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'study-space-ownership-migration-'));
  const filename = path.join(directory, 'legacy.sqlite');
  try {
    const legacy = new DatabaseSync(filename);
    legacy.exec(`
      CREATE TABLE subjects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        color TEXT NOT NULL DEFAULT '#35614d',
        exam_date TEXT,
        weekly_goal_minutes INTEGER NOT NULL DEFAULT 0,
        archived INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      INSERT INTO subjects (id, name) VALUES ('legacy-math', 'Mathematics');
      INSERT INTO subjects (id, name) VALUES ('legacy-science', 'Science');
      INSERT INTO subjects (id, name) VALUES ('legacy-igcse', 'Physical Science');
      CREATE TABLE tasks (
        id TEXT PRIMARY KEY,
        subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'homework',
        due_at TEXT,
        planned_date TEXT,
        planned_start_minute INTEGER,
        priority TEXT NOT NULL DEFAULT 'medium',
        estimated_minutes INTEGER NOT NULL DEFAULT 20,
        status TEXT NOT NULL DEFAULT 'todo',
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      INSERT INTO tasks (id, subject_id, title) VALUES ('legacy-task', 'legacy-math', 'Keep this record');
      INSERT INTO tasks (id, subject_id, title) VALUES ('legacy-igcse-task', 'legacy-igcse', 'Preserve archived data');
    `);
    legacy.close();

    const migrated = createDatabase(filename);
    const subject = migrated.prepare('SELECT id, user_id, name FROM subjects WHERE id = ?').get('legacy-math');
    const science = migrated.prepare('SELECT name, archived FROM subjects WHERE id = ?').get('legacy-science');
    const outsideQualification = migrated.prepare('SELECT name, archived FROM subjects WHERE id = ?').get('legacy-igcse');
    const task = migrated.prepare('SELECT id, subject_id, title FROM tasks WHERE id = ?').get('legacy-task');
    const preservedTask = migrated.prepare('SELECT subject_id, title FROM tasks WHERE id = ?').get('legacy-igcse-task');
    assert.equal(subject.user_id, null);
    assert.equal(subject.name, 'Mathematics (Syllabus D)');
    assert.equal(task.subject_id, subject.id);
    assert.equal(task.title, 'Keep this record');
    assert.equal(science.name, 'Science - Combined');
    assert.equal(science.archived, 0);
    assert.equal(outsideQualification.name, 'Physical Science');
    assert.equal(outsideQualification.archived, 1);
    assert.equal(preservedTask.subject_id, 'legacy-igcse');
    assert.equal(preservedTask.title, 'Preserve archived data');
    assert.deepEqual(migrated.prepare('PRAGMA foreign_key_check').all(), []);
    migrated.close();
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('grade examples migrate once for a legacy workspace without assigning its records to a student', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'study-space-grade-migration-'));
  const filename = path.join(directory, 'test.sqlite');
  try {
    const existing = createDatabase(filename);
    existing.prepare('INSERT INTO subjects (id, name, color) VALUES (?, ?, ?)')
      .run('subject-math', 'Mathematics', '#35614d');
    existing.prepare('INSERT INTO subjects (id, name, color) VALUES (?, ?, ?)')
      .run('subject-science', 'Science', '#2c9d81');
    existing.prepare('DELETE FROM grade_items').run();
    existing.exec('PRAGMA user_version = 0');
    existing.close();

    const migrated = createDatabase(filename);
    assert.equal(migrated.prepare('SELECT COUNT(*) AS count FROM grade_items').get().count, 3);
    assert.equal(migrated.prepare('SELECT COUNT(*) AS count FROM subjects WHERE user_id IS NULL').get().count, 2);
    migrated.prepare('DELETE FROM grade_items').run();
    migrated.close();

    const reopened = createDatabase(filename);
    assert.equal(reopened.prepare('SELECT COUNT(*) AS count FROM grade_items').get().count, 0);
    reopened.close();
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
