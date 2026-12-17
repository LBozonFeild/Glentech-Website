import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createApp } from './app.js';
import { hashPassword, hashSessionToken, newSessionToken } from './auth.js';
import { createDatabase, seedDemoData } from './database.js';
import { DEMO_ACCOUNT_HANDLE, ensureDemoAccount } from './demo-account.js';

let testPasswordHashPromise;
async function testPasswordHash() {
  testPasswordHashPromise ??= hashPassword('StudySpace fixture password');
  return testPasswordHashPromise;
}

async function withServer(run) {
  const db = createDatabase(':memory:');
  const userId = randomUUID();
  db.prepare('INSERT INTO users (id, handle, password_hash) VALUES (?, ?, ?)')
    .run(userId, 'sample_student', await testPasswordHash());
  seedDemoData(db, userId);
  const token = newSessionToken();
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .run(hashSessionToken(token), userId, new Date(Date.now() + 60 * 60 * 1000).toISOString());

  const server = createApp(db).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const rawFetch = globalThis.fetch;
  const sessionCookie = `studyspace_session=${token}`;
  globalThis.fetch = (input, init = {}) => {
    const url = typeof input === 'string' || input instanceof URL ? input.toString() : input.url;
    const headers = new Headers(init.headers ?? (input instanceof Request ? input.headers : undefined));
    if (url.startsWith(baseUrl) && !headers.has('cookie')) {
      headers.set('cookie', sessionCookie);
      return rawFetch(input, { ...init, headers });
    }
    return rawFetch(input, init);
  };

  try {
    await run(baseUrl, { rawFetch, sessionCookie, userId, db });
  } finally {
    globalThis.fetch = rawFetch;
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    db.close();
  }
}

