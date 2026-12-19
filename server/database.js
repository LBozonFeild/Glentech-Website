import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import caieSubjectCatalog from '../shared/caie-olevel-subjects.json' with { type: 'json' };

const caieSubjectNames = new Map(caieSubjectCatalog.subjects.map(({ name }) => [name.toLocaleLowerCase(), name]));
const legacySubjectAliases = new Map([
  ['additional mathematics', 'mathematics - additional'],
  ['mathematics', 'mathematics (syllabus d)'],
  ['science', 'science - combined'],
]);

function dateOffset(days, hour = 18) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}

export function seedDemoData(db, userId = null) {
  const subjectCount = db.prepare('SELECT COUNT(*) AS count FROM subjects WHERE user_id IS ? AND archived = 0').get(userId).count;
  if (subjectCount > 0) return;

  const subjectId = (legacyId) => userId && db.prepare('SELECT 1 FROM subjects WHERE id = ?').get(legacyId)
    ? randomUUID()
    : legacyId;
  const recordId = (table, legacyId) => userId && db.prepare(`SELECT 1 FROM ${table} WHERE id = ?`).get(legacyId)
    ? randomUUID()
    : legacyId;
  const mathId = subjectId('subject-math');
  const biologyId = subjectId('subject-biology');

  const insertSubject = db.prepare(`
    INSERT INTO subjects (id, user_id, name, color, exam_date, weekly_goal_minutes)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertSubject.run(mathId, userId, 'Mathematics (Syllabus D)', '#35614d', dateOffset(6), 180);
  insertSubject.run(biologyId, userId, 'Biology', '#2c9d81', dateOffset(10), 150);

  const insertTask = db.prepare(
    `INSERT INTO tasks (id, subject_id, title, type, due_at, priority, estimated_minutes, status, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  insertTask.run(recordId('tasks', 'task-math-equations'), mathId, 'Practise two-step equations', 'revision', dateOffset(2), 'high', 25, 'todo', 'Try a few examples, then check your working.');
  insertTask.run(recordId('tasks', 'task-biology-cells'), biologyId, 'Revise plant and animal cells', 'homework', dateOffset(4), 'medium', 20, 'todo', 'Focus on the job of each cell part.');
  insertTask.run(recordId('tasks', 'task-math-fractions'), mathId, 'Review fractions practice', 'revision', dateOffset(1), 'medium', 35, 'todo', 'Spend time on the questions that felt difficult.');

  const insertNote = db.prepare(
    'INSERT INTO notes (id, subject_id, title, body, tags) VALUES (?, ?, ?, ?, ?)',
  );
  insertNote.run(
    recordId('notes', 'note-math-equations'),
    mathId,
    'Solving two-step equations',
    'An equation is balanced when both sides have the same value. To solve 2x + 4 = 12, undo the addition first (subtract 4 from both sides), then undo multiplication (divide both sides by 2). Check your answer by substituting it back into the original equation.',
    'algebra,revision',
  );
  insertNote.run(
    recordId('notes', 'note-biology-cells'),
    biologyId,
    'Plant and animal cells',
    'The nucleus contains genetic information and helps control cell activities. The cell membrane controls what enters and leaves. Plant cells also have a cell wall for support and chloroplasts that capture light for photosynthesis. Check your class notes for the exact level of detail your course expects.',
    'biology,cells',
  );

  const insertAttempt = db.prepare(
    'INSERT INTO quiz_attempts (id, subject_id, topic, score, total_questions, missed_topics, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  insertAttempt.run(recordId('quiz_attempts', 'attempt-math-sample'), mathId, 'Fractions', 3, 5, 'Equivalent fractions', dateOffset(-1, 16));
  insertAttempt.run(recordId('quiz_attempts', 'attempt-biology-sample'), biologyId, 'Cells', 4, 5, '', dateOffset(-2, 16));

  const insertGrade = db.prepare(`
    INSERT INTO grade_items (id, subject_id, title, score, weight, assessment_date)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertGrade.run(recordId('grade_items', 'grade-math-equations'), mathId, 'Equation check', 84, 20, dateOffset(-4).slice(0, 10));
  insertGrade.run(recordId('grade_items', 'grade-math-fractions'), mathId, 'Fractions practice', 76, 25, dateOffset(-2).slice(0, 10));
  insertGrade.run(recordId('grade_items', 'grade-biology-cells'), biologyId, 'Cell parts check', 88, 30, dateOffset(-3).slice(0, 10));

  db.prepare(`
    INSERT INTO coaching_sessions (id, user_id, subject_id, title, day_of_week, start_minute, end_minute)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(recordId('coaching_sessions', 'coaching-math-monday'), userId, mathId, 'Math coaching', 1, 16 * 60, 17 * 60 + 30);
}

export function seedDemoAccountExtras(db, userId) {
  const getOrCreateSubject = (name, color, examOffset, goal) => {
    const existing = db.prepare('SELECT id FROM subjects WHERE user_id = ? AND name = ?').get(userId, name);
    if (existing) return existing.id;
    const id = `demo-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    db.prepare(`INSERT OR IGNORE INTO subjects (id, user_id, name, color, exam_date, weekly_goal_minutes)
      VALUES (?, ?, ?, ?, ?, ?)`).run(id, userId, name, color, dateOffset(examOffset).slice(0, 10), goal);
    return db.prepare('SELECT id FROM subjects WHERE user_id = ? AND name = ?').get(userId, name).id;
  };
  const chemistryId = getOrCreateSubject('Chemistry', '#c9825c', 18, 150);
  const physicsId = getOrCreateSubject('Physics', '#6d82b7', 24, 120);
  const englishId = getOrCreateSubject('English Language', '#9b6f83', 20, 120);
  const computerScienceId = getOrCreateSubject('Computer Science', '#617d9a', 26, 150);
  const bangladeshStudiesId = getOrCreateSubject('Bangladesh Studies', '#4b9275', 30, 90);
  const economicsId = getOrCreateSubject('Economics', '#ad8650', 34, 90);
  const mathId = db.prepare('SELECT id FROM subjects WHERE user_id = ? AND name LIKE ?').get(userId, 'Mathematics%')?.id;
  const biologyId = db.prepare('SELECT id FROM subjects WHERE user_id = ? AND name = ?').get(userId, 'Biology')?.id;

  const tasks = [
    ['demo-task-chemistry-bonding', chemistryId, 'Draw ionic bonding diagrams', 'revision', dateOffset(3), 'high', 30, 'todo', 'Show electron transfer clearly and label each ion.'],
    ['demo-task-chemistry-acids', chemistryId, 'Practise acid and alkali equations', 'homework', dateOffset(7), 'medium', 25, 'todo', 'Balance each equation and check the state symbols.'],
    ['demo-task-physics-circuits', physicsId, 'Review series and parallel circuits', 'revision', dateOffset(5), 'medium', 30, 'todo', 'Compare current, potential difference, and resistance.'],
    ['demo-task-english-summary', englishId, 'Practise a concise summary', 'homework', dateOffset(6), 'medium', 25, 'todo', 'Select key points and express them in your own words.'],
    ['demo-task-computing-binary', computerScienceId, 'Convert between binary and denary', 'revision', dateOffset(8), 'high', 20, 'todo', 'Show each place-value step in your working.'],
    ['demo-task-bangladesh-history', bangladeshStudiesId, 'Build a timeline of key events', 'revision', dateOffset(9), 'medium', 30, 'todo', 'Add dates and one cause or consequence for each event.'],
    ['demo-task-economics-demand', economicsId, 'Explain a shift in demand', 'homework', dateOffset(11), 'low', 20, 'todo', 'Use a labelled diagram and a real-world example.'],
    ['demo-task-biology-photosynthesis', biologyId, 'Summarise photosynthesis factors', 'revision', dateOffset(1), 'low', 20, 'todo', 'Include light intensity, carbon dioxide, and temperature.'],
    ['demo-task-math-ratio', mathId, 'Complete ratio warm-up', 'revision', dateOffset(-2), 'medium', 15, 'done', 'Convert each ratio to its simplest form.'],
  ];
  const insertTask = db.prepare(`INSERT OR IGNORE INTO tasks
    (id, subject_id, title, type, due_at, priority, estimated_minutes, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  for (const task of tasks) if (task[1]) insertTask.run(...task);

  const notes = [
    ['demo-note-chemistry-bonding', chemistryId, 'Ionic bonding quick recap', 'Ionic bonding forms when electrons transfer from one atom to another. The resulting positive and negative ions attract in a giant lattice. Explain the electron transfer and the electrostatic attraction.', 'chemistry,bonding'],
    ['demo-note-physics-circuits', physicsId, 'Circuit rules', 'In a series circuit, current is the same at each point and potential difference is shared. In a parallel circuit, each branch has the same potential difference and the current splits between branches.', 'physics,electricity'],
  ];
  const insertNote = db.prepare('INSERT OR IGNORE INTO notes (id, subject_id, title, body, tags) VALUES (?, ?, ?, ?, ?)');
  for (const note of notes) insertNote.run(...note);

  const attempts = [
    ['demo-quiz-chemistry-bonding', chemistryId, 'Ionic bonding', 6, 8, 'Dot-and-cross diagrams', dateOffset(-1, 15)],
    ['demo-quiz-physics-circuits', physicsId, 'Electric circuits', 5, 7, 'Potential difference in parallel circuits', dateOffset(-3, 15)],
  ];
  const insertAttempt = db.prepare('INSERT OR IGNORE INTO quiz_attempts (id, subject_id, topic, score, total_questions, missed_topics, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (const attempt of attempts) insertAttempt.run(...attempt);

  const grades = [
    ['demo-grade-chemistry-bonding', chemistryId, 'Bonding quiz', 81, 20, dateOffset(-3).slice(0, 10)],
    ['demo-grade-chemistry-equations', chemistryId, 'Equation practice', 74, 25, dateOffset(-1).slice(0, 10)],
    ['demo-grade-physics-circuits', physicsId, 'Circuits checkpoint', 79, 30, dateOffset(-5).slice(0, 10)],
    ['demo-grade-biology-cells', biologyId, 'Cell structures review', 92, 20, dateOffset(-1).slice(0, 10)],
  ];
  const insertGrade = db.prepare('INSERT OR IGNORE INTO grade_items (id, subject_id, title, score, weight, assessment_date) VALUES (?, ?, ?, ?, ?, ?)');
  for (const grade of grades) if (grade[1]) insertGrade.run(...grade);

  db.prepare(`INSERT OR IGNORE INTO coaching_sessions
    (id, user_id, subject_id, title, day_of_week, start_minute, end_minute)
    VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run('demo-coaching-chemistry-thursday', userId, chemistryId, 'Chemistry coaching', 4, 15 * 60, 16 * 60);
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

function tableColumns(db, table) {
  return new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((column) => column.name));
}

function legacyHandle(email, name, usedHandles) {
  const localPart = String(email ?? '').split('@', 1)[0];
  const source = localPart || String(name ?? '');
  const normalized = source.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  let base = normalized
    .replace(/[^a-z0-9._-]+/g, '_')
    .replace(/^[^a-z0-9]+/, '')
    .replace(/[^a-z0-9]+$/, '')
    .slice(0, 24);
  if (base.length < 3) base = `${base || 'student'}01`.slice(0, 24);

  let handle = base;
  let suffix = 1;
  while (usedHandles.has(handle.toLowerCase())) {
    suffix += 1;
    const suffixText = `_${suffix}`;
    handle = `${base.slice(0, 24 - suffixText.length)}${suffixText}`;
  }
  usedHandles.add(handle.toLowerCase());
  return handle;
}

function migrateUserHandles(db) {
  const columns = tableColumns(db, 'users');
  if (columns.has('handle')) return;

  const nameColumn = columns.has('name') ? 'name' : "''";
  const emailColumn = columns.has('email') ? 'email' : "''";
  const createdAtColumn = columns.has('created_at') ? 'created_at' : 'CURRENT_TIMESTAMP';
  const users = db.prepare(`
    SELECT id, ${nameColumn} AS name, ${emailColumn} AS email,
           password_hash AS passwordHash, ${createdAtColumn} AS createdAt
      FROM users ORDER BY id
  `).all();
  const usedHandles = new Set();
  const migratedUsers = users.map((user) => ({
    ...user,
    handle: legacyHandle(user.email, user.name, usedHandles),
  }));

  db.exec('PRAGMA foreign_keys = OFF;');
  try {
    db.exec('BEGIN IMMEDIATE;');
    db.exec(`
      CREATE TABLE users_new (
        id TEXT PRIMARY KEY,
        handle TEXT NOT NULL COLLATE NOCASE UNIQUE,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    const insertUser = db.prepare(`
      INSERT INTO users_new (id, handle, password_hash, created_at)
      VALUES (?, ?, ?, ?)
    `);
    for (const user of migratedUsers) {
      insertUser.run(user.id, user.handle, user.passwordHash, user.createdAt ?? new Date().toISOString());
    }
    db.exec('DROP TABLE users; ALTER TABLE users_new RENAME TO users; COMMIT;');
  } catch (error) {
    try { db.exec('ROLLBACK;'); } catch { /* No migration transaction remains to roll back. */ }
    throw error;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

function migrateOwnershipColumns(db) {
  if (!tableColumns(db, 'subjects').has('user_id')) {
    db.exec('PRAGMA foreign_keys = OFF;');
    try {
      db.exec(`
        BEGIN;
        CREATE TABLE subjects_new (
          id TEXT PRIMARY KEY,
          user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          color TEXT NOT NULL DEFAULT '#35614d',
          exam_date TEXT,
          weekly_goal_minutes INTEGER NOT NULL DEFAULT 0,
          archived INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          UNIQUE (user_id, name)
        );
        INSERT INTO subjects_new (id, name, color, exam_date, weekly_goal_minutes, archived, created_at)
          SELECT id, name, color, exam_date, weekly_goal_minutes, archived, created_at FROM subjects;
        DROP TABLE subjects;
        ALTER TABLE subjects_new RENAME TO subjects;
        COMMIT;
      `);
    } catch (error) {
      try { db.exec('ROLLBACK;'); } catch { /* No transaction remains to roll back. */ }
      throw error;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  for (const table of ['coaching_sessions', 'focus_sessions']) {
    if (!tableColumns(db, table).has('user_id')) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE;`);
    }
  }
}

function migrateSubjectCatalog(db) {
  const subjects = db.prepare('SELECT id, user_id AS userId, name, archived FROM subjects ORDER BY created_at, id').all();
  const collision = db.prepare(`
    SELECT id FROM subjects
     WHERE user_id IS ? AND name = ? COLLATE NOCASE AND id != ?
  `);
  const rename = db.prepare('UPDATE subjects SET name = ? WHERE id = ?');
  const archive = db.prepare('UPDATE subjects SET archived = 1 WHERE id = ?');

  for (const subject of subjects) {
    const normalizedName = String(subject.name).trim().toLocaleLowerCase();
    const canonicalName = caieSubjectNames.get(normalizedName)
      ?? caieSubjectNames.get(legacySubjectAliases.get(normalizedName));
    if (!canonicalName || collision.get(subject.userId, canonicalName, subject.id)) {
      if (!subject.archived) archive.run(subject.id);
      continue;
    }
    if (subject.name !== canonicalName) rename.run(canonicalName, subject.id);
  }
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
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      handle TEXT NOT NULL COLLATE NOCASE UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS subjects (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#35614d',
      exam_date TEXT,
      weekly_goal_minutes INTEGER NOT NULL DEFAULT 0,
      archived INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (user_id, name)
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
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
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
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      subject_id TEXT REFERENCES subjects(id) ON DELETE SET NULL,
      task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
      minutes_studied INTEGER NOT NULL CHECK (minutes_studied BETWEEN 1 AND 600),
      started_at TEXT NOT NULL,
      ended_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CHECK (ended_at > started_at)
    );
    CREATE TABLE IF NOT EXISTS school_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 4),
      start_minute INTEGER NOT NULL CHECK (start_minute BETWEEN 0 AND 1439),
      end_minute INTEGER NOT NULL CHECK (end_minute BETWEEN 1 AND 1440),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (user_id, day_of_week),
      CHECK (end_minute > start_minute)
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
    CREATE INDEX IF NOT EXISTS sessions_user_expiry ON sessions(user_id, expires_at);
  `);

  migrateUserHandles(db);
  migrateOwnershipColumns(db);
  migrateSubjectCatalog(db);

  const taskColumns = tableColumns(db, 'tasks');
  if (!taskColumns.has('planned_date')) db.exec('ALTER TABLE tasks ADD COLUMN planned_date TEXT');
  if (!taskColumns.has('planned_start_minute')) db.exec('ALTER TABLE tasks ADD COLUMN planned_start_minute INTEGER');

  db.exec(`
    CREATE INDEX IF NOT EXISTS subjects_user_name ON subjects(user_id, name);
    CREATE INDEX IF NOT EXISTS coaching_user_day ON coaching_sessions(user_id, day_of_week, start_minute);
    CREATE INDEX IF NOT EXISTS school_user_day ON school_sessions(user_id, day_of_week, start_minute);
    CREATE INDEX IF NOT EXISTS focus_user_started ON focus_sessions(user_id, started_at DESC);
  `);

  migrateGradeSamples(db);
  db.exec('PRAGMA user_version = 2;');
  return db;
}
