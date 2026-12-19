import { randomUUID } from 'node:crypto';
import express from 'express';
import {
  clearSessionCookie,
  hashPassword,
  hashSessionToken,
  isArenaPreviewRequest,
  newSessionToken,
  readSessionToken,
  sessionCookie,
  verifyPassword,
} from './auth.js';
import { seedDemoData } from './database.js';
import { choosePracticeFocus } from './practice-focus.js';
import { summarizeGrades } from './grade-tracker.js';
import { recommendStudyPlan } from './study-plan.js';
import { generateGeminiCoachingNote, GeminiCoachError } from './gemini-coach.js';
import { generatePracticeFromNotes } from './gemini-practice.js';
import { generateTeachBackFeedback } from './gemini-teachback.js';
import { explainSavedNote } from './gemini-explain.js';
import caieSubjectCatalog from '../shared/caie-olevel-subjects.json' with { type: 'json' };

class InputError extends Error {}
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Resource ceilings so a single client cannot flood the demo database.
const MAX_SUBJECTS = 500;
const MAX_TASKS = 5000;
const MAX_NOTES = 2000;
const MAX_GRADES = 2000;
const MAX_QUIZ_ATTEMPTS = 5000;
const MAX_COACHING = 200;
const MAX_ACTIVE_FOCUS = 50;
const PERSISTENT_SESSION_EXPIRY = '9999-12-31T23:59:59.999Z';
const PERSISTENT_COOKIE_MAX_AGE = 10 * 365 * 24 * 60 * 60;
const caieSubjectNames = new Map(caieSubjectCatalog.subjects.map(({ name }) => [name.toLocaleLowerCase(), name]));

// In-memory fixed-window rate limiter keyed by client address. Only mutating
// requests are throttled; reads are left unlimited so normal browsing never trips it.
// Disabled under test so the backend test suite is deterministic.
const rateWindows = new Map();
function rateLimit(maxPerMinute, scope = 'api') {
  return (request, _response, next) => {
    if (process.env.NODE_ENV === 'test') return next();
    if (request.method === 'GET' || request.method === 'HEAD' || request.method === 'OPTIONS') return next();
    const key = `${scope}:${request.ip || request.socket?.remoteAddress || 'unknown'}`;
    const windowStart = Date.now() - 60_000;
    const hits = (rateWindows.get(key) || []).filter((time) => time > windowStart);
    rateWindows.set(key, hits);
    if (hits.length >= maxPerMinute) {
      return next(new HttpError(429, 'Too many changes in a short time. Please slow down and try again in a minute.'));
    }
    hits.push(Date.now());
    next();
  };
}

// Active focus sessions are tracked on the server so elapsed study time
// cannot be forged by the client (the browser only holds an opaque token).
const activeFocusSessions = new Map();

function countRows(db, table, userId) {
  const queries = {
    subjects: 'SELECT COUNT(*) AS c FROM subjects WHERE user_id = ? AND archived = 0',
    tasks: 'SELECT COUNT(*) AS c FROM tasks t JOIN subjects s ON s.id = t.subject_id WHERE s.user_id = ? AND s.archived = 0',
    notes: 'SELECT COUNT(*) AS c FROM notes n JOIN subjects s ON s.id = n.subject_id WHERE s.user_id = ? AND s.archived = 0',
    grades: 'SELECT COUNT(*) AS c FROM grade_items g JOIN subjects s ON s.id = g.subject_id WHERE s.user_id = ? AND s.archived = 0',
    quiz_attempts: 'SELECT COUNT(*) AS c FROM quiz_attempts q JOIN subjects s ON s.id = q.subject_id WHERE s.user_id = ? AND s.archived = 0',
    coaching_sessions: 'SELECT COUNT(*) AS c FROM coaching_sessions WHERE user_id = ?',
  };
  const query = queries[table];
  if (!query) throw new Error(`Unknown user-owned table: ${table}`);
  return db.prepare(query).get(userId).c;
}

function statusMessage(status) {
  return ({
    400: 'Bad request',
    401: 'Sign in required',
    403: 'Forbidden',
    404: 'Not found',
    409: 'Conflict',
    413: 'Payload too large',
    429: 'Too many requests',
    500: 'Server error',
  })[status] || 'Error';
}