test('auth requires a session, registers and logs in students, isolates records, remembers sessions, and logs out', async () => {
  await withServer(async (baseUrl, { rawFetch, sessionCookie, db }) => {
    const currentUser = await rawFetch(`${baseUrl}/api/auth/me`);
    assert.equal(currentUser.status, 200);
    assert.deepEqual(await currentUser.json(), { user: null });

    const unauthenticated = await rawFetch(`${baseUrl}/api/subjects`);
    assert.equal(unauthenticated.status, 401);
    assert.match(unauthenticated.headers.get('set-cookie') ?? '', /Max-Age=0/);

    const handle = 'New.Student';
    const password = 'A secure passphrase 2026';
    const registration = await rawFetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ handle, password, rememberMe: true }),
    });
    assert.equal(registration.status, 201);
    const registrationBody = await registration.json();
    assert.equal(registrationBody.user.handle, 'new.student');
    assert.equal(registrationBody.previewSessionToken, undefined, 'local sessions keep using HttpOnly cookies only');
    const registrationSetCookie = registration.headers.get('set-cookie') ?? '';
    const rememberedCookie = registrationSetCookie.split(';', 1)[0];
    assert.match(rememberedCookie, /^studyspace_session=/);
    assert.match(registrationSetCookie, /HttpOnly/);
    assert.match(registrationSetCookie, /SameSite=Lax/);
    assert.match(registrationSetCookie, /Max-Age=315360000/);
    const rememberedToken = rememberedCookie.slice('studyspace_session='.length);
    const rememberedSession = db.prepare('SELECT expires_at AS expiresAt FROM sessions WHERE token_hash = ?')
      .get(hashSessionToken(rememberedToken));
    assert.equal(rememberedSession.expiresAt, '9999-12-31T23:59:59.999Z');

    const storedUser = db.prepare('SELECT id, password_hash AS passwordHash FROM users WHERE handle = ?').get('new.student');
    assert.notEqual(storedUser.passwordHash, password);
    assert.match(storedUser.passwordHash, /^scrypt\$/);

    const fetchAs = (cookie, path, init = {}) => rawFetch(`${baseUrl}${path}`, {
      ...init,
      headers: { ...(init.headers ?? {}), cookie },
    });
    const scopedCollections = [
      '/api/subjects', '/api/tasks', '/api/notes', '/api/quiz-attempts', '/api/grades',
      '/api/coaching-sessions', '/api/school-sessions', '/api/focus-sessions',
    ];
    const collectionsByStudent = new Map();
    for (const path of scopedCollections) {
      const [otherStudentRecords, sampleStudentRecords] = await Promise.all([
        fetchAs(rememberedCookie, path).then((response) => response.json()),
        fetchAs(sessionCookie, path).then((response) => response.json()),
      ]);
      assert.equal(otherStudentRecords.length, sampleStudentRecords.length, `${path} returns only each student's own starter records`);
      const recordIds = [...otherStudentRecords, ...sampleStudentRecords].map((record) => record.id);
      assert.equal(new Set(recordIds).size, recordIds.length, `${path} uses distinct record IDs for each student`);
      collectionsByStudent.set(path, { otherStudentRecords, sampleStudentRecords });
    }

    const otherStudentSubjects = collectionsByStudent.get('/api/subjects').otherStudentRecords;
    const sampleStudentSubjects = collectionsByStudent.get('/api/subjects').sampleStudentRecords;
    const [sampleTask] = collectionsByStudent.get('/api/tasks').sampleStudentRecords;
    const [sampleNote] = collectionsByStudent.get('/api/notes').sampleStudentRecords;
    const [sampleGrade] = collectionsByStudent.get('/api/grades').sampleStudentRecords;
    const [sampleCoaching] = collectionsByStudent.get('/api/coaching-sessions').sampleStudentRecords;
    const [sampleQuiz] = collectionsByStudent.get('/api/quiz-attempts').sampleStudentRecords;
    const sampleSubjectId = sampleStudentSubjects.find((subject) => subject.id === sampleTask.subjectId).id;

    const jsonAs = (cookie, path, method, body) => fetchAs(cookie, path, {
      method,
      headers: { 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const scopedJson = (path, method, body) => jsonAs(rememberedCookie, path, method, body);
    const ownSchoolSchedule = await scopedJson('/api/school-sessions', 'PUT', {
      daysOfWeek: [0, 4], startTime: '08:00', endTime: '14:00',
    });
    assert.equal(ownSchoolSchedule.status, 200);
    assert.equal((await ownSchoolSchedule.json()).length, 2);
    assert.deepEqual(await fetchAs(sessionCookie, '/api/school-sessions').then((response) => response.json()), []);
    assert.equal((await scopedJson('/api/school-sessions', 'PUT', {
      daysOfWeek: [6], startTime: '08:00', endTime: '14:00',
    })).status, 400);
    assert.equal((await scopedJson(`/api/subjects/${sampleSubjectId}`, 'PATCH', { name: 'Stolen subject' })).status, 404);
    assert.equal((await scopedJson(`/api/tasks/${sampleTask.id}`, 'PATCH', { title: 'Stolen task' })).status, 404);
    assert.equal((await scopedJson(`/api/notes/${sampleNote.id}`, 'PATCH', { title: 'Stolen note' })).status, 404);
    assert.equal((await scopedJson(`/api/grades/${sampleGrade.id}`, 'PATCH', { score: 0 })).status, 404);
    assert.equal((await scopedJson(`/api/coaching-sessions/${sampleCoaching.id}`, 'DELETE')).status, 404);
    assert.equal((await scopedJson('/api/tasks', 'POST', { subjectId: sampleSubjectId, title: 'Foreign task' })).status, 400);
    assert.equal((await scopedJson('/api/notes', 'POST', { subjectId: sampleSubjectId, title: 'Foreign note', body: 'Not yours.' })).status, 400);
    assert.equal((await scopedJson('/api/quiz-attempts', 'POST', { subjectId: sampleSubjectId, score: 1, totalQuestions: 1 })).status, 400);
    assert.equal((await scopedJson('/api/grades', 'POST', { subjectId: sampleSubjectId, title: 'Foreign grade', score: 90, weight: 10 })).status, 400);
    assert.equal((await scopedJson('/api/coaching-sessions', 'POST', { subjectId: sampleSubjectId, title: 'Foreign coaching', dayOfWeek: 1, startTime: '10:00', endTime: '11:00' })).status, 400);
    assert.equal((await scopedJson('/api/focus-sessions/start', 'POST', { subjectId: sampleSubjectId })).status, 400);
    const validFocusStart = await jsonAs(sessionCookie, '/api/focus-sessions/start', 'POST', { subjectId: sampleSubjectId, taskId: sampleTask.id });
    assert.equal(validFocusStart.status, 201);
    const validFocusToken = await validFocusStart.json();
    assert.equal((await scopedJson('/api/focus-sessions', 'POST', { token: validFocusToken.token })).status, 400);
    assert.equal((await scopedJson('/api/assistant/study-plan', 'POST', { availableMinutes: 25, subjectId: sampleSubjectId })).status, 400);
    assert.equal((await scopedJson('/api/assistant/practice-focus', 'POST', { subjectId: sampleSubjectId })).status, 400);
    assert.deepEqual(await fetchAs(rememberedCookie, `/api/tasks?subjectId=${encodeURIComponent(sampleSubjectId)}`).then((response) => response.json()), []);
    assert.deepEqual(await fetchAs(rememberedCookie, `/api/grades?subjectId=${encodeURIComponent(sampleSubjectId)}`).then((response) => response.json()), []);
    assert.deepEqual(await fetchAs(rememberedCookie, `/api/notes?subjectId=${encodeURIComponent(sampleSubjectId)}`).then((response) => response.json()), []);
    assert.deepEqual(await fetchAs(rememberedCookie, `/api/quiz-attempts?subjectId=${encodeURIComponent(sampleQuiz.subjectId)}`).then((response) => response.json()), []);

    const createdSubject = await rawFetch(`${baseUrl}/api/subjects`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: rememberedCookie },
      body: JSON.stringify({ name: 'History' }),
    });
    assert.equal(createdSubject.status, 201);
    assert.ok((await rawFetch(`${baseUrl}/api/subjects`, { headers: { cookie: rememberedCookie } }).then((response) => response.json()))
      .some((subject) => subject.name === 'History'));
    assert.ok(!(await rawFetch(`${baseUrl}/api/subjects`, { headers: { cookie: sessionCookie } }).then((response) => response.json()))
      .some((subject) => subject.name === 'History'));
    const invalidateSampleSession = await rawFetch(`${baseUrl}/api/auth/logout`, { method: 'POST', headers: { cookie: sessionCookie } });
    assert.equal(invalidateSampleSession.status, 204);

    const duplicate = await rawFetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ handle: 'NEW.STUDENT', password }),
    });
    assert.equal(duplicate.status, 409);

    const wrongLogin = await rawFetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ handle, password: 'not-the-password' }),
    });
    assert.equal(wrongLogin.status, 401);

    const expiredToken = newSessionToken();
    const expiredTokenHash = hashSessionToken(expiredToken);
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .run(expiredTokenHash, storedUser.id, new Date(Date.now() - 1_000).toISOString());
    const expiredDataRequest = await rawFetch(`${baseUrl}/api/subjects`, {
      headers: { cookie: `studyspace_session=${expiredToken}` },
    });
    assert.equal(expiredDataRequest.status, 401);
    assert.match(expiredDataRequest.headers.get('set-cookie') ?? '', /Max-Age=0/);
    assert.equal(db.prepare('SELECT 1 FROM sessions WHERE token_hash = ?').get(expiredTokenHash), undefined);
    const expiredUserRequest = await rawFetch(`${baseUrl}/api/auth/me`, {
      headers: { cookie: `studyspace_session=${expiredToken}` },
    });
    assert.equal(expiredUserRequest.status, 200);
    assert.deepEqual(await expiredUserRequest.json(), { user: null });

    const login = await rawFetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ handle, password, rememberMe: false }),
    });
    assert.equal(login.status, 200);
    const shortLivedSetCookie = login.headers.get('set-cookie') ?? '';
    assert.match(shortLivedSetCookie, /HttpOnly/);
    assert.match(shortLivedSetCookie, /Max-Age=315360000/);
    const loginCookie = shortLivedSetCookie.split(';', 1)[0];
    const loginToken = loginCookie.slice('studyspace_session='.length);
    const standardSession = db.prepare('SELECT expires_at AS expiresAt FROM sessions WHERE token_hash = ?')
      .get(hashSessionToken(loginToken));
    assert.equal(standardSession.expiresAt, '9999-12-31T23:59:59.999Z');
    const me = await rawFetch(`${baseUrl}/api/auth/me`, { headers: { cookie: loginCookie } }).then((response) => response.json());
    assert.equal(me.user.id, storedUser.id);

    const logout = await rawFetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { cookie: loginCookie },
    });
    assert.equal(logout.status, 204);
    assert.match(logout.headers.get('set-cookie') ?? '', /Max-Age=0/);
    const rejectedAfterLogout = await rawFetch(`${baseUrl}/api/subjects`, { headers: { cookie: loginCookie } });
    assert.equal(rejectedAfterLogout.status, 401);
  });
});

