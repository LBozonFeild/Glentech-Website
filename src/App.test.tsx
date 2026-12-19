/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { api } from './api';
import type { AuthUser, CoachingSession, FocusSession, GradeItem, GradeSummary, Note, Progress, QuizAttempt, SchoolSession, Subject, Task } from './types';

vi.mock('./api', () => ({
  api: {
    currentUser: vi.fn(),
    register: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    subjects: vi.fn(),
    createSubject: vi.fn(),
    tasks: vi.fn(),
    createTask: vi.fn(),
    updateTask: vi.fn(),
    coachingSessions: vi.fn(),
    createCoachingSession: vi.fn(),
    deleteCoachingSession: vi.fn(),
    schoolSessions: vi.fn(),
    saveSchoolSchedule: vi.fn(),
    focusSessions: vi.fn(),
    startFocusSession: vi.fn(),
    createFocusSession: vi.fn(),
    grades: vi.fn(),
    createGrade: vi.fn(),
    updateGrade: vi.fn(),
    deleteGrade: vi.fn(),
    gradeSummary: vi.fn(),
    notes: vi.fn(),
    createNote: vi.fn(),
    quizAttempts: vi.fn(),
    createQuizAttempt: vi.fn(),
    progress: vi.fn(),
    studyPlan: vi.fn(),
    practiceFocus: vi.fn(),
    practiceFromNotes: vi.fn(),
  },
}));

const authUser: AuthUser = { id: 'student-1', handle: 'sample_student' };

const subjects: Subject[] = [
  { id: 'subject-math', name: 'Mathematics (Syllabus D)', color: '#35614d', examDate: null, weeklyGoalMinutes: 180, archived: 0 },
  { id: 'subject-biology', name: 'Biology', color: '#2c9d81', examDate: null, weeklyGoalMinutes: 150, archived: 0 },
];

const coaching: CoachingSession = {
  id: 'coaching-math-monday', subjectId: 'subject-math', subjectName: 'Mathematics (Syllabus D)',
  title: 'Math coaching', dayOfWeek: 1, startTime: '16:00', endTime: '17:30',
};

const task: Task = {
  id: 'task-math-equations', subjectId: 'subject-math', subjectName: 'Mathematics (Syllabus D)', subjectColor: '#35614d',
  title: 'Practise two-step equations', type: 'revision', dueAt: '2026-12-16T00:00:00.000Z',
  plannedDate: null, plannedStartTime: null, coachingConflicts: [], priority: 'high', estimatedMinutes: 25,
  status: 'todo', notes: '', createdAt: '2026-12-10T12:00:00.000Z',
};

const notes: Note[] = [
  { id: 'note-math', subjectId: 'subject-math', subjectName: 'Mathematics (Syllabus D)', title: 'Equations', body: 'Undo operations in reverse order.', tags: 'algebra', favorite: 0, updatedAt: '2026-12-10T12:00:00.000Z' },
];

const attempts: QuizAttempt[] = [
  { id: 'attempt-math', subjectId: 'subject-math', topic: 'Fractions', score: 3, totalQuestions: 5, missedTopics: 'Equivalent fractions', createdAt: '2026-12-12T12:00:00.000Z' },
];

const grades: GradeItem[] = [
  { id: 'grade-equations', subjectId: 'subject-math', subjectName: 'Mathematics (Syllabus D)', title: 'Equation check', score: 84, weight: 20, assessmentDate: '2026-12-10', createdAt: '2026-12-10T12:00:00.000Z' },
  { id: 'grade-fractions', subjectId: 'subject-math', subjectName: 'Mathematics (Syllabus D)', title: 'Fractions practice', score: 76, weight: 25, assessmentDate: '2026-12-12', createdAt: '2026-12-12T12:00:00.000Z' },
  { id: 'grade-cells', subjectId: 'subject-biology', subjectName: 'Biology', title: 'Cell parts check', score: 88, weight: 30, assessmentDate: '2026-12-11', createdAt: '2026-12-11T12:00:00.000Z' },
];

const progress: Progress = {
  tasks: { total: 1, completed: 0, open: 1, overdue: 0, completionRate: 0 },
  quizAccuracy: 60,
  focus: {
    sessionCount: 1,
    totalMinutes: 25,
    week: [
      { date: '2026-12-08', minutes: 0 }, { date: '2026-12-09', minutes: 0 }, { date: '2026-12-10', minutes: 0 },
      { date: '2026-12-11', minutes: 0 }, { date: '2026-12-12', minutes: 0 }, { date: '2026-12-13', minutes: 0 }, { date: '2026-12-14', minutes: 25 },
    ],
  },
  subjects: [
    { id: 'subject-math', name: 'Mathematics (Syllabus D)', color: '#35614d', taskCount: 1, completedTasks: 0, quizScore: 3, quizQuestions: 5, taskProgress: 0, quizAccuracy: 60 },
    { id: 'subject-biology', name: 'Biology', color: '#2c9d81', taskCount: 0, completedTasks: 0, quizScore: 0, quizQuestions: 0, taskProgress: 0, quizAccuracy: null },
  ],
};

