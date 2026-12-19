import test from 'node:test';
import assert from 'node:assert/strict';
import { recommendStudyPlan } from './study-plan.js';

const now = new Date('2026-12-14T12:00:00.000Z');

function task({ id, title, subjectId = 'math', subjectName = 'Mathematics (Syllabus D)', dueInDays = 2, priority = 'medium', estimatedMinutes = 20, status = 'todo' }) {
  const dueAt = new Date(now.getTime() + dueInDays * 24 * 60 * 60 * 1000).toISOString();
  return { id, title, subjectId, subjectName, dueAt, priority, estimatedMinutes, status };
}

test('selects a task that fits the available study window', () => {
  const tasks = [
    task({ id: 'long', title: 'Review the full algebra unit', dueInDays: 1, priority: 'high', estimatedMinutes: 45 }),
    task({ id: 'short', title: 'Practise formula cards', subjectId: 'biology', subjectName: 'Biology', dueInDays: 4, priority: 'medium', estimatedMinutes: 15 }),
  ];

  const shortWindow = recommendStudyPlan({ tasks, quizAttempts: [], availableMinutes: 15, now });
  const longWindow = recommendStudyPlan({ tasks, quizAttempts: [], availableMinutes: 45, now });

  assert.equal(shortWindow.task.id, 'short');
  assert.equal(longWindow.task.id, 'long');
  assert.match(shortWindow.rationale.join(' '), /15-minute/i);
});

test('builds a short session plan from several open tasks within the time budget', () => {
  const tasks = [
    task({ id: 'a', title: 'Review equations', estimatedMinutes: 15 }),
    task({ id: 'b', title: 'Practise fractions', estimatedMinutes: 15 }),
    task({ id: 'c', title: 'Check algebra notes', estimatedMinutes: 15 }),
    task({ id: 'done', title: 'Already finished', estimatedMinutes: 15, status: 'done' }),
  ];
  const result = recommendStudyPlan({ tasks, quizAttempts: [], availableMinutes: 40, now });

  assert.equal(result.kind, 'recommendation');
  assert.equal(result.planItems.length, 3);
  assert.equal(result.totalPlannedMinutes, 40);
  assert.deepEqual(result.planItems.map((item) => item.minutes), [15, 15, 10]);
  assert.equal(result.planItems.some((item) => item.task.id === 'done'), false);
});

test('uses recent weak quiz performance as a ranking signal and explains it', () => {
  const tasks = [
    task({ id: 'math-review', title: 'Review fractions', subjectId: 'math', subjectName: 'Mathematics (Syllabus D)', dueInDays: 3, estimatedMinutes: 20 }),
    task({ id: 'biology-review', title: 'Review ecosystems', subjectId: 'biology', subjectName: 'Biology', dueInDays: 3, estimatedMinutes: 20 }),
  ];
  const result = recommendStudyPlan({
    tasks,
    availableMinutes: 20,
    now,
    quizAttempts: [{ subjectId: 'math', score: 2, totalQuestions: 5, createdAt: now.toISOString() }],
  });

  assert.equal(result.task.id, 'math-review');
  assert.match(result.rationale.join(' '), /recent quiz/i);
});

test('connects a study recommendation to the latest missed topic and prefers unconflicted plans', () => {
  const conflictTask = {
    ...task({ id: 'a-conflict', title: 'Review fractions' }),
    coachingConflicts: [{ title: 'Math coaching' }],
  };
  const clearTask = task({ id: 'z-clear', title: 'Practise equations' });
  const result = recommendStudyPlan({
    tasks: [conflictTask, clearTask],
    quizAttempts: [{
      subjectId: 'math', score: 2, totalQuestions: 5,
      missedTopics: 'Equivalent fractions, Ratios', topic: 'Fractions', createdAt: now.toISOString(),
    }],
    availableMinutes: 25,
    now,
  });

  assert.equal(result.task.id, 'z-clear');
  assert.equal(result.practiceTopic, 'Equivalent fractions');
  assert.equal(result.kind, 'recommendation');
});

test('does not recommend completed tasks and returns an empty state when none remain', () => {
  const result = recommendStudyPlan({
    tasks: [task({ id: 'done', title: 'Finished task', status: 'done' })],
    quizAttempts: [],
    availableMinutes: 30,
    now,
  });

  assert.equal(result.task, null);
  assert.equal(result.kind, 'empty');
  assert.match(result.message, /open tasks/i);
});

test('treats a date from yesterday as overdue even when less than a day has passed', () => {
  const overdueTask = { ...task({ id: 'late', title: 'Finish yesterday\'s review' }), dueAt: '2026-12-13T23:59:00.000Z' };
  const result = recommendStudyPlan({ tasks: [overdueTask], quizAttempts: [], availableMinutes: 20, now });

  assert.match(result.rationale.join(' '), /overdue/i);
});

test('respects an explicitly selected subject', () => {
  const tasks = [
    task({ id: 'math', title: 'Math task', subjectId: 'math' }),
    task({ id: 'science', title: 'Biology task', subjectId: 'biology', subjectName: 'Biology' }),
  ];
  const result = recommendStudyPlan({ tasks, quizAttempts: [], availableMinutes: 20, subjectId: 'biology', now });

  assert.equal(result.task.id, 'science');
});