test('Vercel demo access is sessionless across fresh function instances', async () => {
  const previous = { vercel: process.env.VERCEL, vercelEnv: process.env.VERCEL_ENV };
  process.env.VERCEL = '1';
  delete process.env.VERCEL_ENV;
  const databases = [createDatabase(':memory:'), createDatabase(':memory:')];
  const servers = [];
  try {
    const demoUsers = await Promise.all(databases.map((db) => ensureDemoAccount(db)));
    assert.equal(demoUsers[0].id, demoUsers[1].id);
    for (const db of databases) {
      const server = createApp(db).listen(0, '127.0.0.1');
      await new Promise((resolve) => server.once('listening', resolve));
      servers.push(server);
      const baseUrl = `http://127.0.0.1:${server.address().port}`;
      const current = await fetch(`${baseUrl}/api/auth/me`);
      assert.deepEqual((await current.json()).user, { id: demoUsers[0].id, handle: DEMO_ACCOUNT_HANDLE, isDemo: true });
      assert.equal(current.headers.get('set-cookie'), null);
      const subjects = await fetch(`${baseUrl}/api/subjects`);
      assert.equal(subjects.status, 200);
      assert.equal((await subjects.json()).length, 2);
    }
  } finally {
    for (const server of servers) await new Promise((resolve) => server.close(resolve));
    for (const db of databases) db.close();
    if (previous.vercel === undefined) delete process.env.VERCEL; else process.env.VERCEL = previous.vercel;
    if (previous.vercelEnv === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = previous.vercelEnv;
  }
});

test('Arena preview bearer fallback authenticates protected APIs and revokes sessions on logout', async () => {
  await withServer(async (baseUrl, { rawFetch }) => {
    const registration = await rawFetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-studyspace-preview-session': 'arena',
      },
      body: JSON.stringify({
        handle: 'preview_student',
        password: 'A secure preview passphrase 2026',
        rememberMe: true,
      }),
    });
    assert.equal(registration.status, 201);
    const { user, previewSessionToken } = await registration.json();
    assert.match(previewSessionToken, /^[A-Za-z0-9_-]{43}$/);
    assert.match(registration.headers.get('set-cookie') ?? '', /SameSite=None/);
    assert.match(registration.headers.get('set-cookie') ?? '', /Secure/);
    assert.match(registration.headers.get('set-cookie') ?? '', /Partitioned/);

    const currentUser = await rawFetch(`${baseUrl}/api/auth/me`, {
      headers: { 'x-studyspace-session': previewSessionToken },
    });
    assert.equal(currentUser.status, 200);
    assert.equal((await currentUser.json()).user.id, user.id);

    const subjects = await rawFetch(`${baseUrl}/api/subjects`, {
      headers: { 'x-studyspace-session': previewSessionToken },
    });
    assert.equal(subjects.status, 200);
    assert.ok((await subjects.json()).length > 0);

    const logout = await rawFetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { 'x-studyspace-session': previewSessionToken },
    });
    assert.equal(logout.status, 204);
    const rejected = await rawFetch(`${baseUrl}/api/subjects`, {
      headers: { 'x-studyspace-session': previewSessionToken },
    });
    assert.equal(rejected.status, 401);
  });
});

