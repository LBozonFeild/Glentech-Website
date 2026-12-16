import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from './app.js';
import { createDatabase } from './database.js';

async function withServer(run) {
  const db = createDatabase(':memory:');
  const server = createApp(db).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await run(baseUrl);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    db.close();
  }
}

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
      assert.equal(session.subjectName, 'Mathematics');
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
      body: JSON.stringify({ name: 'To remove', color: '#123456' }),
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
        subjectId: 'subject-science',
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
        subjectId: 'subject-science',
        title: 'Science coaching',
        dayOfWeek: 3,
        startTime: '15:00',
        endTime: '16:00',
      }),
    });
    assert.equal(coachingResponse.status, 201);
    const coaching = await coachingResponse.json();
    assert.equal(coaching.subjectName, 'Science');
    const conflictList = await fetch(`${baseUrl}/api/tasks`).then((response) => response.json());
    assert.equal(conflictList.find((item) => item.id === task.id).coachingConflicts[0].id, coaching.id);

    const removeResponse = await fetch(`${baseUrl}/api/coaching-sessions/${coaching.id}`, { method: 'DELETE' });
    assert.equal(removeResponse.status, 204);
    const listed = await fetch(`${baseUrl}/api/tasks`).then((response) => response.json());
    assert.equal(listed.find((item) => item.id === task.id).coachingConflicts.length, 0);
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
