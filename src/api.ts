import type { AuthUser, CoachingSession, FocusSession, FocusStartInput, FocusStartResult, FocusFinishInput, GeneratedPracticeSet, TeachBackFeedback, NoteExplanation, GradeItem, GradeSummary, Note, PracticeFocus, Progress, QuizAttempt, SchoolSession, StudyPlan, Subject, Task, TaskPriority, TaskType } from './types';

export interface AuthResult {
  user: AuthUser;
  expiresAt: string;
  previewSessionToken?: string;
}

const PREVIEW_SESSION_KEY = 'studyspace-preview-session';
let inMemoryPreviewSessionToken = '';

function isArenaPreview(): boolean {
  try {
    return typeof window !== 'undefined' && window.location.hostname.toLowerCase().endsWith('.e2b.app');
  } catch {
    return false;
  }
}

function isEmbeddedContext(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

function needsPreviewSessionFallback(): boolean {
  return isArenaPreview() || isEmbeddedContext();
}

function readPreviewSessionToken(): string {
  if (inMemoryPreviewSessionToken) return inMemoryPreviewSessionToken;
  try {
    const token = window.sessionStorage.getItem(PREVIEW_SESSION_KEY);
    if (token) return token;
  } catch { /* Storage may be unavailable in a restricted embedded context. */ }
  try {
    const token = window.localStorage.getItem(PREVIEW_SESSION_KEY);
    if (token) return token;
  } catch { /* Storage may be unavailable in a restricted embedded context. */ }
  return inMemoryPreviewSessionToken;
}

function savePreviewSessionToken(token: string, rememberMe: boolean): void {
  inMemoryPreviewSessionToken = token;
  try { window.sessionStorage.removeItem(PREVIEW_SESSION_KEY); } catch { /* Storage may be unavailable in a restricted embedded context. */ }
  try { window.localStorage.removeItem(PREVIEW_SESSION_KEY); } catch { /* Storage may be unavailable in a restricted embedded context. */ }
  try {
    const storage = rememberMe ? window.localStorage : window.sessionStorage;
    storage.setItem(PREVIEW_SESSION_KEY, token);
  } catch { /* Keep the token in memory for this page if embedded storage is blocked. */ }
}

function clearPreviewSessionToken(): void {
  inMemoryPreviewSessionToken = '';
  if (typeof window === 'undefined') return;
  try { window.sessionStorage.removeItem(PREVIEW_SESSION_KEY); } catch { /* Storage may be unavailable in a restricted embedded context. */ }
  try { window.localStorage.removeItem(PREVIEW_SESSION_KEY); } catch { /* Storage may be unavailable in a restricted embedded context. */ }
}

async function authenticate(path: '/api/auth/register' | '/api/auth/login', input: { handle: string; password: string; rememberMe: boolean }): Promise<AuthResult> {
  const result = await request<AuthResult>(path, { method: 'POST', body: JSON.stringify(input) });
  if (result.previewSessionToken) {
    savePreviewSessionToken(result.previewSessionToken, input.rememberMe);
    try {
      const verification = await request<{ user: AuthUser | null }>('/api/auth/me');
      if (verification.user?.id !== result.user.id) {
        throw new Error('The preview server did not verify the new session. Reload the preview and sign in again.');
      }
    } catch (error) {
      clearPreviewSessionToken();
      throw error;
    }
  } else if (needsPreviewSessionFallback()) {
    clearPreviewSessionToken();
    throw new Error('The embedded preview did not issue a session token. Reload the latest preview and try again.');
  }
  return result;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const method = (init?.method || 'GET').toUpperCase();
  const isCredentialSubmission = path === '/api/auth/register' || path === '/api/auth/login';
  const previewToken = isCredentialSubmission ? '' : readPreviewSessionToken();
  const isPreviewCredentialSubmission = isCredentialSubmission && needsPreviewSessionFallback();
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
  if (isPreviewCredentialSubmission) headers.set('x-studyspace-preview-session', 'arena');
  if (previewToken) {
    headers.set('authorization', `Bearer ${previewToken}`);
    headers.set('x-studyspace-session', previewToken);
  }
  let response: Response;
  try {
    response = await fetch(path, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...init,
      headers,
    });
  } catch (cause) {
    const reason = cause instanceof Error && cause.message ? ` (${cause.message})` : '';
    const error = new Error(`Could not reach ${method} ${path}. Check the connection to Studyline and try again${reason}.`);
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
      ? response.status === 502
        ? 'The API gateway returned an HTML 502 before the app could send its JSON response. Retry once; if it continues, the API function may be timing out.'
        : 'The server returned a web page instead of API JSON; check that the /api proxy is running.'
      : 'The server returned an invalid response instead of API JSON.';
    const error = new Error(`${method} ${path} failed with HTTP ${response.status}. ${detail}`);
    Object.assign(error, { status: response.status });
    throw error;
  }
  if (!response.ok) {
    if (response.status === 401 && !isCredentialSubmission) clearPreviewSessionToken();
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
  if (path === '/api/auth/me' && body && typeof body === 'object' && 'user' in body && body.user === null) {
    clearPreviewSessionToken();
  }
  return body as T;
}

export const api = {
  currentUser: () => request<{ user: AuthUser | null }>('/api/auth/me'),
  register: (input: { handle: string; password: string; rememberMe: boolean }) => authenticate('/api/auth/register', input),
  login: (input: { handle: string; password: string; rememberMe: boolean }) => authenticate('/api/auth/login', input),
  logout: async () => {
    await request<void>('/api/auth/logout', { method: 'POST' });
    clearPreviewSessionToken();
  },
  subjects: () => request<Subject[]>('/api/subjects'),
  createSubject: (input: { name: string; color: string; examDate?: string | null; weeklyGoalMinutes?: number }) =>
    request<Subject>('/api/subjects', { method: 'POST', body: JSON.stringify(input) }),
  tasks: () => request<Task[]>('/api/tasks'),
  coachingSessions: () => request<CoachingSession[]>('/api/coaching-sessions'),
  createCoachingSession: (input: Omit<CoachingSession, 'id' | 'subjectName'>) =>
    request<CoachingSession>('/api/coaching-sessions', { method: 'POST', body: JSON.stringify(input) }),
  deleteCoachingSession: (id: string) =>
    request<void>(`/api/coaching-sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  schoolSessions: () => request<SchoolSession[]>('/api/school-sessions'),
  saveSchoolSchedule: (input: { daysOfWeek: number[]; startTime?: string; endTime?: string }) =>
    request<SchoolSession[]>('/api/school-sessions', { method: 'PUT', body: JSON.stringify(input) }),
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
  studyPlan: (input: { availableMinutes: number; subjectId?: string; geminiApiKey?: string }) =>
    request<StudyPlan>('/api/assistant/study-plan', { method: 'POST', body: JSON.stringify(input) }),
  practiceFocus: (input: { subjectId: string; topic?: string }) =>
    request<PracticeFocus>('/api/assistant/practice-focus', { method: 'POST', body: JSON.stringify(input) }),
  practiceFromNotes: (input: { subjectId: string; geminiApiKey: string }) =>
    request<GeneratedPracticeSet>('/api/assistant/practice-from-notes', { method: 'POST', body: JSON.stringify(input) }),
  explainNote: (input: { subjectId: string; noteId: string; geminiApiKey: string }) =>
    request<NoteExplanation>('/api/assistant/explain-note', { method: 'POST', body: JSON.stringify(input) }),
  teachBack: (input: { subjectId: string; noteTitle: string; response: string; geminiApiKey: string }) =>
    request<TeachBackFeedback>('/api/assistant/teach-back', { method: 'POST', body: JSON.stringify(input) }),
};