test('creates a subject and task, updates completion, and returns persisted progress', async () => {
  await withServer(async (baseUrl) => {
    const subjectResponse = await fetch(`${baseUrl}/api/subjects`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'History', color: '#a16443' }),
    });
    assert.equal(subjectResponse.status, 201);
    const subject = await subjectResponse.json();

    const taskResponse = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ subjectId: subject.id, title: 'Review the timeline', priority: 'high', estimatedMinutes: 15 }),
    });
    assert.equal(taskResponse.status, 201);
    const task = await taskResponse.json();
    assert.equal(task.title, 'Review the timeline');

    const completeResponse = await fetch(`${baseUrl}/api/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'done' }),
    });
    assert.equal(completeResponse.status, 200);

    const progress = await fetch(`${baseUrl}/api/progress`).then((response) => response.json());
    assert.ok(progress.tasks.completed >= 1);
    assert.equal(progress.subjects.find((item) => item.id === subject.id).taskCount, 1);
  });
});

test('subject writes accept only current CAIE O Level choices and normalize display names', async () => {
  await withServer(async (baseUrl) => {
    for (const name of ['Physical Science', 'Mathematics (IGCSE)', 'Science', '4024']) {
      const response = await fetch(`${baseUrl}/api/subjects`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      assert.equal(response.status, 400, `${name} is outside the CAIE O Level catalog`);
      assert.match((await response.json()).error, /CAIE O Level subject list/i);
    }

    const createdResponse = await fetch(`${baseUrl}/api/subjects`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'hISTORY' }),
    });
    assert.equal(createdResponse.status, 201);
    const created = await createdResponse.json();
    assert.equal(created.name, 'History');

    const invalidRename = await fetch(`${baseUrl}/api/subjects/${created.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Physical Science' }),
    });
    assert.equal(invalidRename.status, 400);
    assert.match((await invalidRename.json()).error, /CAIE O Level subject list/i);
  });
});

