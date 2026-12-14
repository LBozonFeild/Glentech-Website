const DISCLAIMER = 'AI can make mistakes. Use the checked questions to practise, then verify details with your class materials.';

function latestAttempt(subjectId, attempts) {
  return attempts
    .filter((attempt) => attempt.subjectId === subjectId && Number(attempt.totalQuestions) > 0)
    .slice()
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
}

/** Selects a review focus from the student's topic input or most recent quiz result. */
export function choosePracticeFocus({ subjectId, topic = '', quizAttempts = [] } = {}) {
  const requestedTopic = typeof topic === 'string' ? topic.trim() : '';
  if (requestedTopic) {
    return {
      subjectId,
      focusTopic: requestedTopic,
      source: 'student-input',
      rationale: `Using “${requestedTopic}” because you entered that topic.`,
      disclaimer: DISCLAIMER,
    };
  }

  const latest = latestAttempt(subjectId, quizAttempts);
  const missedTopic = latest?.missedTopics
    ?.split(',')
    .map((item) => item.trim())
    .find(Boolean);
  if (missedTopic) {
    return {
      subjectId,
      focusTopic: missedTopic,
      source: 'recent-miss',
      rationale: `Prioritizing “${missedTopic}” because it was marked for review in your latest saved quiz.`,
      disclaimer: DISCLAIMER,
    };
  }

  if (latest?.topic?.trim()) {
    return {
      subjectId,
      focusTopic: latest.topic.trim(),
      source: 'recent-quiz',
      rationale: `Continuing with “${latest.topic.trim()}” from your latest saved quiz.`,
      disclaimer: DISCLAIMER,
    };
  }

  return {
    subjectId,
    focusTopic: null,
    source: 'general',
    rationale: 'No saved quiz result yet. Use the full reviewed set or enter a topic to focus your practice.',
    disclaimer: DISCLAIMER,
  };
}