function errorPageHtml(status, title, message) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>StudySpace · ${status}</title>
    <style>
      :root { color-scheme: light dark; }
      body { margin: 0; min-height: 100vh; display: grid; place-items: center;
        font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
        background: #f7f8fc; color: #2a2d3a; }
      .card { max-width: 32rem; padding: 2.5rem; text-align: center; }
      .badge { display: inline-grid; place-items: center; width: 4rem; height: 4rem;
        border-radius: 1rem; background: #6d63d9; color: #fff; font-size: 1.5rem; margin-bottom: 1rem; }
      h1 { margin: 0 0 0.5rem; font-size: 1.5rem; }
      p { margin: 0; color: #5a5f72; line-height: 1.5; }
      a { color: #6d63d9; }
    </style>
  </head>
  <body>
    <main class="card">
      <div class="badge">${status}</div>
      <h1>${title}</h1>
      <p>${message}</p>
    </main>
  </body>
</html>`;
}

function requiredText(value, label, maxLength = 120) {
  if (typeof value !== 'string' || !value.trim()) throw new InputError(`${label} is required.`);
  const text = value.trim();
  if (text.length > maxLength) throw new InputError(`${label} must be ${maxLength} characters or fewer.`);
  return text;
}

function caieSubjectName(value) {
  const name = requiredText(value, 'Subject', 60);
  const canonicalName = caieSubjectNames.get(name.toLocaleLowerCase());
  if (!canonicalName) throw new InputError('Choose a subject from the CAIE O Level subject list.');
  return canonicalName;
}

function optionalText(value, label, maxLength = 500) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw new InputError(`${label} must be text.`);
  const text = value.trim();
  if (text.length > maxLength) throw new InputError(`${label} must be ${maxLength} characters or fewer.`);
  return text;
}

function optionalDate(value, label) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) throw new InputError(`${label} must be a valid date.`);
  return new Date(value).toISOString();
}

function timestampValue(value, label) {
  if (typeof value !== 'string' || !value.trim() || !Number.isFinite(Date.parse(value))) {
    throw new InputError(`${label} must be a valid date and time.`);
  }
  return new Date(value).toISOString();
}

function boundedInteger(value, label, min, max, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    throw new InputError(`${label} must be a whole number from ${min} to ${max}.`);
  }
  return number;
}

function boundedNumber(value, label, min, max, fallback) {
  if (value === undefined || value === null || value === '') {
    if (fallback !== undefined) return fallback;
    throw new InputError(`${label} is required.`);
  }
  if (typeof value !== 'number' && typeof value !== 'string') throw new InputError(`${label} must be a number from ${min} to ${max}.`);
  if (typeof value === 'string' && !value.trim()) throw new InputError(`${label} must be a number from ${min} to ${max}.`);
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) {
    throw new InputError(`${label} must be a number from ${min} to ${max}.`);
  }
  return Math.round((number + Number.EPSILON) * 10) / 10;
}

function priorityValue(value, fallback = 'medium') {
  const priority = value ?? fallback;
  if (!['low', 'medium', 'high'].includes(priority)) throw new InputError('Priority must be low, medium, or high.');
  return priority;
}

function taskStatus(value, fallback = 'todo') {
  const status = value ?? fallback;
  if (!['todo', 'in-progress', 'done'].includes(status)) throw new InputError('Status must be todo, in-progress, or done.');
  return status;
}

function taskType(value, fallback = 'homework') {
  const type = value ?? fallback;
  if (!['homework', 'test', 'revision', 'project', 'other'].includes(type)) {
    throw new InputError('Task type must be homework, test, revision, project, or other.');
  }
  return type;
}

function colorValue(value, fallback = '#35614d') {
  const color = value ?? fallback;
  if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) throw new InputError('Color must be a six-digit hex value.');
  return color;
}

function dateOnlyValue(value, label = 'Study date') {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new InputError(`${label} must be a valid date.`);
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new InputError(`${label} must be a valid date.`);
  return value;
}

function timeToMinute(value, label) {
  if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new InputError(`${label} must use 24-hour time (HH:mm).`);
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

function minuteToTime(value) {
  if (value === null || value === undefined) return null;
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

function plannedSlot(dateValue, timeValue, estimatedMinutes) {
  const plannedDate = dateOnlyValue(dateValue);
  if (!plannedDate && !timeValue) return { plannedDate: null, plannedStartMinute: null };
  if (!plannedDate || !timeValue) throw new InputError('Provide both a study date and start time, or leave both blank.');
  const plannedStartMinute = timeToMinute(timeValue, 'Study start time');
  if (plannedStartMinute + estimatedMinutes > 1440) throw new InputError('The planned study slot must finish before midnight.');
  return { plannedDate, plannedStartMinute };
}

function getSubject(db, id, userId, includeArchived = false) {
  const archivedFilter = includeArchived ? '' : ' AND archived = 0';
  return db.prepare(`
    SELECT id, name, color, exam_date AS examDate, weekly_goal_minutes AS weeklyGoalMinutes, archived
      FROM subjects WHERE id = ? AND user_id = ?${archivedFilter}
  `).get(id, userId);
}

function coachingConflicts(db, task, userId) {
  if (!task.plannedDate || task.plannedStartMinute === null || task.plannedStartMinute === undefined) return [];
  const dayOfWeek = new Date(`${task.plannedDate}T00:00:00.000Z`).getUTCDay();
  const taskEndMinute = task.plannedStartMinute + task.estimatedMinutes;
  return db.prepare(`
    SELECT c.id, CASE WHEN s.id IS NOT NULL THEN c.subject_id ELSE NULL END AS subjectId, s.name AS subjectName, c.title,
           c.day_of_week AS dayOfWeek, c.start_minute AS startMinute, c.end_minute AS endMinute
      FROM coaching_sessions c LEFT JOIN subjects s ON s.id = c.subject_id AND s.archived = 0
     WHERE c.user_id = ? AND c.day_of_week = ? AND c.start_minute < ? AND c.end_minute > ?
     ORDER BY c.start_minute
  `).all(userId, dayOfWeek, taskEndMinute, task.plannedStartMinute).map((session) => ({
    id: session.id,
    subjectId: session.subjectId,
    subjectName: session.subjectName,
    title: session.title,
    dayOfWeek: session.dayOfWeek,
    startTime: minuteToTime(session.startMinute),
    endTime: minuteToTime(session.endMinute),
  }));
}

function schoolConflicts(db, task, userId) {
  if (!task.plannedDate || task.plannedStartMinute === null || task.plannedStartMinute === undefined) return [];
  const dayOfWeek = new Date(`${task.plannedDate}T00:00:00.000Z`).getUTCDay();
  const taskEndMinute = task.plannedStartMinute + task.estimatedMinutes;
  const schoolStartMinute = 7 * 60;
  return db.prepare(`
    SELECT id, day_of_week AS dayOfWeek, end_minute AS endMinute
      FROM school_sessions
     WHERE user_id = ? AND day_of_week = ? AND ? > ? AND ? <= end_minute
     ORDER BY end_minute
  `).all(userId, dayOfWeek, taskEndMinute, schoolStartMinute, taskEndMinute).map((session) => ({
    id: session.id,
    title: 'School hours',
    dayOfWeek: session.dayOfWeek,
    startTime: minuteToTime(schoolStartMinute),
    endTime: minuteToTime(session.endMinute),
  }));
}

function asTask(db, row, userId) {
  if (!row) return row;
  const task = {
    ...row,
    plannedStartTime: minuteToTime(row.plannedStartMinute),
  };
  delete task.plannedStartMinute;
  return {
    ...task,
    coachingConflicts: coachingConflicts(db, row, userId),
    schoolConflicts: schoolConflicts(db, row, userId),
  };
}

function listCoachingSessions(db, userId) {
  return db.prepare(`
    SELECT c.id, CASE WHEN s.id IS NOT NULL THEN c.subject_id ELSE NULL END AS subjectId, s.name AS subjectName, c.title,
           c.day_of_week AS dayOfWeek, c.start_minute AS startMinute, c.end_minute AS endMinute
      FROM coaching_sessions c LEFT JOIN subjects s ON s.id = c.subject_id AND s.archived = 0
     WHERE c.user_id = ?
     ORDER BY c.day_of_week, c.start_minute
  `).all(userId).map((session) => ({
    id: session.id,
    subjectId: session.subjectId,
    subjectName: session.subjectName,
    title: session.title,
    dayOfWeek: session.dayOfWeek,
    startTime: minuteToTime(session.startMinute),
    endTime: minuteToTime(session.endMinute),
  }));
}

function listSchoolSessions(db, userId) {
  return db.prepare(`
    SELECT id, day_of_week AS dayOfWeek, start_minute AS startMinute, end_minute AS endMinute
      FROM school_sessions
     WHERE user_id = ?
     ORDER BY day_of_week
  `).all(userId).map((session) => ({
    id: session.id,
    dayOfWeek: session.dayOfWeek,
    startTime: minuteToTime(session.startMinute),
    endTime: minuteToTime(session.endMinute),
  }));
}

function listFocusSessions(db, userId) {
  return db.prepare(`
    SELECT f.id, f.subject_id AS subjectId, s.name AS subjectName,
           f.task_id AS taskId, t.title AS taskTitle, f.minutes_studied AS minutesStudied,
           f.started_at AS startedAt, f.ended_at AS endedAt
      FROM focus_sessions f
      LEFT JOIN subjects s ON s.id = f.subject_id AND s.archived = 0
      LEFT JOIN tasks t ON t.id = f.task_id AND EXISTS (SELECT 1 FROM subjects ts WHERE ts.id = t.subject_id AND ts.user_id = f.user_id AND ts.archived = 0)
     WHERE f.user_id = ? AND (f.subject_id IS NULL OR s.id IS NOT NULL)
     ORDER BY f.started_at DESC
     LIMIT 50
  `).all(userId);
}

function focusProgress(db, userId, now = new Date()) {
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const weekStart = new Date(today);
  weekStart.setUTCDate(weekStart.getUTCDate() - 6);
  const weekEnd = new Date(today);
  weekEnd.setUTCDate(weekEnd.getUTCDate() + 1);
  const rows = db.prepare(`
    SELECT date(started_at) AS date, SUM(minutes_studied) AS minutes
      FROM focus_sessions
     WHERE user_id = ? AND started_at >= ? AND started_at < ?
       AND (subject_id IS NULL OR subject_id IN (SELECT id FROM subjects WHERE user_id = ? AND archived = 0))
     GROUP BY date(started_at)
  `).all(userId, weekStart.toISOString(), weekEnd.toISOString(), userId);
  const minutesByDate = new Map(rows.map((row) => [row.date, row.minutes]));
  const totals = db.prepare(`
      SELECT COUNT(*) AS sessionCount, COALESCE(SUM(minutes_studied), 0) AS totalMinutes
      FROM focus_sessions
     WHERE user_id = ?
       AND (subject_id IS NULL OR subject_id IN (SELECT id FROM subjects WHERE user_id = ? AND archived = 0))
  `).get(userId, userId);

  return {
    sessionCount: totals.sessionCount,
    totalMinutes: totals.totalMinutes,
    week: Array.from({ length: 7 }, (_, index) => {
      const date = new Date(weekStart);
      date.setUTCDate(date.getUTCDate() + index);
      const key = date.toISOString().slice(0, 10);
      return { date: key, minutes: minutesByDate.get(key) || 0 };
    }),
  };
}

function listTasks(db, { subjectId, status, userId } = {}) {
  let query = `
    SELECT t.id, t.subject_id AS subjectId, s.name AS subjectName, s.color AS subjectColor, t.title, t.type,
           t.due_at AS dueAt, t.planned_date AS plannedDate, t.planned_start_minute AS plannedStartMinute,
           t.priority, t.estimated_minutes AS estimatedMinutes, t.status, t.notes, t.created_at AS createdAt
      FROM tasks t JOIN subjects s ON s.id = t.subject_id
     WHERE s.user_id = ? AND s.archived = 0`;
  const values = [userId];
  if (subjectId) {
    query += ' AND t.subject_id = ?';
    values.push(subjectId);
  }
  if (status) {
    query += ' AND t.status = ?';
    values.push(status);
  }
  query += ' ORDER BY t.due_at IS NULL, t.due_at ASC, t.created_at DESC';
  return db.prepare(query).all(...values).map((row) => asTask(db, row, userId));
}

function findTask(db, id, userId) {
  const row = db.prepare(`
    SELECT t.id, t.subject_id AS subjectId, s.name AS subjectName, s.color AS subjectColor, t.title, t.type,
           t.due_at AS dueAt, t.planned_date AS plannedDate, t.planned_start_minute AS plannedStartMinute,
           t.priority, t.estimated_minutes AS estimatedMinutes, t.status, t.notes, t.created_at AS createdAt
      FROM tasks t JOIN subjects s ON s.id = t.subject_id
     WHERE t.id = ? AND s.user_id = ? AND s.archived = 0
  `).get(id, userId);
  return asTask(db, row, userId);
}

function listNotes(db, subjectId, userId) {
  let query = `
    SELECT n.id, n.subject_id AS subjectId, s.name AS subjectName, n.title, n.body,
           n.tags, n.favorite, n.updated_at AS updatedAt
      FROM notes n JOIN subjects s ON s.id = n.subject_id
     WHERE s.user_id = ? AND s.archived = 0`;
  const values = [userId];
  if (subjectId) {
    query += ' AND n.subject_id = ?';
    values.push(subjectId);
  }
  query += ' ORDER BY n.favorite DESC, n.updated_at DESC';
  return db.prepare(query).all(...values);
}

function listAttempts(db, subjectId, userId) {
  let query = `
    SELECT q.id, q.subject_id AS subjectId, q.topic, q.score, q.total_questions AS totalQuestions,
           q.missed_topics AS missedTopics, q.created_at AS createdAt
      FROM quiz_attempts q JOIN subjects s ON s.id = q.subject_id
     WHERE s.user_id = ? AND s.archived = 0`;
  const values = [userId];
  if (subjectId) {
    query += ' AND q.subject_id = ?';
    values.push(subjectId);
  }
  query += ' ORDER BY q.created_at DESC';
  return db.prepare(query).all(...values);
}

function listGrades(db, subjectId, userId) {
  let query = `
    SELECT g.id, g.subject_id AS subjectId, s.name AS subjectName, g.title, g.score, g.weight,
           g.assessment_date AS assessmentDate, g.created_at AS createdAt
      FROM grade_items g JOIN subjects s ON s.id = g.subject_id
     WHERE s.user_id = ? AND s.archived = 0`;
  const values = [userId];
  if (subjectId) {
    query += ' AND g.subject_id = ?';
    values.push(subjectId);
  }
  query += ' ORDER BY g.assessment_date DESC, g.created_at DESC';
  return db.prepare(query).all(...values);
}

function validateGradeWeight(db, subjectId, weight, userId, excludeId = null) {
  const existing = db.prepare(`
    SELECT COALESCE(SUM(g.weight), 0) AS total
      FROM grade_items g JOIN subjects s ON s.id = g.subject_id
     WHERE g.subject_id = ? AND s.user_id = ? AND s.archived = 0 AND (? IS NULL OR g.id != ?)
  `).get(subjectId, userId, excludeId, excludeId).total;
  const total = Math.round((Number(existing) + weight + Number.EPSILON) * 10) / 10;
  if (total > 100) {
    const available = Math.max(0, Math.round((100 - Number(existing) + Number.EPSILON) * 10) / 10);
    throw new InputError(`Assessment weights for this subject cannot add up to more than 100%. ${available}% remains.`);
  }
}

function normalizedHandle(value) {
  if (typeof value !== 'string') throw new InputError('Enter a valid handle.');
  const handle = value.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,23}$/.test(handle)) {
    throw new InputError('Handle must be 3–24 characters and use letters, numbers, dots, underscores, or hyphens.');
  }
  return handle;
}

function registrationPassword(value) {
  if (typeof value !== 'string' || value.length < 10) throw new InputError('Use a password with at least 10 characters.');
  if (value.length > 128) throw new InputError('Password must be 128 characters or fewer.');
  return value;
}

function loginPassword(value) {
  if (typeof value !== 'string' || value.length < 1) throw new InputError('Enter your password.');
  if (value.length > 128) throw new InputError('Password must be 128 characters or fewer.');
  return value;
}

function authenticatedUser(db, optional = false) {
  return (request, response, next) => {
    const token = readSessionToken(request);
    if (!token || token.length > 128) {
      if (optional) return response.json({ user: null });
      response.setHeader('Set-Cookie', clearSessionCookie(request));
      return response.status(401).json({ error: 'Sign in to continue.' });
    }
    const tokenHash = hashSessionToken(token);
    const session = db.prepare(`
      SELECT s.user_id AS userId, s.expires_at AS expiresAt,
             u.handle
        FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?
    `).get(tokenHash);
    if (!session || Date.parse(session.expiresAt) <= Date.now()) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
      response.setHeader('Set-Cookie', clearSessionCookie(request));
      if (optional) return response.json({ user: null });
      return response.status(401).json({ error: 'Your session has expired. Sign in again.' });
    }
    request.user = { id: session.userId, handle: session.handle };
    request.sessionTokenHash = tokenHash;
    next();
  };
}

function createSession(db, request, response, userId, _rememberMe) {
  const token = newSessionToken();
  // Demo mode: keep the server-side session valid until the student signs out.
  // Browsers may cap or clear the ten-year persistent cookie independently.
  const expiresAt = PERSISTENT_SESSION_EXPIRY;
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .run(hashSessionToken(token), userId, expiresAt);
  response.setHeader('Set-Cookie', sessionCookie(request, token, PERSISTENT_COOKIE_MAX_AGE));
  return {
    expiresAt,
    previewSessionToken: isArenaPreviewRequest(request) ? token : undefined,
  };
}

export function createApp(db) {
  const app = express();
  app.use(express.json({ limit: '64kb' }));
  app.use(rateLimit(200));

  app.get('/api/health', (_request, response) => response.json({ status: 'ok' }));
  app.use('/api/auth/login', rateLimit(10, 'auth-login'));
  app.use('/api/auth/register', rateLimit(5, 'auth-register'));
  app.use('/api/assistant/study-plan', rateLimit(10, 'ai-study-plan'));
  app.use('/api/assistant/practice-from-notes', rateLimit(5, 'ai-practice-from-notes'));
  app.use('/api/assistant/teach-back', rateLimit(5, 'ai-teach-back'));
  app.use('/api/assistant/explain-note', rateLimit(5, 'ai-explain-note'));

  app.post('/api/auth/register', async (request, response, next) => {
    let transactionOpen = false;
    try {
      const body = request.body ?? {};
      const handle = normalizedHandle(body.handle);
      const password = registrationPassword(body.password);
      const rememberMe = body.rememberMe === true;
      if (body.rememberMe !== undefined && typeof body.rememberMe !== 'boolean') throw new InputError('Remember me must be true or false.');
      if (db.prepare('SELECT id FROM users WHERE handle = ?').get(handle)) {
        return response.status(409).json({ error: 'That handle is already taken. Sign in instead or choose another.' });
      }
      const passwordHash = await hashPassword(password);
      db.exec('BEGIN IMMEDIATE;');
      transactionOpen = true;
      if (db.prepare('SELECT id FROM users WHERE handle = ?').get(handle)) {
        throw new HttpError(409, 'That handle is already taken. Sign in instead or choose another.');
      }
      const id = randomUUID();
      db.prepare('INSERT INTO users (id, handle, password_hash) VALUES (?, ?, ?)')
        .run(id, handle, passwordHash);
      seedDemoData(db, id);
      const session = createSession(db, request, response, id, rememberMe);
      db.exec('COMMIT;');
      transactionOpen = false;
      response.status(201).json({
        user: { id, handle },
        expiresAt: session.expiresAt,
        ...(session.previewSessionToken ? { previewSessionToken: session.previewSessionToken } : {}),
      });
    } catch (error) {
      if (transactionOpen) {
        try { db.exec('ROLLBACK;'); } catch { /* The database has already rolled back. */ }
      }
      if (error instanceof HttpError && error.status === 409) {
        return response.status(409).json({ error: error.message });
      }
      if (error.code === 'ERR_SQLITE_ERROR' && /unique/i.test(error.message)) {
        return response.status(409).json({ error: 'That handle is already taken. Sign in instead or choose another.' });
      }
      next(error);
    }
  });

  app.post('/api/auth/login', async (request, response, next) => {
    try {
      const body = request.body ?? {};
      const handle = normalizedHandle(body.handle);
      const password = loginPassword(body.password);
      const rememberMe = body.rememberMe === true;
      if (body.rememberMe !== undefined && typeof body.rememberMe !== 'boolean') throw new InputError('Remember me must be true or false.');
      const user = db.prepare('SELECT id, handle, password_hash AS passwordHash FROM users WHERE handle = ?').get(handle);
      const passwordMatches = await verifyPassword(password, user?.passwordHash);
      if (!user || !passwordMatches) return response.status(401).json({ error: 'Handle or password is incorrect.' });
      db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(new Date().toISOString());
      const session = createSession(db, request, response, user.id, rememberMe);
      response.json({
        user: { id: user.id, handle: user.handle },
        expiresAt: session.expiresAt,
        ...(session.previewSessionToken ? { previewSessionToken: session.previewSessionToken } : {}),
      });
    } catch (error) {
      next(error);
    }
  });

  const requireAuth = authenticatedUser(db);
  const optionalAuth = authenticatedUser(db, true);
  app.get('/api/auth/me', optionalAuth, (request, response) => response.json({ user: request.user ?? null }));
  app.post('/api/auth/logout', (request, response) => {
    const token = readSessionToken(request);
    if (token && token.length <= 128) {
      const tokenHash = hashSessionToken(token);
      const session = db.prepare('SELECT user_id AS userId FROM sessions WHERE token_hash = ?').get(tokenHash);
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
      if (session) {
        for (const [focusToken, focusSession] of activeFocusSessions) {
          if (focusSession.userId === session.userId) activeFocusSessions.delete(focusToken);
        }
      }
    }
    response.setHeader('Set-Cookie', clearSessionCookie(request));
    response.status(204).end();
  });

  app.use('/api', requireAuth);

  app.get('/api/subjects', (request, response) => {
    const subjects = db.prepare(`
      SELECT id, name, color, exam_date AS examDate, weekly_goal_minutes AS weeklyGoalMinutes,
             archived, created_at AS createdAt
        FROM subjects WHERE user_id = ? AND archived = 0 ORDER BY name
    `).all(request.user.id);
    response.json(subjects);
  });

  app.post('/api/subjects', (request, response, next) => {
    try {
      if (countRows(db, 'subjects', request.user.id) >= MAX_SUBJECTS) throw new HttpError(400, 'Subject limit reached. Remove one before adding another.');
      const name = caieSubjectName(request.body?.name);
      const color = colorValue(request.body?.color);
      const examDate = optionalDate(request.body?.examDate, 'Exam date');
      const weeklyGoalMinutes = boundedInteger(request.body?.weeklyGoalMinutes, 'Weekly goal', 0, 2400, 0);
      const id = randomUUID();
      db.prepare(`
        INSERT INTO subjects (id, user_id, name, color, exam_date, weekly_goal_minutes)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(id, request.user.id, name, color, examDate, weeklyGoalMinutes);
      response.status(201).json(getSubject(db, id, request.user.id));
    } catch (error) {
      if (error.code === 'ERR_SQLITE_ERROR' && /unique/i.test(error.message)) {
        response.status(409).json({ error: 'A subject with that name already exists.' });
        return;
      }
      next(error);
    }
  });

  app.patch('/api/subjects/:id', (request, response, next) => {
    try {
      const current = getSubject(db, request.params.id, request.user.id);
      if (!current) return response.status(404).json({ error: 'Subject not found.' });
      const body = request.body ?? {};
      const updates = [];
      const values = [];
      if ('name' in body) { updates.push('name = ?'); values.push(caieSubjectName(body.name)); }
      if ('color' in body) { updates.push('color = ?'); values.push(colorValue(body.color)); }
      if ('examDate' in body) { updates.push('exam_date = ?'); values.push(optionalDate(body.examDate, 'Exam date')); }
      if ('weeklyGoalMinutes' in body) { updates.push('weekly_goal_minutes = ?'); values.push(boundedInteger(body.weeklyGoalMinutes, 'Weekly goal', 0, 2400, 0)); }
      if ('archived' in body) {
        if (typeof body.archived !== 'boolean') throw new InputError('Archived must be true or false.');
        updates.push('archived = ?');
        values.push(body.archived ? 1 : 0);
      }
      if (updates.length === 0) throw new InputError('Provide at least one subject field to update.');
      values.push(request.params.id, request.user.id);
      db.prepare(`UPDATE subjects SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`).run(...values);
      response.json(getSubject(db, request.params.id, request.user.id, true));
    } catch (error) {
      if (error instanceof InputError) return next(error);
      if (error.code === 'ERR_SQLITE_ERROR' && /unique/i.test(error.message)) {
        response.status(409).json({ error: 'A subject with that name already exists.' });
        return;
      }
      next(error);
    }
  });

  app.delete('/api/subjects/:id', (request, response) => {
    if (!getSubject(db, request.params.id, request.user.id)) return response.status(404).json({ error: 'Subject not found.' });
    const dependent = db.prepare(`
      SELECT (
        (SELECT COUNT(*) FROM tasks WHERE subject_id = ?) +
        (SELECT COUNT(*) FROM notes WHERE subject_id = ?) +
        (SELECT COUNT(*) FROM quiz_attempts WHERE subject_id = ?) +
        (SELECT COUNT(*) FROM grade_items WHERE subject_id = ?)
      ) AS dependent
    `).get(request.params.id, request.params.id, request.params.id, request.params.id);
    if (dependent.dependent > 0) {
      return response.status(409).json({
        error: 'Remove this subject’s tasks, notes, quizzes, and grades first — deleting it would erase that work.',
      });
    }
    const result = db.prepare('DELETE FROM subjects WHERE id = ? AND user_id = ?').run(request.params.id, request.user.id);
    if (result.changes === 0) return response.status(404).json({ error: 'Subject not found.' });
    response.status(204).end();
  });

  app.get('/api/coaching-sessions', (request, response) => {
    response.json(listCoachingSessions(db, request.user.id));
  });

  app.post('/api/coaching-sessions', (request, response, next) => {
    try {
      if (countRows(db, 'coaching_sessions', request.user.id) >= MAX_COACHING) throw new HttpError(400, 'Coaching-time limit reached. Remove one before adding another.');
      const body = request.body ?? {};
      const title = requiredText(body.title, 'Coaching session name', 80);
      const subjectId = body.subjectId === undefined || body.subjectId === null || body.subjectId === ''
        ? null
        : requiredText(body.subjectId, 'Subject', 80);
      if (subjectId && !getSubject(db, subjectId, request.user.id)) throw new InputError('Choose an existing subject or leave it unassigned.');
      if (body.dayOfWeek === undefined || body.dayOfWeek === null || body.dayOfWeek === '') {
        throw new InputError('Choose a day for the coaching session.');
      }
      const dayOfWeek = boundedInteger(body.dayOfWeek, 'Day of week', 0, 6);
      const startMinute = timeToMinute(body.startTime, 'Coaching start time');
      const endMinute = timeToMinute(body.endTime, 'Coaching end time');
      if (endMinute <= startMinute) throw new InputError('Coaching end time must be after its start time.');
      const id = randomUUID();
      db.prepare(`
        INSERT INTO coaching_sessions (id, user_id, subject_id, title, day_of_week, start_minute, end_minute)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(id, request.user.id, subjectId, title, dayOfWeek, startMinute, endMinute);
      response.status(201).json(listCoachingSessions(db, request.user.id).find((session) => session.id === id));
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/coaching-sessions/:id', (request, response) => {
    const result = db.prepare('DELETE FROM coaching_sessions WHERE id = ? AND user_id = ?').run(request.params.id, request.user.id);
    if (result.changes === 0) return response.status(404).json({ error: 'Coaching session not found.' });
    response.status(204).end();
  });

  app.get('/api/school-sessions', (request, response) => {
    response.json(listSchoolSessions(db, request.user.id));
  });

  app.put('/api/school-sessions', (request, response, next) => {
    try {
      const body = request.body ?? {};
      if (!Array.isArray(body.daysOfWeek)) throw new InputError('Choose the school days you attend.');
      if (body.daysOfWeek.length > 5) throw new InputError('School days can only be Sunday through Thursday.');
      const daysOfWeek = body.daysOfWeek.map((value) => {
        if (typeof value !== 'number' && typeof value !== 'string') {
          throw new InputError('School days can only be Sunday through Thursday.');
        }
        const dayOfWeek = boundedInteger(value, 'School day', 0, 4);
        if (dayOfWeek === undefined) throw new InputError('Choose valid school days from Sunday through Thursday.');
        return dayOfWeek;
      });
      if (new Set(daysOfWeek).size !== daysOfWeek.length) throw new InputError('Choose each school day only once.');

      let startMinute = null;
      let endMinute = null;
      if (daysOfWeek.length > 0) {
        startMinute = timeToMinute(body.startTime, 'School start time');
        endMinute = timeToMinute(body.endTime, 'School end time');
        if (endMinute <= startMinute) throw new InputError('School end time must be after its start time.');
      }

      db.exec('BEGIN');
      try {
        if (daysOfWeek.length === 0) {
          db.prepare('DELETE FROM school_sessions WHERE user_id = ?').run(request.user.id);
        } else {
          const placeholders = daysOfWeek.map(() => '?').join(', ');
          db.prepare(`DELETE FROM school_sessions WHERE user_id = ? AND day_of_week NOT IN (${placeholders})`)
            .run(request.user.id, ...daysOfWeek);
          const upsert = db.prepare(`
            INSERT INTO school_sessions (id, user_id, day_of_week, start_minute, end_minute)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT (user_id, day_of_week) DO UPDATE SET
              start_minute = excluded.start_minute,
              end_minute = excluded.end_minute
          `);
          for (const dayOfWeek of daysOfWeek) {
            upsert.run(randomUUID(), request.user.id, dayOfWeek, startMinute, endMinute);
          }
        }
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }

      response.json(listSchoolSessions(db, request.user.id));
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/focus-sessions', (request, response) => {
    response.json(listFocusSessions(db, request.user.id));
  });

  app.post('/api/focus-sessions/start', (request, response, next) => {
    try {
      const userFocusCount = Array.from(activeFocusSessions.values()).filter((session) => session.userId === request.user.id).length;
      if (userFocusCount >= MAX_ACTIVE_FOCUS) {
        throw new HttpError(429, 'Too many active focus sessions. Finish or discard one before starting another.');
      }
      const body = request.body ?? {};
      let subjectId = body.subjectId === undefined || body.subjectId === null || body.subjectId === ''
        ? null
        : requiredText(body.subjectId, 'Subject', 80);
      const taskId = body.taskId === undefined || body.taskId === null || body.taskId === ''
        ? null
        : requiredText(body.taskId, 'Task', 80);
      if (subjectId && !getSubject(db, subjectId, request.user.id)) throw new InputError('Choose an existing subject or leave it unassigned.');
      let task = null;
      if (taskId) {
        task = db.prepare(`
          SELECT t.id, t.subject_id AS subjectId
            FROM tasks t JOIN subjects s ON s.id = t.subject_id
           WHERE t.id = ? AND s.user_id = ? AND s.archived = 0
        `).get(taskId, request.user.id);
        if (!task) throw new InputError('Choose an existing task or leave it unassigned.');
        if (subjectId && subjectId !== task.subjectId) throw new InputError('The selected task must belong to the selected subject.');
        subjectId ??= task.subjectId;
      }
      const token = randomUUID();
      const startedAt = Date.now();
      activeFocusSessions.set(token, { userId: request.user.id, subjectId, taskId, startedAt });
      response.status(201).json({ token, startedAt: new Date(startedAt).toISOString() });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/focus-sessions', (request, response, next) => {
    try {
      const body = request.body ?? {};
      const token = body.token;
      if (typeof token !== 'string' || !activeFocusSessions.has(token)) {
        throw new HttpError(400, 'This focus session is no longer active. Start a new session to log your time.');
      }
      const session = activeFocusSessions.get(token);
      if (session.userId !== request.user.id) {
        throw new HttpError(400, 'This focus session is no longer active. Start a new session to log your time.');
      }
      activeFocusSessions.delete(token);
      const elapsedMilliseconds = Date.now() - session.startedAt;
      if (elapsedMilliseconds < 60_000) {
        throw new HttpError(400, 'Focus sessions are saved only after at least one minute of study.');
      }
      const minutesStudied = Math.floor(elapsedMilliseconds / 60_000);
      if (minutesStudied > 600) {
        throw new HttpError(400, 'Focus sessions are limited to ten hours. Discard this one and start a new session.');
      }
      const id = randomUUID();
      db.prepare(`
        INSERT INTO focus_sessions (id, user_id, subject_id, task_id, minutes_studied, started_at, ended_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(id, request.user.id, session.subjectId, session.taskId, minutesStudied, new Date(session.startedAt).toISOString(), new Date().toISOString());
      response.status(201).json(listFocusSessions(db, request.user.id).find((s) => s.id === id));
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/tasks', (request, response, next) => {
    try {
      const subjectId = typeof request.query.subjectId === 'string' ? request.query.subjectId : undefined;
      const status = typeof request.query.status === 'string' ? taskStatus(request.query.status) : undefined;
      response.json(listTasks(db, { subjectId, status, userId: request.user.id }));
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/tasks', (request, response, next) => {
    try {
      if (countRows(db, 'tasks', request.user.id) >= MAX_TASKS) throw new HttpError(400, 'Task limit reached. Remove some work before adding more.');
      const body = request.body ?? {};
      const title = requiredText(body.title, 'Task title', 100);
      const subjectId = requiredText(body.subjectId, 'Subject', 80);
      if (!getSubject(db, subjectId, request.user.id)) throw new InputError('Choose an existing subject.');
      const type = taskType(body.type);
      const dueAt = optionalDate(body.dueAt, 'Due date');
      const priority = priorityValue(body.priority);
      const estimatedMinutes = boundedInteger(body.estimatedMinutes, 'Estimated time', 1, 600, 20);
      const slot = plannedSlot(body.plannedDate, body.plannedStartTime, estimatedMinutes);
      const status = taskStatus(body.status);
      const notes = optionalText(body.notes, 'Task notes', 1000);
      const id = randomUUID();
      db.prepare(`
        INSERT INTO tasks (id, subject_id, title, type, due_at, planned_date, planned_start_minute, priority, estimated_minutes, status, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, subjectId, title, type, dueAt, slot.plannedDate, slot.plannedStartMinute, priority, estimatedMinutes, status, notes);
      response.status(201).json(findTask(db, id, request.user.id));
    } catch (error) {
      next(error);
    }
  });

  app.patch('/api/tasks/:id', (request, response, next) => {
    try {
      const current = findTask(db, request.params.id, request.user.id);
      if (!current) return response.status(404).json({ error: 'Task not found.' });
      const body = request.body ?? {};
      const updates = [];
      const values = [];
      if ('title' in body) { updates.push('title = ?'); values.push(requiredText(body.title, 'Task title', 100)); }
      if ('subjectId' in body) {
        const subjectId = requiredText(body.subjectId, 'Subject', 80);
        if (!getSubject(db, subjectId, request.user.id)) throw new InputError('Choose an existing subject.');
        updates.push('subject_id = ?'); values.push(subjectId);
      }
      if ('type' in body) { updates.push('type = ?'); values.push(taskType(body.type)); }
      if ('dueAt' in body) { updates.push('due_at = ?'); values.push(optionalDate(body.dueAt, 'Due date')); }
      if ('priority' in body) { updates.push('priority = ?'); values.push(priorityValue(body.priority)); }
      const estimatedMinutes = 'estimatedMinutes' in body
        ? boundedInteger(body.estimatedMinutes, 'Estimated time', 1, 600)
        : current.estimatedMinutes;
      if ('estimatedMinutes' in body) { updates.push('estimated_minutes = ?'); values.push(estimatedMinutes); }
      if ('plannedDate' in body || 'plannedStartTime' in body) {
        const slot = plannedSlot(
          'plannedDate' in body ? body.plannedDate : current.plannedDate,
          'plannedStartTime' in body ? body.plannedStartTime : current.plannedStartTime,
          estimatedMinutes,
        );
        updates.push('planned_date = ?', 'planned_start_minute = ?');
        values.push(slot.plannedDate, slot.plannedStartMinute);
      }
      if ('status' in body) { updates.push('status = ?'); values.push(taskStatus(body.status)); }
      if ('notes' in body) { updates.push('notes = ?'); values.push(optionalText(body.notes, 'Task notes', 1000)); }
      if (updates.length === 0) throw new InputError('Provide at least one task field to update.');
      values.push(request.params.id, request.user.id);
      db.prepare(`UPDATE tasks SET ${updates.join(', ')} WHERE id = ? AND EXISTS (SELECT 1 FROM subjects s WHERE s.id = tasks.subject_id AND s.user_id = ? AND s.archived = 0)`).run(...values);
      response.json(findTask(db, request.params.id, request.user.id));
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/tasks/:id', (request, response) => {
    const result = db.prepare('DELETE FROM tasks WHERE id = ? AND EXISTS (SELECT 1 FROM subjects s WHERE s.id = tasks.subject_id AND s.user_id = ? AND s.archived = 0)').run(request.params.id, request.user.id);
    if (result.changes === 0) return response.status(404).json({ error: 'Task not found.' });
    response.status(204).end();
  });

  app.get('/api/notes', (request, response) => {
    const subjectId = typeof request.query.subjectId === 'string' ? request.query.subjectId : undefined;
    response.json(listNotes(db, subjectId, request.user.id));
  });

  app.post('/api/notes', (request, response, next) => {
    try {
      if (countRows(db, 'notes', request.user.id) >= MAX_NOTES) throw new HttpError(400, 'Note limit reached. Remove some notes before adding more.');
      const body = request.body ?? {};
      const title = requiredText(body.title, 'Note title', 100);
      const subjectId = requiredText(body.subjectId, 'Subject', 80);
      if (!getSubject(db, subjectId, request.user.id)) throw new InputError('Choose an existing subject.');
      const noteBody = requiredText(body.body, 'Note text', 12000);
      const tags = optionalText(body.tags, 'Tags', 250);
      const id = randomUUID();
      db.prepare('INSERT INTO notes (id, subject_id, title, body, tags) VALUES (?, ?, ?, ?, ?)')
        .run(id, subjectId, title, noteBody, tags);
      response.status(201).json(listNotes(db, undefined, request.user.id).find((note) => note.id === id));
    } catch (error) {
      next(error);
    }
  });

  app.patch('/api/notes/:id', (request, response, next) => {
    try {
      const current = db.prepare(`
        SELECT n.id, n.subject_id AS subjectId
          FROM notes n JOIN subjects s ON s.id = n.subject_id
         WHERE n.id = ? AND s.user_id = ? AND s.archived = 0
      `).get(request.params.id, request.user.id);
      if (!current) return response.status(404).json({ error: 'Note not found.' });
      const body = request.body ?? {};
      const updates = [];
      const values = [];
      if ('title' in body) { updates.push('title = ?'); values.push(requiredText(body.title, 'Note title', 100)); }
      if ('body' in body) { updates.push('body = ?'); values.push(requiredText(body.body, 'Note text', 12000)); }
      if ('subjectId' in body) {
        const subjectId = requiredText(body.subjectId, 'Subject', 80);
        if (!getSubject(db, subjectId, request.user.id)) throw new InputError('Choose an existing subject.');
        updates.push('subject_id = ?'); values.push(subjectId);
      }
      if ('tags' in body) { updates.push('tags = ?'); values.push(optionalText(body.tags, 'Tags', 250)); }
      if ('favorite' in body) {
        if (typeof body.favorite !== 'boolean') throw new InputError('Favorite must be true or false.');
        updates.push('favorite = ?'); values.push(body.favorite ? 1 : 0);
      }
      if (updates.length === 0) throw new InputError('Provide at least one note field to update.');
      updates.push('updated_at = CURRENT_TIMESTAMP');
      values.push(request.params.id, request.user.id);
      db.prepare(`UPDATE notes SET ${updates.join(', ')} WHERE id = ? AND EXISTS (SELECT 1 FROM subjects s WHERE s.id = notes.subject_id AND s.user_id = ? AND s.archived = 0)`).run(...values);
      response.json(listNotes(db, undefined, request.user.id).find((note) => note.id === request.params.id));
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/notes/:id', (request, response) => {
    const result = db.prepare('DELETE FROM notes WHERE id = ? AND EXISTS (SELECT 1 FROM subjects s WHERE s.id = notes.subject_id AND s.user_id = ? AND s.archived = 0)').run(request.params.id, request.user.id);
    if (result.changes === 0) return response.status(404).json({ error: 'Note not found.' });
    response.status(204).end();
  });

  app.get('/api/quiz-attempts', (request, response) => {
    const subjectId = typeof request.query.subjectId === 'string' ? request.query.subjectId : undefined;
    response.json(listAttempts(db, subjectId, request.user.id));
  });

  app.post('/api/quiz-attempts', (request, response, next) => {
    try {
      if (countRows(db, 'quiz_attempts', request.user.id) >= MAX_QUIZ_ATTEMPTS) throw new HttpError(400, 'Quiz-attempt limit reached. Remove some practice results before saving more.');
      const body = request.body ?? {};
      const subjectId = requiredText(body.subjectId, 'Subject', 80);
      if (!getSubject(db, subjectId, request.user.id)) throw new InputError('Choose an existing subject.');
      const topic = optionalText(body.topic, 'Topic', 100);
      const totalQuestions = boundedInteger(body.totalQuestions, 'Total questions', 1, 100, 1);
      const score = boundedInteger(body.score, 'Score', 0, totalQuestions, 0);
      const missedTopics = optionalText(body.missedTopics, 'Missed topics', 500);
      const id = randomUUID();
      db.prepare(`
        INSERT INTO quiz_attempts (id, subject_id, topic, score, total_questions, missed_topics)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(id, subjectId, topic, score, totalQuestions, missedTopics);
      response.status(201).json(listAttempts(db, subjectId, request.user.id).find((attempt) => attempt.id === id));
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/grades', (request, response) => {
    const subjectId = typeof request.query.subjectId === 'string' ? request.query.subjectId : undefined;
    response.json(listGrades(db, subjectId, request.user.id));
  });

  app.post('/api/grades', (request, response, next) => {
    try {
      if (countRows(db, 'grades', request.user.id) >= MAX_GRADES) throw new HttpError(400, 'Grade limit reached. Remove an assessment before adding another.');
      const body = request.body ?? {};
      const subjectId = requiredText(body.subjectId, 'Subject', 80);
      if (!getSubject(db, subjectId, request.user.id)) throw new InputError('Choose an existing subject.');
      const title = requiredText(body.title, 'Assessment name', 100);
      const score = boundedNumber(body.score, 'Score', 0, 100);
      const weight = boundedNumber(body.weight, 'Weight', 0.1, 100);
      const assessmentDate = dateOnlyValue(body.assessmentDate, 'Assessment date');
      validateGradeWeight(db, subjectId, weight, request.user.id);
      const id = randomUUID();
      db.prepare(`
        INSERT INTO grade_items (id, subject_id, title, score, weight, assessment_date)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(id, subjectId, title, score, weight, assessmentDate);
      response.status(201).json(listGrades(db, subjectId, request.user.id).find((grade) => grade.id === id));
    } catch (error) {
      next(error);
    }
  });

  app.patch('/api/grades/:id', (request, response, next) => {
    try {
      const current = db.prepare(`
        SELECT g.id, g.subject_id AS subjectId, g.score, g.weight
          FROM grade_items g JOIN subjects s ON s.id = g.subject_id
         WHERE g.id = ? AND s.user_id = ? AND s.archived = 0
      `).get(request.params.id, request.user.id);
      if (!current) return response.status(404).json({ error: 'Grade item not found.' });
      const body = request.body ?? {};
      const updates = [];
      const values = [];
      const subjectId = 'subjectId' in body ? requiredText(body.subjectId, 'Subject', 80) : current.subjectId;
      if (!getSubject(db, subjectId, request.user.id)) throw new InputError('Choose an existing subject.');
      const score = 'score' in body ? boundedNumber(body.score, 'Score', 0, 100) : current.score;
      const weight = 'weight' in body ? boundedNumber(body.weight, 'Weight', 0.1, 100) : current.weight;
      if ('title' in body) { updates.push('title = ?'); values.push(requiredText(body.title, 'Assessment name', 100)); }
      if ('score' in body) { updates.push('score = ?'); values.push(score); }
      if ('weight' in body) { updates.push('weight = ?'); values.push(weight); }
      if ('assessmentDate' in body) { updates.push('assessment_date = ?'); values.push(dateOnlyValue(body.assessmentDate, 'Assessment date')); }
      if ('subjectId' in body) { updates.push('subject_id = ?'); values.push(subjectId); }
      if (updates.length === 0) throw new InputError('Provide at least one assessment field to update.');
      validateGradeWeight(db, subjectId, weight, request.user.id, request.params.id);
      values.push(request.params.id, request.user.id);
      db.prepare(`UPDATE grade_items SET ${updates.join(', ')} WHERE id = ? AND EXISTS (SELECT 1 FROM subjects s WHERE s.id = grade_items.subject_id AND s.user_id = ? AND s.archived = 0)`).run(...values);
      response.json(listGrades(db, subjectId, request.user.id).find((grade) => grade.id === request.params.id));
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/grades/:id', (request, response) => {
    const result = db.prepare('DELETE FROM grade_items WHERE id = ? AND EXISTS (SELECT 1 FROM subjects s WHERE s.id = grade_items.subject_id AND s.user_id = ? AND s.archived = 0)').run(request.params.id, request.user.id);
    if (result.changes === 0) return response.status(404).json({ error: 'Grade item not found.' });
    response.status(204).end();
  });

  app.get('/api/grade-summary', (request, response, next) => {
    try {
      const targetGrade = boundedNumber(request.query.targetGrade, 'Target grade', 0, 100, 80);
      const subjects = db.prepare('SELECT id, name FROM subjects WHERE user_id = ? AND archived = 0 ORDER BY name').all(request.user.id);
      response.json(summarizeGrades(subjects, listGrades(db, undefined, request.user.id), targetGrade));
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/progress', (request, response) => {
    const taskCounts = db.prepare(`
      SELECT COUNT(*) AS total,
             SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) AS completed,
             SUM(CASE WHEN status != 'done' THEN 1 ELSE 0 END) AS open,
             SUM(CASE WHEN status != 'done' AND due_at < ? THEN 1 ELSE 0 END) AS overdue
        FROM tasks
       WHERE subject_id IN (SELECT id FROM subjects WHERE user_id = ? AND archived = 0)
    `).get(new Date().toISOString(), request.user.id);
    const quizTotals = db.prepare(`
      SELECT SUM(q.score) AS score, SUM(q.total_questions) AS total
        FROM quiz_attempts q JOIN subjects s ON s.id = q.subject_id
       WHERE s.user_id = ? AND s.archived = 0
    `).get(request.user.id);
    const subjects = db.prepare(`
      SELECT s.id, s.name, s.color,
             (SELECT COUNT(*) FROM tasks t WHERE t.subject_id = s.id) AS taskCount,
             (SELECT COUNT(*) FROM tasks t WHERE t.subject_id = s.id AND t.status = 'done') AS completedTasks,
             (SELECT COALESCE(SUM(q.score), 0) FROM quiz_attempts q WHERE q.subject_id = s.id) AS quizScore,
             (SELECT COALESCE(SUM(q.total_questions), 0) FROM quiz_attempts q WHERE q.subject_id = s.id) AS quizQuestions
        FROM subjects s
       WHERE s.user_id = ? AND s.archived = 0
       ORDER BY s.name
    `).all(request.user.id).map((subject) => ({
      ...subject,
      taskProgress: subject.taskCount ? Math.round((subject.completedTasks / subject.taskCount) * 100) : 0,
      quizAccuracy: subject.quizQuestions ? Math.round((subject.quizScore / subject.quizQuestions) * 100) : null,
    }));

    response.json({
      tasks: {
        total: taskCounts.total || 0,
        completed: taskCounts.completed || 0,
        open: taskCounts.open || 0,
        overdue: taskCounts.overdue || 0,
        completionRate: taskCounts.total ? Math.round((taskCounts.completed / taskCounts.total) * 100) : 0,
      },
      quizAccuracy: quizTotals.total ? Math.round((quizTotals.score / quizTotals.total) * 100) : null,
      focus: focusProgress(db, request.user.id),
      subjects,
    });
  });

  app.post('/api/assistant/practice-focus', (request, response, next) => {
    try {
      const body = request.body ?? {};
      const subjectId = requiredText(body.subjectId, 'Subject', 80);
      if (!getSubject(db, subjectId, request.user.id)) throw new InputError('Choose an existing subject.');
      const topic = optionalText(body.topic, 'Practice topic', 120);
      response.json(choosePracticeFocus({ subjectId, topic, quizAttempts: listAttempts(db, subjectId, request.user.id) }));
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/assistant/study-plan', async (request, response, next) => {
    try {
      const body = request.body ?? {};
      const availableMinutes = boundedInteger(body.availableMinutes, 'Available time', 5, 180, 25);
      let geminiApiKey = '';
      if (body.geminiApiKey !== undefined && body.geminiApiKey !== null) {
        if (typeof body.geminiApiKey !== 'string' || body.geminiApiKey.length > 256) {
          throw new InputError('Gemini API key must be 256 characters or fewer.');
        }
        geminiApiKey = body.geminiApiKey.trim();
      }
      const subjectId = body.subjectId ? requiredText(body.subjectId, 'Subject', 80) : undefined;
      if (subjectId && !getSubject(db, subjectId, request.user.id)) throw new InputError('Choose an existing subject.');
      const result = recommendStudyPlan({
        tasks: listTasks(db, { subjectId, userId: request.user.id }).filter((task) => task.status !== 'done'),
        quizAttempts: listAttempts(db, undefined, request.user.id),
        availableMinutes,
        subjectId,
      });
      if (!geminiApiKey || result.kind !== 'recommendation') return response.json(result);

      try {
        result.aiGuidance = await generateGeminiCoachingNote(geminiApiKey, result);
        result.aiProvider = 'gemini';
      } catch (error) {
        result.aiNotice = error instanceof GeminiCoachError
          ? error.message
          : 'Gemini could not make a note right now. The built-in Study Helper suggestion is shown instead.';
      }
      response.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/assistant/explain-note', async (request, response, next) => {
    try {
      const body = request.body ?? {};
      const subjectId = requiredText(body.subjectId, 'Subject', 80);
      const noteId = requiredText(body.noteId, 'Note', 80);
      const geminiApiKey = body.geminiApiKey;
      if (typeof geminiApiKey !== 'string' || !geminiApiKey.trim() || geminiApiKey.length > 256) {
        throw new InputError('Add a valid Gemini API key in Settings to explain a note.');
      }
      if (!getSubject(db, subjectId, request.user.id)) throw new InputError('Choose an existing subject.');
      const note = db.prepare('SELECT title, body FROM notes WHERE id = ? AND subject_id = ?').get(noteId, subjectId);
      if (!note) throw new InputError('Choose a saved note belonging to this subject.');
      response.json(await explainSavedNote(geminiApiKey.trim(), note));
    } catch (error) {
      if (error instanceof GeminiCoachError) return response.status(502).json({ error: error.message });
      next(error);
    }
  });

  app.post('/api/assistant/teach-back', async (request, response, next) => {
    try {
      const body = request.body ?? {};
      const subjectId = requiredText(body.subjectId, 'Subject', 80);
      const noteTitle = requiredText(body.noteTitle, 'Note title', 100);
      const studentExplanation = requiredText(body.response, 'Your explanation', 1600);
      const geminiApiKey = body.geminiApiKey;
      if (typeof geminiApiKey !== 'string' || !geminiApiKey.trim() || geminiApiKey.length > 256) {
        throw new InputError('Add a valid Gemini API key in Settings to get teach-back feedback.');
      }
      const subject = getSubject(db, subjectId, request.user.id);
      if (!subject) throw new InputError('Choose an existing subject.');
      const note = db.prepare(`SELECT title, body FROM notes WHERE subject_id = ? AND title = ? LIMIT 1`).get(subjectId, noteTitle);
      if (!note) throw new InputError('Choose a saved note belonging to this subject.');
      response.json(await generateTeachBackFeedback(geminiApiKey.trim(), { note, response: studentExplanation }));
    } catch (error) {
      if (error instanceof GeminiCoachError) return response.status(502).json({ error: error.message });
      next(error);
    }
  });

  app.post('/api/assistant/practice-from-notes', async (request, response, next) => {
    try {
      const body = request.body ?? {};
      const subjectId = requiredText(body.subjectId, 'Subject', 80);
      const geminiApiKey = body.geminiApiKey;
      if (typeof geminiApiKey !== 'string' || !geminiApiKey.trim() || geminiApiKey.length > 256) {
        throw new InputError('Add a valid Gemini API key in Settings to generate practice from notes.');
      }
      const subject = getSubject(db, subjectId, request.user.id);
      if (!subject) throw new InputError('Choose an existing subject.');
      const savedNotes = db.prepare(`
        SELECT n.title, n.body
          FROM notes n JOIN subjects s ON s.id = n.subject_id
         WHERE n.subject_id = ? AND s.user_id = ? AND s.archived = 0
         ORDER BY n.updated_at DESC
         LIMIT 5
      `).all(subjectId, request.user.id);
      if (savedNotes.length === 0) throw new InputError('Add a note for this subject before generating practice.');
      const latestAttempt = listAttempts(db, subjectId, request.user.id)[0];
      const reviewTopic = latestAttempt?.missedTopics?.split(',').map((topic) => topic.trim()).find(Boolean)
        || latestAttempt?.topic
        || '';
      const result = await generatePracticeFromNotes(geminiApiKey.trim(), {
        subjectName: subject.name,
        notes: savedNotes,
        reviewTopic,
      });
      response.json(result);
    } catch (error) {
      if (error instanceof GeminiCoachError) return response.status(502).json({ error: error.message });
      next(error);
    }
  });

  app.get('/', (_request, response) => {
    response.type('html').send(errorPageHtml(200, 'StudySpace API', 'The StudySpace API is running. Open the app to use it.'));
  });

  app.use('/api', (request, response) => {
    if ((request.headers.accept || '').includes('text/html')) {
      return response.status(404).type('html').send(errorPageHtml(404, 'Not found', 'That API route does not exist.'));
    }
    response.status(404).json({ error: 'API route not found.' });
  });

  app.use((error, request, response, _next) => {
    const acceptHtml = (request.headers.accept || '').includes('text/html');
    const send = (status, message) => {
      // API clients must always receive JSON, even when the browser's Accept header
      // also advertises HTML. Otherwise a provider/runtime failure is misreported
      // by the client as a broken /api proxy.
      if (acceptHtml && !request.path.startsWith('/api/')) return response.status(status).type('html').send(errorPageHtml(status, statusMessage(status), message));
      return response.status(status).json({ error: message });
    };
    if (error instanceof InputError) return send(400, error.message);
    if (typeof error.status === 'number') return send(error.status, error.message);
    if (error?.type === 'entity.too.large' || error?.code === 'LIMIT_ENTITY_TOO_LARGE') {
      return send(413, 'The request is too large. Keep subject, task, and note text within the listed limits.');
    }
    if (error?.type === 'entity.parse.failed') return send(400, 'Request body must be valid JSON.');
    if (process.env.NODE_ENV !== 'production') console.error(error);
    return send(500, 'Something went wrong. Please try again.');
  });

  return app;
}