test('progress aggregates seeded subjects without multiplying tasks by quiz attempts', async () => {
  await withServer(async (baseUrl) => {
    const progress = await fetch(`${baseUrl}/api/progress`).then((response) => response.json());
    const math = progress.subjects.find((subject) => subject.id === 'subject-math');

    assert.equal(math.taskCount, 2);
    assert.equal(math.completedTasks, 0);
    assert.equal(math.quizAccuracy, 60);
  });
});

test('grade tracker persists assessments and returns current and target-grade estimates', async () => {
  await withServer(async (baseUrl) => {
    const seededGrades = await fetch(`${baseUrl}/api/grades`).then((response) => response.json());
    assert.equal(seededGrades.length, 3);
    assert.equal(seededGrades.find((grade) => grade.id === 'grade-math-equations').score, 84);

    const summary = await fetch(`${baseUrl}/api/grade-summary?targetGrade=80`).then((response) => response.json());
    const math = summary.find((subject) => subject.subjectId === 'subject-math');
    assert.equal(math.currentGrade, 79.6);
    assert.equal(math.gradedWeight, 45);
    assert.equal(math.remainingWeight, 55);
    assert.equal(math.requiredAverage, 80.4);

    const subjectResponse = await fetch(`${baseUrl}/api/subjects`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'History', color: '#a16443' }),
    });
    const subject = await subjectResponse.json();
    const createdResponse = await fetch(`${baseUrl}/api/grades`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ subjectId: subject.id, title: 'Timeline check', score: 82.5, weight: 35.5, assessmentDate: '2026-12-10' }),
    });
    assert.equal(createdResponse.status, 201);
    const created = await createdResponse.json();
    assert.equal(created.subjectName, 'History');
    assert.equal(created.score, 82.5);
    assert.equal(created.weight, 35.5);
    assert.equal(created.assessmentDate, '2026-12-10');

    const patchedResponse = await fetch(`${baseUrl}/api/grades/${created.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ score: 90 }),
    });
    assert.equal(patchedResponse.status, 200);
    assert.equal((await patchedResponse.json()).score, 90);

    const deletedResponse = await fetch(`${baseUrl}/api/grades/${created.id}`, { method: 'DELETE' });
    assert.equal(deletedResponse.status, 204);
    const remaining = await fetch(`${baseUrl}/api/grades?subjectId=${encodeURIComponent(subject.id)}`).then((response) => response.json());
    assert.equal(remaining.length, 0);

    const overWeightResponse = await fetch(`${baseUrl}/api/grades`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ subjectId: 'subject-math', title: 'Too much weight', score: 90, weight: 60 }),
    });
    assert.equal(overWeightResponse.status, 400);
    assert.match((await overWeightResponse.json()).error, /more than 100%/i);

    const invalidTarget = await fetch(`${baseUrl}/api/grade-summary?targetGrade=101`);
    assert.equal(invalidTarget.status, 400);
  });
});

test('study-plan endpoint bases its result on open tasks and includes its reasoning', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/assistant/study-plan`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ availableMinutes: 25 }),
    });
    assert.equal(response.status, 200);
    const plan = await response.json();

    assert.equal(plan.kind, 'recommendation');
    assert.ok(plan.task?.id);
    assert.ok(plan.rationale.length > 0);
    assert.match(plan.disclaimer, /simple rules, not a prediction/i);
  });
});

test('study plan can ask Gemini for connected coaching without exposing the key in the URL', async () => {
  await withServer(async (baseUrl) => {
    const sessionFetch = globalThis.fetch;
    let capturedKey = '';
    globalThis.fetch = async (input, init = {}) => {
      if (String(input).includes('generativelanguage.googleapis.com')) {
        capturedKey = new Headers(init.headers).get('x-goog-api-key') ?? '';
        return new Response(JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify({ coachingNote: 'Start with the overdue task, then review your missed topic.' }) }] } }],
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return sessionFetch(input, init);
    };
    try {
      const response = await fetch(`${baseUrl}/api/assistant/study-plan`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ availableMinutes: 25, geminiApiKey: 'AIza-test-only' }),
      });
      assert.equal(response.status, 200);
      const plan = await response.json();
      assert.equal(plan.aiProvider, 'gemini');
      assert.match(plan.aiGuidance, /overdue task/i);
      assert.equal(capturedKey, 'AIza-test-only');
      assert.equal(JSON.stringify(plan).includes('AIza-test-only'), false);
    } finally {
      globalThis.fetch = sessionFetch;
    }
  });
});

