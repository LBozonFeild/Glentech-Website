import type { CoachingSession, FocusSession, GradeItem, GradeSummary, Note, PracticeFocus, Progress, QuizAttempt, StudyPlan, Subject, Task, TaskPriority, TaskType } from './types';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body ? { 'content-type': 'application/json' } : {}),
      ...init?.headers,
    },
  });

  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Something went wrong. Please try again.');
  return body as T;
}

export const api = {
  subjects: () => request<Subject[]>('/api/subjects'),
  createSubject: (input: { name: string; color: string; examDate?: string | null; weeklyGoalMinutes?: number }) =>
    request<Subject>('/api/subjects', { method: 'POST', body: JSON.stringify(input) }),
  updateSubject: (id: string, input: Partial<Pick<Subject, 'name' | 'color' | 'examDate' | 'weeklyGoalMinutes'>>) =>
    request<Subject>(`/api/subjects/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) }),
  tasks: () => request<Task[]>('/api/tasks'),
  deleteTask: (id: string) =>
    request<void>(`/api/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  coachingSessions: () => request<CoachingSession[]>('/api/coaching-sessions'),
  createCoachingSession: (input: Omit<CoachingSession, 'id' | 'subjectName'>) =>
    request<CoachingSession>('/api/coaching-sessions', { method: 'POST', body: JSON.stringify(input) }),
  deleteCoachingSession: (id: string) =>
    request<void>(`/api/coaching-sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  focusSessions: () => request<FocusSession[]>('/api/focus-sessions'),
  createFocusSession: (input: { subjectId?: string | null; taskId?: string | null; startedAt: string; endedAt: string }) =>
    request<FocusSession>('/api/focus-sessions', { method: 'POST', body: JSON.stringify(input) }),
  createTask: (input: {
    subjectId: string;
    title: string;
    type: TaskType;
    dueAt?: string | null;
    plannedDate?: string | null;
    plannedStartTime?: string | null;
    priority: TaskPriority;
    estimatedMinutes: number;
  }) => request<Task>('/api/tasks', { method: 'POST', body: JSON.stringify(input) }),
  updateTask: (id: string, input: Partial<Pick<Task, 'status' | 'priority' | 'title' | 'dueAt' | 'estimatedMinutes' | 'plannedDate' | 'plannedStartTime'>>) =>
    request<Task>(`/api/tasks/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) }),
  notes: () => request<Note[]>('/api/notes'),
  createNote: (input: { subjectId: string; title: string; body: string; tags?: string }) =>
    request<Note>('/api/notes', { method: 'POST', body: JSON.stringify(input) }),
  updateNote: (id: string, input: { title?: string; body?: string; subjectId?: string; tags?: string; favorite?: boolean }) =>
    request<Note>(`/api/notes/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) }),
  deleteNote: (id: string) =>
    request<void>(`/api/notes/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  quizAttempts: () => request<QuizAttempt[]>('/api/quiz-attempts'),
  createQuizAttempt: (input: { subjectId: string; topic: string; score: number; totalQuestions: number; missedTopics: string }) =>
    request<QuizAttempt>('/api/quiz-attempts', { method: 'POST', body: JSON.stringify(input) }),
  grades: () => request<GradeItem[]>('/api/grades'),
  createGrade: (input: { subjectId: string; title: string; score: number; weight: number; assessmentDate?: string | null }) =>
    request<GradeItem>('/api/grades', { method: 'POST', body: JSON.stringify(input) }),
  updateGrade: (id: string, input: Partial<Pick<GradeItem, 'subjectId' | 'title' | 'score' | 'weight' | 'assessmentDate'>>) =>
    request<GradeItem>(`/api/grades/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) }),
  deleteGrade: (id: string) =>
    request<void>(`/api/grades/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  gradeSummary: (targetGrade: number) =>
    request<GradeSummary[]>(`/api/grade-summary?targetGrade=${encodeURIComponent(targetGrade)}`),
  progress: () => request<Progress>('/api/progress'),
  studyPlan: (input: { availableMinutes: number; subjectId?: string }) =>
    request<StudyPlan>('/api/assistant/study-plan', { method: 'POST', body: JSON.stringify(input) }),
  practiceFocus: (input: { subjectId: string; topic?: string }) =>
    request<PracticeFocus>('/api/assistant/practice-focus', { method: 'POST', body: JSON.stringify(input) }),
};
