import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

function dateOffset(days, hour = 18) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}

function seedDemoData(db) {
  const subjectCount = db.prepare('SELECT COUNT(*) AS count FROM subjects').get().count;
  if (subjectCount > 0) return;

  const insertSubject = db.prepare(
    'INSERT INTO subjects (id, name, color, exam_date, weekly_goal_minutes) VALUES (?, ?, ?, ?, ?)',
  );
  insertSubject.run('subject-math', 'Mathematics', '#35614d', dateOffset(6), 180);
  insertSubject.run('subject-science', 'Science', '#2c9d81', dateOffset(10), 150);

  const insertTask = db.prepare(
    `INSERT INTO tasks (id, subject_id, title, type, due_at, priority, estimated_minutes, status, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  insertTask.run('task-math-equations', 'subject-math', 'Practise two-step equations', 'revision', dateOffset(2), 'high', 25, 'todo', 'Try a few examples, then check your working.');
  insertTask.run('task-science-cells', 'subject-science', 'Revise plant and animal cells', 'homework', dateOffset(4), 'medium', 20, 'todo', 'Focus on the job of each cell part.');
  insertTask.run('task-math-fractions', 'subject-math', 'Review fractions practice', 'revision', dateOffset(1), 'medium', 35, 'todo', 'Spend time on the questions that felt difficult.');

  const insertNote = db.prepare(
    'INSERT INTO notes (id, subject_id, title, body, tags) VALUES (?, ?, ?, ?, ?)',
  );
  insertNote.run(
    'note-math-equations',
    'subject-math',
    'Solving two-step equations',
    'An equation is balanced when both sides have the same value. To solve 2x + 4 = 12, undo the addition first (subtract 4 from both sides), then undo multiplication (divide both sides by 2). Check your answer by substituting it back into the original equation.',
    'algebra,revision',
  );
  insertNote.run(
    'note-science-cells',
    'subject-science',
    'Plant and animal cells',
    'The nucleus contains genetic information and helps control cell activities. The cell membrane controls what enters and leaves. Plant cells also have a cell wall for support and chloroplasts that capture light for photosynthesis. Check your class notes for the exact level of detail your course expects.',
    'biology,cells',
  );

  const insertAttempt = db.prepare(
    'INSERT INTO quiz_attempts (id, subject_id, topic, score, total_questions, missed_topics, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  insertAttempt.run('attempt-math-sample', 'subject-math', 'Fractions', 3, 5, 'Equivalent fractions', dateOffset(-1, 16));
  insertAttempt.run('attempt-science-sample', 'subject-science', 'Cells', 4, 5, '', dateOffset(-2, 16));

  const insertGrade = db.prepare(`
    INSERT INTO grade_items (id, subject_id, title, score, weight, assessment_date)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertGrade.run('grade-math-equations', 'subject-math', 'Equation check', 84, 20, dateOffset(-4).slice(0, 10));
  insertGrade.run('grade-math-fractions', 'subject-math', 'Fractions practice', 76, 25, dateOffset(-2).slice(0, 10));
  insertGrade.run('grade-science-cells', 'subject-science', 'Cell parts check', 88, 30, dateOffset(-3).slice(0, 10));

  db.prepare(`
    INSERT INTO coaching_sessions (id, subject_id, title, day_of_week, start_minute, end_minute)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run('coaching-math-monday', 'subject-math', 'Math coaching', 1, 16 * 60, 17 * 60 + 30);
}

function migrateGradeSamples(db) {
  const { user_version: version } = db.prepare('PRAGMA user_version').get();
  if (version >= 1) return;

  const gradeCount = db.prepare('SELECT COUNT(*) AS count FROM grade_items').get().count;
  if (gradeCount === 0) {
    const insertGrade = db.prepare(`
      INSERT INTO grade_items (id, subject_id, title, score, weight, assessment_date)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    if (db.prepare('SELECT id FROM subjects WHERE id = ?').get('subject-math')) {
      insertGrade.run('grade-math-equations', 'subject-math', 'Equation check', 84, 20, dateOffset(-4).slice(0, 10));
      insertGrade.run('grade-math-fractions', 'subject-math', 'Fractions practice', 76, 25, dateOffset(-2).slice(0, 10));
    }
    if (db.prepare('SELECT id FROM subjects WHERE id = ?').get('subject-science')) {
      insertGrade.run('grade-science-cells', 'subject-science', 'Cell parts check', 88, 30, dateOffset(-3).slice(0, 10));
    }
  }
  db.exec('PRAGMA user_version = 1;');
}

export function createDatabase(filename = ':memory:') {
  if (filename !== ':memory:') {
    const absolutePath = resolve(filename);
    mkdirSync(dirname(absolutePath), { recursive: true });
    filename = absolutePath;
  }

  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS subjects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      color TEXT NOT NULL DEFAULT '#35614d',
      exam_date TEXT,
      weekly_goal_minutes INTEGER NOT NULL DEFAULT 0,
      archived INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'homework',
      due_at TEXT,
      planned_date TEXT,
      planned_start_minute INTEGER CHECK (planned_start_minute BETWEEN 0 AND 1439),
      priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
      estimated_minutes INTEGER NOT NULL DEFAULT 20 CHECK (estimated_minutes BETWEEN 1 AND 600),
      status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in-progress', 'done')),
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS coaching_sessions (
      id TEXT PRIMARY KEY,
      subject_id TEXT REFERENCES subjects(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
      start_minute INTEGER NOT NULL CHECK (start_minute BETWEEN 0 AND 1439),
      end_minute INTEGER NOT NULL CHECK (end_minute BETWEEN 1 AND 1440),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CHECK (end_minute > start_minute)
    );
    CREATE TABLE IF NOT EXISTS focus_sessions (
      id TEXT PRIMARY KEY,
      subject_id TEXT REFERENCES subjects(id) ON DELETE SET NULL,
      task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
      minutes_studied INTEGER NOT NULL CHECK (minutes_studied BETWEEN 1 AND 600),
      started_at TEXT NOT NULL,
      ended_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CHECK (ended_at > started_at)
    );
    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '',
      tags TEXT NOT NULL DEFAULT '',
      favorite INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS quiz_attempts (
      id TEXT PRIMARY KEY,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      topic TEXT NOT NULL DEFAULT '',
      score INTEGER NOT NULL CHECK (score >= 0),
      total_questions INTEGER NOT NULL CHECK (total_questions > 0),
      missed_topics TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS grade_items (
      id TEXT PRIMARY KEY,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      score REAL NOT NULL CHECK (score BETWEEN 0 AND 100),
      weight REAL NOT NULL CHECK (weight > 0 AND weight <= 100),
      assessment_date TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS tasks_subject_due ON tasks(subject_id, due_at);
    CREATE INDEX IF NOT EXISTS attempts_subject_created ON quiz_attempts(subject_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS focus_sessions_started_at ON focus_sessions(started_at DESC);
    CREATE INDEX IF NOT EXISTS grades_subject_date ON grade_items(subject_id, assessment_date DESC);
  `);

  const taskColumns = new Set(db.prepare('PRAGMA table_info(tasks)').all().map((column) => column.name));
  if (!taskColumns.has('planned_date')) db.exec('ALTER TABLE tasks ADD COLUMN planned_date TEXT');
  if (!taskColumns.has('planned_start_minute')) db.exec('ALTER TABLE tasks ADD COLUMN planned_start_minute INTEGER');

  seedDemoData(db);
  migrateGradeSamples(db);
  return db;
}