test('Gemini can create a practice set from only the signed-in student’s saved notes', async () => {
  await withServer(async (baseUrl) => {
    const sessionFetch = globalThis.fetch;
    let sourceNotes = [];
    globalThis.fetch = async (input, init = {}) => {
      if (String(input).includes('generativelanguage.googleapis.com')) {
        const prompt = JSON.parse(init.body).contents[0].parts[0].text;
        sourceNotes = JSON.parse(prompt).notes;
        const questions = [
          { topic: 'Fractions', prompt: 'Question one?', options: ['A', 'B', 'C'], answer: 'A', explanation: 'Supported by note one.' },
          { topic: 'Fractions', prompt: 'Question two?', options: ['D', 'E', 'F'], answer: 'E', explanation: 'Supported by note two.' },
          { topic: 'Fractions', prompt: 'Question three?', options: ['G', 'H', 'I'], answer: 'I', explanation: 'Supported by note three.' },
        ];
        return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ questions }) }] } }] }), {
          status: 200, headers: { 'content-type': 'application/json' },
        });
      }
      return sessionFetch(input, init);
    };
    try {
      const response = await fetch(`${baseUrl}/api/assistant/practice-from-notes`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ subjectId: 'subject-math', geminiApiKey: 'AIza-notes-test' }),
      });
      assert.equal(response.status, 200);
      const practice = await response.json();
      assert.equal(practice.questions.length, 3);
      assert.deepEqual(practice.noteTitles, ['Solving two-step equations']);
      assert.equal(practice.reviewTopic, 'Equivalent fractions');
      assert.match(sourceNotes[0].excerpt, /equation is balanced/);
    } finally {
      globalThis.fetch = sessionFetch;
    }
  });
});

test('adaptive practice focus uses a student topic or saved missed topics', async () => {
  await withServer(async (baseUrl) => {
    const typed = await fetch(`${baseUrl}/api/assistant/practice-focus`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ subjectId: 'subject-math', topic: 'linear equations' }),
    }).then((response) => response.json());
    assert.equal(typed.focusTopic, 'linear equations');
    assert.equal(typed.source, 'student-input');

    const adaptive = await fetch(`${baseUrl}/api/assistant/practice-focus`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ subjectId: 'subject-math' }),
    }).then((response) => response.json());
    assert.equal(adaptive.focusTopic, 'Equivalent fractions');
    assert.equal(adaptive.source, 'recent-miss');
  });
});

test('starts a server-tracked focus session and records the elapsed minutes on finish', async () => {
  await withServer(async (baseUrl) => {
    const startResponse = await fetch(`${baseUrl}/api/focus-sessions/start`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ subjectId: 'subject-math', taskId: 'task-math-equations' }),
    });
    assert.equal(startResponse.status, 201);
    const { token } = await startResponse.json();
    assert.ok(typeof token === 'string' && token.length > 0);

    const realNow = Date.now;
    let session;
    try {
      Date.now = () => realNow() + 25 * 60 * 1000;
      const finishResponse = await fetch(`${baseUrl}/api/focus-sessions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      assert.equal(finishResponse.status, 201);
      session = await finishResponse.json();
      assert.equal(session.minutesStudied, 25);
      assert.equal(session.subjectName, 'Mathematics (Syllabus D)');
      assert.equal(session.taskTitle, 'Practise two-step equations');
    } finally {
      Date.now = realNow;
    }

    const listed = await fetch(`${baseUrl}/api/focus-sessions`).then((result) => result.json());
    assert.equal(listed[0].id, session.id);
    const progress = await fetch(`${baseUrl}/api/progress`).then((result) => result.json());
    assert.equal(progress.focus.sessionCount, 1);
    assert.equal(progress.focus.totalMinutes, 25);

    const reused = await fetch(`${baseUrl}/api/focus-sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    assert.equal(reused.status, 400);

    const shortStart = await fetch(`${baseUrl}/api/focus-sessions/start`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ subjectId: 'subject-math' }),
    });
    const shortToken = (await shortStart.json()).token;
    const tooShort = await fetch(`${baseUrl}/api/focus-sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: shortToken }),
    });
    assert.equal(tooShort.status, 400);
  });
});

test('refuses to delete a subject that still has work, preventing surprise mass data loss', async () => {
  await withServer(async (baseUrl) => {
    const subjectResponse = await fetch(`${baseUrl}/api/subjects`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Geography', color: '#123456' }),
    });
    const subject = await subjectResponse.json();
    await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ subjectId: subject.id, title: 'Do this first', estimatedMinutes: 15 }),
    });

    const deleteResponse = await fetch(`${baseUrl}/api/subjects/${subject.id}`, { method: 'DELETE' });
    assert.equal(deleteResponse.status, 409);
    assert.match((await deleteResponse.json()).error, /tasks/i);

    const remaining = await fetch(`${baseUrl}/api/subjects`).then((response) => response.json());
    assert.ok(remaining.some((item) => item.id === subject.id));
  });
});

test('returns 413 for a request body over the size limit', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/subjects`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'x'.repeat(70_000) }),
    });
    assert.equal(response.status, 413);
  });
});

