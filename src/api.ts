import type { AuthUser, CoachingSession, FocusSession, FocusStartInput, FocusStartResult, FocusFinishInput, GradeItem, GradeSummary, Note, PracticeFocus, Progress, QuizAttempt, StudyPlan, Subject, Task, TaskPriority, TaskType } from './types';

export interface AuthResult {
  user: AuthUser;
  expiresAt: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const method = (init?.method || 'GET').toUpperCase();
  let response: Response;
  try {
    response = await fetch(path, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...init,
      headers: {
        ...(init?.body ? { 'content-type': 'application/json' } : {}),
        ...init?.headers,
      },
    });
  } catch (cause) {
    const reason = cause instanceof Error && cause.message ? ` (${cause.message})` : '';
    const error = new Error(`Could not reach ${method} ${path}. Check the connection to StudySpace and try again${reason}.`);
    Object.assign(error, { status: 0, cause });
    throw error;
  }

  if (response.status === 204) return undefined as T;
  const responseText = await response.text().catch(() => '');
  let body: unknown = {};
  try {
    body = responseText ? JSON.parse(responseText) as unknown : {};
  } catch {
    const detail = response.headers.get('content-type')?.includes('text/html')
      ? 'The server returned a web page instead of API JSON; check that the /api proxy is running.'
      : 'The server returned an invalid response instead of API JSON.';
    const error = new Error(`${method} ${path} failed with HTTP ${response.status}. ${detail}`);
    Object.assign(error, { status: response.status });
    throw error;
  }
  if (!response.ok) {
    const serverMessage = body && typeof body === 'object' && 'error' in body
      ? (body as { error?: unknown }).error
      : null;
    const message = typeof serverMessage === 'string'
      ? serverMessage
      : `${response.statusText || 'Request failed'} (HTTP ${response.status}).`;
    const error = new Error(`${method} ${path}: ${message}`);
    Object.assign(error, { status: response.status });
    throw error;
  }
  return body as T;
}

export const api = {
  currentUser: () => request<{ user: AuthUser | null }>('/api/auth/me'),
  register: (input: { name: string; email: string; password: string; rememberMe: boolean }) =>
    request<AuthResult>('/api/auth/register', { method: 'POST', body: JSON.stringify(input) }),
  login: (input: { email: string; password: string; rememberMe: boolean }) =>
    request<AuthResult>('/api/auth/login', { method: 'POST', body: JSON.stringify(input) }),
  logout: () => request<void>('/api/auth/logout', { method: 'POST' }),
  subjects: () => request<Subject[]>('/api/subjects'),
  createSubject: (input: { name: string; color: string }) =>
    request<Subject>('/api/subjects', { method: 'POST', body: JSON.stringify(input) }),
  tasks: () => request<Task[]>('/api/tasks'),
  coachingSessions: () => request<CoachingSession[]>('/api/coaching-sessions'),
  createCoachingSession: (input: Omit<CoachingSession, 'id' | 'subjectName'>) =>
    request<CoachingSession>('/api/coaching-sessions', { method: 'POST', body: JSON.stringify(input) }),
  deleteCoachingSession: (id: string) =>
    request<void>(`/api/coaching-sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  focusSessions: () => request<FocusSession[]>('/api/focus-sessions'),
  startFocusSession: (input: FocusStartInput) =>
    request<FocusStartResult>('/api/focus-sessions/start', { method: 'POST', body: JSON.stringify(input) }),
  createFocusSession: (input: FocusFinishInput) =>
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
