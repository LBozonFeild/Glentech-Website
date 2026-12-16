import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeGrades } from './grade-tracker.js';

const subjects = [{ id: 'math', name: 'Mathematics (Syllabus D)' }, { id: 'biology', name: 'Biology' }];

test('summarizes weighted grades and the average needed across remaining course weight', () => {
  const summaries = summarizeGrades(subjects, [
    { subjectId: 'math', score: 80, weight: 20 },
    { subjectId: 'math', score: 70, weight: 30 },
  ], 80);

  assert.deepEqual(summaries[0], {
    subjectId: 'math',
    subjectName: 'Mathematics (Syllabus D)',
    assessmentCount: 2,
    currentGrade: 74,
    gradedWeight: 50,
    remainingWeight: 50,
    targetGrade: 80,
    requiredAverage: 86,
  });
  assert.equal(summaries[1].currentGrade, null);
  assert.equal(summaries[1].gradedWeight, 0);
  assert.equal(summaries[1].remainingWeight, 100);
  assert.equal(summaries[1].requiredAverage, 80);
});

test('identifies unreachable targets and completed course weighting without dividing by zero', () => {
  const [unreachable] = summarizeGrades(subjects, [
    { subjectId: 'math', score: 40, weight: 80 },
  ], 90);
  assert.equal(unreachable.currentGrade, 40);
  assert.equal(unreachable.remainingWeight, 20);
  assert.equal(unreachable.requiredAverage, 290);

  const [complete] = summarizeGrades(subjects, [
    { subjectId: 'math', score: 92, weight: 100 },
  ], 90);
  assert.equal(complete.currentGrade, 92);
  assert.equal(complete.remainingWeight, 0);
  assert.equal(complete.requiredAverage, null);
});