test('warns when a planned study slot overlaps weekly coaching, without blocking the task', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        subjectId: 'subject-math',
        title: 'Review equations after coaching',
        type: 'revision',
        plannedDate: '2026-12-14',
        plannedStartTime: '16:30',
        estimatedMinutes: 30,
      }),
    });
    assert.equal(response.status, 201);
    const task = await response.json();

    assert.equal(task.plannedDate, '2026-12-14');
    assert.equal(task.plannedStartTime, '16:30');
    assert.equal(task.coachingConflicts.length, 1);
    assert.equal(task.coachingConflicts[0].title, 'Math coaching');

    const listed = await fetch(`${baseUrl}/api/tasks`).then((result) => result.json());
    assert.equal(listed.find((item) => item.id === task.id).coachingConflicts.length, 1);
  });
});

test('school warnings check only task end time, using 7 AM as the school start', async () => {
  await withServer(async (baseUrl) => {
    const scheduleResponse = await fetch(`${baseUrl}/api/school-sessions`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ daysOfWeek: [1], startTime: '08:00', endTime: '14:00' }),
    });
    assert.equal(scheduleResponse.status, 200);

    const response = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        subjectId: 'subject-math',
        title: 'Review during school hours',
        plannedDate: '2026-12-14',
        plannedStartTime: '13:30',
        estimatedMinutes: 30,
      }),
    });
    assert.equal(response.status, 201);
    const task = await response.json();
    assert.equal(task.schoolConflicts.length, 1);
    assert.equal(task.schoolConflicts[0].title, 'School hours');
    assert.equal(task.schoolConflicts[0].dayOfWeek, 1);
    assert.equal(task.schoolConflicts[0].startTime, '07:00');
    assert.deepEqual(task.coachingConflicts, []);

    const endsBeforeSchool = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        subjectId: 'subject-math', title: 'Finish before school', plannedDate: '2026-12-14',
        plannedStartTime: '06:00', estimatedMinutes: 60,
      }),
    }).then((result) => result.json());
    assert.deepEqual(endsBeforeSchool.schoolConflicts, [], 'a task ending exactly at 7 AM does not trigger a warning');

    const startsBeforeSchoolButEndsDuringIt = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        subjectId: 'subject-math', title: 'End after school starts', plannedDate: '2026-12-14',
        plannedStartTime: '06:30', estimatedMinutes: 60,
      }),
    }).then((result) => result.json());
    assert.equal(startsBeforeSchoolButEndsDuringIt.schoolConflicts.length, 1);

    const listed = await fetch(`${baseUrl}/api/tasks`).then((result) => result.json());
    assert.equal(listed.find((item) => item.id === task.id).schoolConflicts.length, 1);
  });
});

