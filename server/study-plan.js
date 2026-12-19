const priorityWeight = { high: 20, medium: 12, low: 4 };
const DAY_MS = 24 * 60 * 60 * 1000;
const DISCLAIMER = 'This suggestion follows a few simple rules, not a prediction. Check the dates and choose what works for you.';

function latestAttemptFor(subjectId, attempts) {
  return attempts
    .filter((attempt) => attempt.subjectId === subjectId && Number(attempt.totalQuestions) > 0)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
}

function daysUntil(dueAt, now) {
  if (!dueAt) return null;
  const dueTime = Date.parse(dueAt);
  if (!Number.isFinite(dueTime)) return null;
  const due = new Date(dueTime);
  const dueDay = Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate());
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((dueDay - today) / DAY_MS);
}

function urgencyWeight(days) {
  if (days === null) return 0;
  if (days < 0) return 30;
  if (days === 0) return 24;
  if (days <= 2) return 18;
  if (days <= 7) return 10;
  return 3;
}

function quizWeakness(attempt) {
  if (!attempt || Number(attempt.totalQuestions) <= 0) return 0;
  const accuracy = Number(attempt.score) / Number(attempt.totalQuestions);
  return accuracy < 0.7 ? Math.round((0.7 - accuracy) * 30) : 0;
}

function makeRationale(task, days, availableMinutes, attempt) {
  const reasons = [];
  if (days === null) reasons.push('This task has no due date yet.');
  else if (days < 0) reasons.push('This task is overdue.');
  else if (days === 0) reasons.push('This task is due today.');
  else if (days <= 2) reasons.push(`This task is due in ${days} day${days === 1 ? '' : 's'}.`);
  else reasons.push(`This task is due in ${days} days.`);

  const priority = priorityWeight[task.priority] ? task.priority : 'medium';
  reasons.push(`Its priority is ${priority}.`);

  const estimate = Math.max(1, Number(task.estimatedMinutes) || 20);
  if (estimate <= availableMinutes) {
    reasons.push(`It fits your ${availableMinutes}-minute study window.`);
  } else {
    reasons.push(`It may take about ${estimate} minutes, so start with a ${availableMinutes}-minute chunk.`);
  }

  if (attempt) {
    const percentage = Math.round((Number(attempt.score) / Number(attempt.totalQuestions)) * 100);
    if (percentage < 70) {
      reasons.push(`Your recent quiz in ${task.subjectName || 'this subject'} was ${percentage}%, so reviewing it may help.`);
    }
    const reviewTopic = String(attempt.missedTopics || '').split(',').map((topic) => topic.trim()).find(Boolean);
    if (reviewTopic) reasons.push(`Your latest quiz marked “${reviewTopic}” for review.`);
  }

  const conflicts = [
    ...(task.schoolConflicts || []),
    ...(task.coachingConflicts || []),
  ];
  if (conflicts.length > 0) {
    reasons.push(`Its planned time conflicts with ${conflicts.map((conflict) => conflict.title || 'a saved commitment').join(' and ')}; consider adjusting the time.`);
  }
  return reasons;
}

/**
 * Choose a next task from the student's current work and quiz results.
 * The ranking is intentionally transparent so the student can see why a task won.
 */
export function recommendStudyPlan({ tasks = [], quizAttempts = [], availableMinutes = 25, subjectId, now = new Date() } = {}) {
  const minutes = Math.max(5, Math.min(180, Math.floor(Number(availableMinutes) || 25)));
  const candidates = tasks.filter((task) => task.status !== 'done' && (!subjectId || task.subjectId === subjectId));

  if (candidates.length === 0) {
    return {
      kind: 'empty',
      task: null,
      suggestedMinutes: null,
      practiceTopic: null,
      rationale: [],
      message: subjectId
        ? 'No open tasks match that subject. Add a task or choose another subject.'
        : 'No open tasks yet. Add a task and I can help you choose a next step.',
      disclaimer: DISCLAIMER,
    };
  }

  const ranked = candidates.map((task) => {
    const days = daysUntil(task.dueAt, now);
    const estimate = Math.max(1, Number(task.estimatedMinutes) || 20);
    const fitsWindow = estimate <= minutes;
    const timeWeight = fitsWindow ? 18 : -Math.min(26, (estimate - minutes) * 0.75);
    const attempt = latestAttemptFor(task.subjectId, quizAttempts);
    const priority = priorityWeight[task.priority] ? task.priority : 'medium';
    const score = urgencyWeight(days) + priorityWeight[priority] + timeWeight + quizWeakness(attempt);
    const schedulePenalty = (task.schoolConflicts?.length || task.coachingConflicts?.length) ? 35 : 0;

    return { task, days, estimate, attempt, score: score - schedulePenalty };
  });

  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.days === null) return 1;
    if (b.days === null) return -1;
    if (a.days !== b.days) return a.days - b.days;
    return String(a.task.id).localeCompare(String(b.task.id));
  });

  const chosen = ranked[0];
  const task = chosen.task;
  let remainingMinutes = minutes;
  const planItems = [];
  for (const candidate of ranked) {
    if (planItems.length >= 3 || remainingMinutes < 5) break;
    const plannedMinutes = Math.min(candidate.estimate, remainingMinutes);
    planItems.push({
      task: {
        id: candidate.task.id,
        title: candidate.task.title,
        subjectId: candidate.task.subjectId,
        subjectName: candidate.task.subjectName || 'Study task',
        subjectColor: candidate.task.subjectColor || '#35614d',
        dueAt: candidate.task.dueAt || null,
        priority: candidate.task.priority || 'medium',
        estimatedMinutes: candidate.estimate,
      },
      minutes: plannedMinutes,
    });
    remainingMinutes -= plannedMinutes;
  }
  return {
    kind: 'recommendation',
    task: {
      id: task.id,
      title: task.title,
      subjectId: task.subjectId,
      subjectName: task.subjectName || 'Study task',
      subjectColor: task.subjectColor || '#35614d',
      dueAt: task.dueAt || null,
      priority: task.priority || 'medium',
      estimatedMinutes: chosen.estimate,
    },
    suggestedMinutes: Math.min(minutes, chosen.estimate),
    planItems,
    totalPlannedMinutes: minutes - remainingMinutes,
    practiceTopic: chosen.attempt
      ? String(chosen.attempt.missedTopics || '').split(',').map((topic) => topic.trim()).find(Boolean) || chosen.attempt.topic?.trim() || null
      : null,
    rationale: makeRationale(task, chosen.days, minutes, chosen.attempt),
    message: `A good next step is “${task.title}”.`,
    disclaimer: DISCLAIMER,
  };
}