const focusSession: FocusSession = {
  id: 'focus-sample', subjectId: 'subject-math', subjectName: 'Mathematics (Syllabus D)', taskId: 'task-math-equations',
  taskTitle: 'Practise two-step equations', minutesStudied: 25,
  startedAt: '2026-12-14T11:00:00.000Z', endedAt: '2026-12-14T11:25:00.000Z',
};

function summaries(targetGrade = 80): GradeSummary[] {
  return [
    { subjectId: 'subject-math', subjectName: 'Mathematics (Syllabus D)', assessmentCount: 2, currentGrade: 79.6, gradedWeight: 45, remainingWeight: 55, targetGrade, requiredAverage: targetGrade === 80 ? 80.4 : 82.2 },
    { subjectId: 'subject-biology', subjectName: 'Biology', assessmentCount: 1, currentGrade: 88, gradedWeight: 30, remainingWeight: 70, targetGrade, requiredAverage: targetGrade === 80 ? 76.6 : 79.4 },
  ];
}

function setApiDefaults() {
  vi.mocked(api.currentUser).mockResolvedValue({ user: authUser });
  vi.mocked(api.register).mockResolvedValue({ user: authUser, expiresAt: '2026-12-15T00:00:00.000Z' });
  vi.mocked(api.login).mockResolvedValue({ user: authUser, expiresAt: '2026-12-15T00:00:00.000Z' });
  vi.mocked(api.logout).mockResolvedValue(undefined);
  vi.mocked(api.subjects).mockResolvedValue(subjects);
  vi.mocked(api.tasks).mockResolvedValue([task]);
  vi.mocked(api.coachingSessions).mockResolvedValue([coaching]);
  vi.mocked(api.schoolSessions).mockResolvedValue([]);
  vi.mocked(api.saveSchoolSchedule).mockResolvedValue([]);
  vi.mocked(api.focusSessions).mockResolvedValue([focusSession]);
  vi.mocked(api.grades).mockResolvedValue(grades);
  vi.mocked(api.gradeSummary).mockImplementation(async (targetGrade) => summaries(targetGrade));
  vi.mocked(api.notes).mockResolvedValue(notes);
  vi.mocked(api.quizAttempts).mockResolvedValue(attempts);
  vi.mocked(api.progress).mockResolvedValue(progress);
  vi.mocked(api.createTask).mockResolvedValue(task);
  vi.mocked(api.updateTask).mockResolvedValue(task);
  vi.mocked(api.createCoachingSession).mockResolvedValue(coaching);
  vi.mocked(api.deleteCoachingSession).mockResolvedValue(undefined);
  vi.mocked(api.createFocusSession).mockResolvedValue(focusSession);
  vi.mocked(api.startFocusSession).mockImplementation(async () => ({ token: 'focus-token', startedAt: new Date().toISOString() }));
  vi.mocked(api.createGrade).mockResolvedValue(grades[0]);
  vi.mocked(api.updateGrade).mockResolvedValue(grades[0]);
  vi.mocked(api.deleteGrade).mockResolvedValue(undefined);
  vi.mocked(api.createNote).mockResolvedValue(notes[0]);
  vi.mocked(api.createQuizAttempt).mockResolvedValue(attempts[0]);
  vi.mocked(api.studyPlan).mockResolvedValue({
    kind: 'recommendation', task, suggestedMinutes: 25, practiceTopic: 'Equivalent fractions', rationale: ['This task fits your available time.'],
    message: 'Try this next.', disclaimer: 'This suggestion follows a few simple rules, not a prediction.',
  });
  vi.mocked(api.practiceFromNotes).mockResolvedValue({
    questions: [
      { topic: 'Equations', prompt: 'What undoes addition?', options: ['Subtraction', 'Multiplication', 'Squaring'], answer: 'Subtraction', explanation: 'The note says to undo operations in reverse order.' },
      { topic: 'Equations', prompt: 'What undoes multiplication?', options: ['Division', 'Addition', 'Subtraction'], answer: 'Division', explanation: 'Division undoes multiplication.' },
      { topic: 'Equations', prompt: 'Which operation comes first when undoing 2x + 4?', options: ['Subtract 4', 'Add 4', 'Multiply by 4'], answer: 'Subtract 4', explanation: 'Undo addition before undoing multiplication.' },
    ],
    reviewTopic: 'Equivalent fractions',
    noteTitles: ['Equations'],
  });
  vi.mocked(api.practiceFocus).mockImplementation(async ({ subjectId, topic }) => ({
    subjectId,
    focusTopic: topic || (subjectId === 'subject-biology' ? 'Cell parts' : 'Equivalent fractions'),
    source: topic ? 'student-input' : 'recent-miss',
    rationale: topic ? 'Using the topic you entered.' : 'Using the latest missed quiz topic.',
    disclaimer: 'This rule-based helper uses checked sample questions.',
  }));
}