test('students can add and remove recurring coaching times, updating existing task warnings', async () => {
  await withServer(async (baseUrl) => {
    const invalidResponse = await fetch(`${baseUrl}/api/coaching-sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Invalid coaching', dayOfWeek: 3, startTime: '16:00', endTime: '15:00' }),
    });
    assert.equal(invalidResponse.status, 400);
    assert.match((await invalidResponse.json()).error, /after its start time/i);

    const taskResponse = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        subjectId: 'subject-biology',
        title: 'Review cells',
        plannedDate: '2026-12-16',
        plannedStartTime: '15:30',
        estimatedMinutes: 20,
      }),
    });
    const task = await taskResponse.json();
    assert.equal(taskResponse.status, 201);
    assert.equal(task.coachingConflicts.length, 0);

    const coachingResponse = await fetch(`${baseUrl}/api/coaching-sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        subjectId: 'subject-biology',
        title: 'Biology coaching',
        dayOfWeek: 3,
        startTime: '15:00',
        endTime: '16:00',
      }),
    });
    assert.equal(coachingResponse.status, 201);
    const coaching = await coachingResponse.json();
    assert.equal(coaching.subjectName, 'Biology');
    const conflictList = await fetch(`${baseUrl}/api/tasks`).then((response) => response.json());
    assert.equal(conflictList.find((item) => item.id === task.id).coachingConflicts[0].id, coaching.id);

    const removeResponse = await fetch(`${baseUrl}/api/coaching-sessions/${coaching.id}`, { method: 'DELETE' });
    assert.equal(removeResponse.status, 204);
    const listed = await fetch(`${baseUrl}/api/tasks`).then((response) => response.json());
    assert.equal(listed.find((item) => item.id === task.id).coachingConflicts.length, 0);
  });
});

test('students can save school hours for selected Sunday-to-Thursday days only', async () => {
  await withServer(async (baseUrl) => {
    const schoolUrl = `${baseUrl}/api/school-sessions`;
    const readSchedule = () => fetch(schoolUrl).then((response) => response.json());
    assert.deepEqual(await readSchedule(), []);

    for (const dayOfWeek of [5, 6, -1]) {
      const invalidDay = await fetch(schoolUrl, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ daysOfWeek: [dayOfWeek], startTime: '08:00', endTime: '14:00' }),
      });
      assert.equal(invalidDay.status, 400);
      assert.match((await invalidDay.json()).error, /School day must be a whole number from 0 to 4/i);
    }

    const savedResponse = await fetch(schoolUrl, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ daysOfWeek: [0, 2, 4], startTime: '08:10', endTime: '14:25' }),
    });
    assert.equal(savedResponse.status, 200);
    const saved = await savedResponse.json();
    assert.deepEqual(saved.map((session) => session.dayOfWeek), [0, 2, 4]);
    assert.ok(saved.every((session) => session.startTime === '08:10' && session.endTime === '14:25'));
    assert.deepEqual(await readSchedule(), saved);

    const invalidTime = await fetch(schoolUrl, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ daysOfWeek: [1], startTime: '15:00', endTime: '14:00' }),
    });
    assert.equal(invalidTime.status, 400);
    assert.match((await invalidTime.json()).error, /after its start time/i);
    assert.deepEqual(await readSchedule(), saved, 'invalid updates leave the saved schedule unchanged');

    const updatedResponse = await fetch(schoolUrl, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ daysOfWeek: [1, 3], startTime: '09:00', endTime: '15:00' }),
    });
    assert.equal(updatedResponse.status, 200);
    const updated = await updatedResponse.json();
    assert.deepEqual(updated.map((session) => session.dayOfWeek), [1, 3]);
    assert.ok(updated.every((session) => session.startTime === '09:00' && session.endTime === '15:00'));

    const clearedResponse = await fetch(schoolUrl, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ daysOfWeek: [] }),
    });
    assert.equal(clearedResponse.status, 200);
    assert.deepEqual(await clearedResponse.json(), []);
    assert.deepEqual(await readSchedule(), []);
  });
});

test('does not warn when a study slot starts exactly as coaching ends', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        subjectId: 'subject-math',
        title: 'Review after coaching',
        plannedDate: '2026-12-14',
        plannedStartTime: '17:30',
        estimatedMinutes: 30,
      }),
    });
    const task = await response.json();
    assert.equal(response.status, 201);
    assert.equal(task.coachingConflicts.length, 0);
  });
});

test('rejects a study slot without both a date and start time', async () => {
  await withServer(async (baseUrl) => {
    for (const partialSlot of [{ plannedDate: '2026-12-14' }, { plannedStartTime: '16:30' }]) {
      const response = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ subjectId: 'subject-math', title: 'Incomplete slot', ...partialSlot }),
      });
      assert.equal(response.status, 400);
      const body = await response.json();
      assert.match(body.error, /both a study date and start time/i);
    }
  });
});

test('rejects invalid task input with a useful client error', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ subjectId: 'missing-subject', title: '', priority: 'urgent' }),
    });
    assert.equal(response.status, 400);
    const body = await response.json();
    assert.match(body.error, /title/i);
  });
});
