import test from 'node:test';
import assert from 'node:assert/strict';
import { choosePracticeFocus } from './practice-focus.js';

test('practice focus follows the student-entered topic and explains why', () => {
  const result = choosePracticeFocus({ subjectId: 'math', topic: '  fractions  ', quizAttempts: [] });

  assert.equal(result.focusTopic, 'fractions');
  assert.equal(result.source, 'student-input');
  assert.match(result.rationale, /because you entered/i);
});

test('practice focus prioritizes the latest missed topic for the selected subject', () => {
  const result = choosePracticeFocus({
    subjectId: 'math',
    quizAttempts: [
      { subjectId: 'math', topic: 'Fractions', score: 2, totalQuestions: 4, missedTopics: 'Equivalent fractions, mixed numbers', createdAt: '2026-12-12T10:00:00.000Z' },
      { subjectId: 'science', topic: 'Cells', score: 1, totalQuestions: 4, missedTopics: 'Cell parts', createdAt: '2026-12-13T10:00:00.000Z' },
    ],
  });

  assert.equal(result.focusTopic, 'Equivalent fractions');
  assert.equal(result.source, 'recent-miss');
  assert.match(result.rationale, /latest saved quiz/i);
});

test('practice focus falls back to the full reviewed set when there is no quiz history', () => {
  const result = choosePracticeFocus({ subjectId: 'math' });

  assert.equal(result.focusTopic, null);
  assert.equal(result.source, 'general');
  assert.match(result.disclaimer, /fixed, checked sample questions/i);
});