async function renderApp() {
  render(<App />);
  await screen.findByRole('heading', { level: 1, name: 'Today at the desk' });
  await waitFor(() => expect(document.querySelector('.loading-panel')).toBeNull());
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.clear();
});

beforeEach(() => {
  vi.resetAllMocks();
  window.localStorage.clear();
  setApiDefaults();
});

describe('Studyline user journeys', () => {
  it('guides students through the product features from the profile menu', async () => {
    const user = userEvent.setup();
    await renderApp();

    await user.click(screen.getByRole('button', { name: 'Take a feature tour' }));
    expect(await screen.findByRole('dialog', { name: 'Up next' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Skip' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByRole('dialog', { name: 'Find a next step' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByRole('dialog', { name: 'Next: Subjects' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Today at the desk' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Subjects' }));
    expect(screen.getByRole('heading', { name: 'My subjects' })).toBeTruthy();
    expect(await screen.findByRole('dialog', { name: 'Add a subject' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByRole('dialog', { name: 'Your subjects' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByRole('dialog', { name: 'Next: My work' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'My subjects' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'My work' }));
    expect(screen.getByRole('heading', { name: 'My work' })).toBeTruthy();
    expect(await screen.findByRole('dialog', { name: 'Add a task' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('surfaces upcoming O Level exams on Today with a direct review action', async () => {
    const user = userEvent.setup();
    const exam = new Date();
    exam.setDate(exam.getDate() + 4);
    const examDate = `${exam.getFullYear()}-${String(exam.getMonth() + 1).padStart(2, '0')}-${String(exam.getDate()).padStart(2, '0')}`;
    vi.mocked(api.subjects).mockResolvedValue([{ ...subjects[0], examDate }, subjects[1]]);
    await renderApp();

    const countdown = screen.getByRole('region', { name: 'Upcoming exams' });
    expect(within(countdown).getByText('Mathematics (Syllabus D)')).toBeTruthy();
    expect(within(countdown).getByText('4 days')).toBeTruthy();
    expect(within(countdown).getByText(/1 open task · latest quiz 60%/i)).toBeTruthy();
    await user.click(within(countdown).getByRole('button', { name: 'Review' }));
    expect(await screen.findByRole('heading', { name: 'Notes for Mathematics (Syllabus D)' })).toBeTruthy();
  });

  it('keeps the margin note hidden until a home control is tapped repeatedly', async () => {
    const user = userEvent.setup();
    await renderApp();

    expect(screen.queryByText('FOUND IN THE MARGIN')).toBeNull();
    const brand = screen.getByRole('button', { name: 'Studyline home' });
    for (let tap = 0; tap < 5; tap += 1) await user.click(brand);

    expect(await screen.findByText('Take a breath, get a drink, then come back to one question.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Dismiss margin note' }));
    expect(screen.queryByText('Take a breath, get a drink, then come back to one question.')).toBeNull();

    const today = screen.getByRole('button', { name: 'Today' });
    for (let tap = 0; tap < 5; tap += 1) await user.click(today);
    expect(await screen.findByText('Take a breath, get a drink, then come back to one question.')).toBeTruthy();
  });

  it('keeps Today focused without the three-card metrics row', async () => {
    await renderApp();

    expect(document.querySelector('.page-content .stats-grid')).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Up next' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Need a place to start?' })).toBeTruthy();
    expect(document.querySelectorAll('.today-focus-stack > .panel')).toHaveLength(2);
  });

  it('shows a public landing page without personal details and offers demo sign-in beside login', async () => {
    const user = userEvent.setup();
    vi.mocked(api.currentUser).mockResolvedValue({ user: null });
    vi.mocked(api.login).mockResolvedValue({ user: authUser, expiresAt: '2027-01-13T00:00:00.000Z' });
    render(<App />);

    expect(await screen.findByRole('heading', { name: /Make room for/i })).toBeTruthy();
    expect(screen.queryByText(/about me|note from me|what you’re studying/i)).toBeNull();
    expect(screen.getByRole('button', { name: 'Try demo · no sign-up' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Try demo · no sign-up' }));
    expect(await screen.findByRole('heading', { name: 'Today at the desk' })).toBeTruthy();
    expect(api.login).toHaveBeenCalledWith({ handle: 'studyspace_demo', password: 'StudySpaceDemo2026!', rememberMe: false });
  });

  it('registers an account with a remembered session, then lets the student sign out', async () => {
    const user = userEvent.setup();
    vi.mocked(api.currentUser).mockResolvedValue({ user: null });
    render(<App />);

    expect(await screen.findByRole('heading', { name: /Make room for/i })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Today at the desk' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Build your study space' }));
    expect(await screen.findByRole('heading', { name: 'A fresh start.' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'A fresh start.' })).toBeTruthy();
    await user.type(screen.getByLabelText('Handle / username'), 'ari_student');
    await user.type(screen.getByLabelText('Password'), 'A secure passphrase 2026');
    const passwordInput = screen.getByLabelText('Password') as HTMLInputElement;
    expect(passwordInput.type).toBe('password');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(passwordInput.type).toBe('text');
    await user.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(passwordInput.type).toBe('password');
    await user.click(screen.getByRole('checkbox', { name: 'Remember me on this device' }));
    vi.mocked(api.register).mockResolvedValue({
      user: { id: 'ari-id', handle: 'ari_student' },
      expiresAt: '2027-01-13T00:00:00.000Z',
    });
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('heading', { name: 'Today at the desk' })).toBeTruthy();
    expect(api.register).toHaveBeenCalledWith({
      handle: 'ari_student', password: 'A secure passphrase 2026', rememberMe: true,
    });
    expect(screen.getByText('ari_student')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(api.logout).toHaveBeenCalledOnce();
    expect(await screen.findByRole('heading', { name: /Make room for/i })).toBeTruthy();
  });

  it('returns to sign-in and clears private workspace data after a session expires', async () => {
    const user = userEvent.setup();
    await renderApp();
    expect(screen.getByText(task.title)).toBeTruthy();

    vi.mocked(api.updateTask).mockRejectedValueOnce(Object.assign(new Error('Your session has expired. Sign in again.'), { status: 401 }));
    await user.click(screen.getByRole('button', { name: `Mark ${task.title} complete` }));

    expect(await screen.findByRole('heading', { name: 'Welcome back.' })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/session expired/i);
    expect(screen.getByRole('alert').textContent).not.toMatch(/POST \/api\//i);
    expect(screen.queryByText(task.title)).toBeNull();
    expect(screen.queryByText(authUser.handle)).toBeNull();
  });

  it('customizes and restores a saved color theme and accent', async () => {
    const user = userEvent.setup();
    await renderApp();
    const app = document.querySelector('.app-shell') as HTMLDivElement;

    expect(app.getAttribute('data-theme')).toBe('paper');
    expect(app.style.getPropertyValue('--user-accent')).toBe('#35614d');
    await user.click(screen.getByText('Settings'));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Theme' }), 'bluegraph');
    fireEvent.change(screen.getByLabelText('Accent color'), { target: { value: '#bd482e' } });

    expect(app.getAttribute('data-theme')).toBe('bluegraph');
    expect(app.style.getPropertyValue('--user-accent')).toBe('#bd482e');
    await waitFor(() => {
      expect(window.localStorage.getItem('studyspace-theme')).toBe('bluegraph');
      expect(window.localStorage.getItem('studyspace-accent')).toBe('#bd482e');
    });

    cleanup();
    await renderApp();
    expect(document.querySelector('.app-shell')?.getAttribute('data-theme')).toBe('bluegraph');
    expect((document.querySelector('.app-shell') as HTMLDivElement).style.getPropertyValue('--user-accent')).toBe('#bd482e');

    await user.click(screen.getByText('Settings'));
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect((document.querySelector('.app-shell') as HTMLDivElement).style.getPropertyValue('--user-accent')).toBe('#315e7b');
    await waitFor(() => expect(window.localStorage.getItem('studyspace-accent')).toBeNull());
  });

  it('supports dark mode and a persistent dyslexia-friendly font preference', async () => {
    const user = userEvent.setup();
    await renderApp();
    const app = document.querySelector('.app-shell') as HTMLDivElement;
    await user.click(screen.getByText('Settings'));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Theme' }), 'dark');
    await user.click(screen.getByLabelText('Dyslexia-friendly font (OpenDyslexic)'));

    expect(app.getAttribute('data-theme')).toBe('dark');
    expect(app.classList.contains('access-dyslexia-font')).toBe(true);
    await waitFor(() => {
      expect(window.localStorage.getItem('studyspace-theme')).toBe('dark');
      expect(window.localStorage.getItem('studyspace-dyslexia-font')).toBe('true');
    });
  });

  it('uses the selected time, subject, and saved Gemini key for a connected study suggestion', async () => {
    window.localStorage.setItem('studyspace-gemini-api-key', 'AIza-example-key');
    vi.mocked(api.studyPlan).mockResolvedValueOnce({
      kind: 'recommendation', task, suggestedMinutes: 25, practiceTopic: 'Equivalent fractions',
      aiGuidance: 'Review equations, then practise equivalent fractions.', aiProvider: 'gemini',
      rationale: ['This task fits your available time.'], message: 'Try this next.',
      planItems: [
        { task, minutes: 25 },
        { task: { ...task, id: 'task-biology-review', subjectId: 'subject-biology', subjectName: 'Biology', title: 'Review cell structures' }, minutes: 20 },
      ],
      totalPlannedMinutes: 45,
      disclaimer: 'This suggestion follows a few simple rules, not a prediction.',
    });
    const user = userEvent.setup();
    await renderApp();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Available time' }), '45');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Subject (optional)' }), 'subject-biology');
    await user.click(screen.getByRole('button', { name: 'Find a next step' }));

    expect(await screen.findByText('This task fits your available time.')).toBeTruthy();
    expect(screen.getByText(/simple rules, not a prediction/i)).toBeTruthy();
    expect(screen.getByText('Equivalent fractions')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Practice Equivalent fractions' })).toBeTruthy();
    expect(screen.getByText(/Review equations, then practise equivalent fractions/i)).toBeTruthy();
    expect(screen.getByText('Session plan · 45 minutes')).toBeTruthy();
    expect(api.studyPlan).toHaveBeenCalledWith({ availableMinutes: 45, subjectId: 'subject-biology', geminiApiKey: 'AIza-example-key' });

    await user.click(screen.getByText('Settings'));
    const apiKeyInput = screen.getByLabelText('Gemini API key') as HTMLInputElement;
    expect(apiKeyInput.value).toBe('AIza-example-key');
    expect(apiKeyInput.type).toBe('password');
    await user.click(screen.getByRole('button', { name: 'Show Gemini API key' }));
    expect(apiKeyInput.type).toBe('text');
  });

  it('generates note-based questions with Gemini and surfaces their source', async () => {
    window.localStorage.setItem('studyspace-gemini-api-key', 'AIza-notes-key');
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Learn' }));
    await user.click(screen.getByRole('button', { name: 'Generate 3 questions from my notes' }));

    expect(await screen.findByText('What undoes addition?')).toBeTruthy();
    expect(screen.getByText(/AI-generated questions based on: Equations/)).toBeTruthy();
    expect(api.practiceFromNotes).toHaveBeenCalledWith({ subjectId: 'subject-math', geminiApiKey: 'AIza-notes-key' });
  });

  it('lets a student save, reveal, and remove a Gemini API key in browser settings', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByText('Settings'));
    const apiKeyInput = screen.getByLabelText('Gemini API key') as HTMLInputElement;
    await user.type(apiKeyInput, 'AIza-browser-key');
    await waitFor(() => expect(window.localStorage.getItem('studyspace-gemini-api-key')).toBe('AIza-browser-key'));
    expect(apiKeyInput.type).toBe('password');
    await user.click(screen.getByRole('button', { name: 'Show Gemini API key' }));
    expect(apiKeyInput.type).toBe('text');
    await user.click(screen.getByRole('button', { name: 'Remove API key' }));
    expect(apiKeyInput.value).toBe('');
    expect(window.localStorage.getItem('studyspace-gemini-api-key')).toBeNull();
  });

  it('offers only official CAIE O Level choices and creates a selected subject', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Subjects' }));

    const subjectPicker = screen.getByRole('combobox', { name: 'CAIE O Level subject' });
    expect(screen.queryByRole('textbox', { name: 'Subject name' })).toBeNull();
    expect(screen.getByRole('option', { name: 'Physics · 5054' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Mathematics - Additional · 4037' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: /Physical Science/ })).toBeNull();

    const history: Subject = { id: 'subject-history', name: 'History', color: '#a16443', examDate: '2027-01-20', weeklyGoalMinutes: 120, archived: 0 };
    vi.mocked(api.createSubject).mockImplementation(async () => {
      vi.mocked(api.subjects).mockResolvedValue([...subjects, history]);
      return history;
    });
    await user.selectOptions(subjectPicker, 'History');
    await user.type(screen.getByLabelText(/Next exam/), '2027-01-20');
    await user.clear(screen.getByLabelText(/Weekly study goal/));
    await user.type(screen.getByLabelText(/Weekly study goal/), '120');
    await user.click(screen.getByRole('button', { name: 'Add subject' }));

    expect(await screen.findByText('History added to your subjects.')).toBeTruthy();
    expect(await screen.findByRole('heading', { name: 'History' })).toBeTruthy();
    expect(api.createSubject).toHaveBeenCalledWith({ name: 'History', color: '#35614d', examDate: '2027-01-20', weeklyGoalMinutes: 120 });
  });

  it('shows weighted grades and saves a new assessment from the Grade Tracker', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Progress' }));

    expect(await screen.findByRole('heading', { name: 'Current grades & what-if estimates' })).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Fractions recent quiz accuracy' }).getAttribute('aria-valuenow')).toBe('60');
    expect(screen.getByText(/Revisit: Equivalent fractions/)).toBeTruthy();
    expect(screen.getByText('25 / 180 min')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Mathematics (Syllabus D) weekly study goal' }).getAttribute('aria-valuenow')).toBe('25');
    expect(screen.getByText('79.6%')).toBeTruthy();
    expect(screen.getByText(/80.4%/)).toBeTruthy();
    expect(screen.getByRole('table').textContent).toContain('25');

    await user.clear(screen.getByRole('spinbutton', { name: 'Target overall grade (%)' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Target overall grade (%)' }), '90');
    await user.click(screen.getByRole('button', { name: 'Update estimate' }));
    await waitFor(() => expect(api.gradeSummary).toHaveBeenLastCalledWith(90));
    expect(await screen.findByText(/82.2%/)).toBeTruthy();

    const created: GradeItem = {
      id: 'grade-unit-test', subjectId: 'subject-math', subjectName: 'Mathematics (Syllabus D)', title: 'Unit test',
      score: 91, weight: 10, assessmentDate: null, createdAt: '2026-12-14T12:00:00.000Z',
    };
    vi.mocked(api.createGrade).mockImplementation(async () => {
      vi.mocked(api.grades).mockResolvedValue([...grades, created]);
      return created;
    });

    await user.type(screen.getByRole('textbox', { name: 'Assessment name' }), 'Unit test');
    await user.type(screen.getByRole('spinbutton', { name: 'Score (%)' }), '91');
    await user.type(screen.getByRole('spinbutton', { name: 'Course weight (%)' }), '10');
    await user.click(screen.getByRole('button', { name: 'Save score' }));

    await screen.findByText('Assessment score saved to your grade tracker.');
    expect(api.createGrade).toHaveBeenCalledWith({
      subjectId: 'subject-math', title: 'Unit test', score: 91, weight: 10, assessmentDate: null,
    });
    expect(await screen.findByText('Unit test')).toBeTruthy();
  });

  it('turns saved subject notes into recall-and-reveal flashcards', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Learn' }));
    await user.click(await screen.findByRole('button', { name: 'Study flashcards (1)' }));

    expect(screen.getByText('What do you remember about Equations?')).toBeTruthy();
    expect(screen.getByText(/Card 1 of 1/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Show answer' }));
    expect(screen.getByText('Undo operations in reverse order.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Got it · next' }));
    expect(screen.getByText(/1 reviewed this session/)).toBeTruthy();
  });

  it('uses the latest missed topic to build reviewed practice and saves the answer', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Learn' }));
    const savedNote: Note = {
      id: 'note-fractions', subjectId: 'subject-math', subjectName: 'Mathematics (Syllabus D)', title: 'Fraction steps',
      body: 'Find a common denominator before adding.', tags: '', favorite: 0, updatedAt: '2026-12-14T12:00:00.000Z',
    };
    vi.mocked(api.createNote).mockImplementation(async () => {
      vi.mocked(api.notes).mockResolvedValue([...notes, savedNote]);
      return savedNote;
    });
    await user.click(screen.getByRole('button', { name: 'Add note' }));
    await user.type(screen.getByRole('textbox', { name: 'Note title' }), 'Fraction steps');
    await user.type(screen.getByRole('textbox', { name: 'Study note' }), 'Find a common denominator before adding.');
    await user.click(screen.getByRole('button', { name: 'Save note' }));
    expect(await screen.findByText('Fraction steps')).toBeTruthy();
    expect(api.createNote).toHaveBeenCalledWith({
      subjectId: 'subject-math', title: 'Fraction steps', body: 'Find a common denominator before adding.',
    });

    await user.click(screen.getByRole('button', { name: 'Choose checked questions' }));
    expect(await screen.findByText('Which fraction is equal to one half?')).toBeTruthy();
    expect(api.practiceFocus).toHaveBeenCalledWith({ subjectId: 'subject-math' });
    await user.click(screen.getByRole('radio', { name: '2/4' }));
    await user.click(screen.getByRole('button', { name: 'Check my answers' }));

    expect(await screen.findByText('Great recall!')).toBeTruthy();
    expect(api.createQuizAttempt).toHaveBeenCalledWith({
      subjectId: 'subject-math', topic: 'Fractions', score: 1, totalQuestions: 1, missedTopics: '',
    });
  });

  it('locks Hard Mode during the challenge and saves completed answers when time expires', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Learn' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Choose a subject' }), 'subject-biology');
    await user.click(screen.getByRole('checkbox', { name: /Hard mode/i }));
    await user.click(screen.getByRole('button', { name: 'Choose checked questions' }));
    expect(await screen.findByText(/assembles amino acids into proteins/i)).toBeTruthy();

    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Start 60-second hard quiz' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Ribosome' }));
    expect(screen.getByRole('timer', { name: '60 seconds remaining' })).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: /Hard mode/i }) as HTMLInputElement).disabled).toBe(true);

    await act(async () => { await vi.advanceTimersByTimeAsync(60_250); });
    expect(screen.getByText('Time is up')).toBeTruthy();
    expect((screen.getByRole('radio', { name: 'Ribosome' }) as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Save timed score' }));
    await act(async () => {
      for (let index = 0; index < 10; index += 1) await Promise.resolve();
    });

    expect(api.createQuizAttempt).toHaveBeenCalledWith({
      subjectId: 'subject-biology', topic: 'Cell parts', score: 1, totalQuestions: 1, missedTopics: '',
    });
    expect(screen.getByText('Timed practice saved.')).toBeTruthy();
  });

  it('tracks elapsed Focus Mode time and only saves when the student finishes', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Focus' }));
    expect(api.createFocusSession).not.toHaveBeenCalled();

    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Start focus timer' }));
    });
    await act(async () => { await Promise.resolve(); });
    await act(async () => { await Promise.resolve(); });
    const savedTimer = JSON.parse(window.localStorage.getItem('studyspace-active-focus-student-1') || 'null') as { startedAt: string; token: string } | null;
    expect(savedTimer?.startedAt).toBeTruthy();
    expect(savedTimer?.token).toBe('focus-token');
    await act(async () => { await vi.advanceTimersByTimeAsync(61_000); });
    expect(document.querySelector('.focus-clock')?.textContent).toBe('01:01');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Finish & save' }));
    });
    await act(async () => {
      for (let index = 0; index < 10; index += 1) await Promise.resolve();
    });

    expect(api.createFocusSession).toHaveBeenCalledTimes(1);
    expect(vi.mocked(api.createFocusSession).mock.calls[0][0]).toEqual({ token: 'focus-token' });
    expect(window.localStorage.getItem('studyspace-active-focus-student-1')).toBeNull();
    expect(screen.getByText('Focus time saved to your progress.')).toBeTruthy();
  });

  it('adds and removes a recurring coaching time from My Work', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: /My work/ }));

    const newCoaching: CoachingSession = {
      id: 'coaching-study', subjectId: 'subject-math', subjectName: 'Mathematics (Syllabus D)', title: 'Study coaching',
      dayOfWeek: 1, startTime: '18:00', endTime: '18:45',
    };
    vi.mocked(api.createCoachingSession).mockImplementation(async () => {
      vi.mocked(api.coachingSessions).mockResolvedValue([coaching, newCoaching]);
      return newCoaching;
    });
    vi.mocked(api.deleteCoachingSession).mockImplementation(async () => {
      vi.mocked(api.coachingSessions).mockResolvedValue([coaching]);
    });

    await user.type(screen.getByRole('textbox', { name: 'Session name' }), 'Study coaching');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Subject (optional)' }), 'subject-math');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Day' }), '1');
    fireEvent.change(screen.getByLabelText('Starts'), { target: { value: '18:00' } });
    fireEvent.change(screen.getByLabelText('Ends'), { target: { value: '18:45' } });
    await user.click(screen.getByRole('button', { name: 'Add time' }));

    expect(await screen.findByText('Study coaching')).toBeTruthy();
    expect(api.createCoachingSession).toHaveBeenCalledWith({
      title: 'Study coaching', subjectId: 'subject-math', dayOfWeek: 1, startTime: '18:00', endTime: '18:45',
    });
    await user.click(screen.getByRole('button', { name: 'Remove Study coaching on Mon' }));
    expect(await screen.findByText('Coaching time removed.')).toBeTruthy();
    expect(screen.queryByText('Study coaching')).toBeNull();
    expect(api.deleteCoachingSession).toHaveBeenCalledWith('coaching-study');
  });

  it('lets students choose school attendance days only from Sunday through Thursday', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: /My work/ }));

    expect(screen.getByRole('heading', { name: 'School times' })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'Friday' })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'Saturday' })).toBeNull();

    vi.mocked(api.saveSchoolSchedule).mockImplementation(async (input) => {
      const saved: SchoolSession[] = input.daysOfWeek.map((dayOfWeek) => ({
        id: `school-${dayOfWeek}`,
        dayOfWeek,
        startTime: input.startTime || '',
        endTime: input.endTime || '',
      }));
      vi.mocked(api.schoolSessions).mockResolvedValue(saved);
      return saved;
    });

    await user.click(screen.getByRole('checkbox', { name: 'Sunday' }));
    await user.click(screen.getByRole('checkbox', { name: 'Thursday' }));
    fireEvent.change(screen.getByLabelText('School ends'), { target: { value: '14:30' } });
    await user.click(screen.getByRole('button', { name: 'Save school times' }));

    expect(await screen.findByText('School schedule saved.')).toBeTruthy();
    expect(api.saveSchoolSchedule).toHaveBeenNthCalledWith(1, {
      daysOfWeek: [0, 4], startTime: '07:00', endTime: '14:30',
    });
    expect(document.querySelector('.school-list')?.textContent).toContain('Sunday');
    expect(document.querySelector('.school-list')?.textContent).toContain('Thursday');

    await user.click(screen.getByRole('checkbox', { name: 'Sunday' }));
    await user.click(screen.getByRole('button', { name: 'Save school times' }));
    expect(api.saveSchoolSchedule).toHaveBeenNthCalledWith(2, {
      daysOfWeek: [4], startTime: '07:00', endTime: '14:30',
    });
    await waitFor(() => expect(document.querySelector('.school-list')?.textContent).not.toContain('Sunday'));
    expect(document.querySelector('.school-list')?.textContent).toContain('Thursday');
  });

  it('shows a saved-plan warning when school hours overlap a study slot', async () => {
    const conflictingTask: Task = {
      ...task,
      id: 'task-school-overlap',
      title: 'Revise during school',
      plannedDate: '2026-12-14',
      plannedStartTime: '13:30',
      schoolConflicts: [{ id: 'school-monday', title: 'School hours', dayOfWeek: 1, startTime: '07:00', endTime: '14:00' }],
    };
    vi.mocked(api.tasks).mockResolvedValue([conflictingTask]);
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: /My work/ }));

    expect((await screen.findByRole('note')).textContent).toMatch(/Overlaps school hours \(Mon, ends 2:00 PM\)/);
    expect(screen.getByRole('note').textContent).toMatch(/This plan is saved; consider another time/i);
  });

  it('saves a study plan that overlaps coaching and shows a warning instead of blocking it', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: /My work/ }));

    const conflictingTask: Task = {
      ...task, id: 'task-overlap', title: 'Review equations', plannedDate: '2026-12-14', plannedStartTime: '16:30',
      coachingConflicts: [coaching],
    };
    vi.mocked(api.createTask).mockImplementation(async () => {
      vi.mocked(api.tasks).mockResolvedValue([task, conflictingTask]);
      return conflictingTask;
    });

    await user.type(screen.getByRole('textbox', { name: 'What do you need to do?' }), 'Review equations');
    fireEvent.change(screen.getByLabelText('Study date (optional)'), { target: { value: '2026-12-14' } });
    fireEvent.change(screen.getByLabelText('Start time (optional)'), { target: { value: '16:30' } });
    await user.click(screen.getByRole('button', { name: 'Add to my work' }));

    expect(await screen.findByText(/Task added, but it overlaps Math coaching/i)).toBeTruthy();
    expect((await screen.findByRole('note')).textContent).toMatch(/This plan is saved/i);
    expect(api.createTask).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Review equations', subjectId: 'subject-math', plannedDate: '2026-12-14', plannedStartTime: '16:30',
    }));
  });
});
