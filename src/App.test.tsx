/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { api } from './api';
import type { CoachingSession, FocusSession, GradeItem, GradeSummary, Note, Progress, QuizAttempt, Subject, Task } from './types';

vi.mock('./api', () => ({
  api: {
    subjects: vi.fn(),
    createSubject: vi.fn(),
    tasks: vi.fn(),
    createTask: vi.fn(),
    updateTask: vi.fn(),
    coachingSessions: vi.fn(),
    createCoachingSession: vi.fn(),
    deleteCoachingSession: vi.fn(),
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
  },
}));

const subjects: Subject[] = [
  { id: 'subject-math', name: 'Mathematics', color: '#35614d', examDate: null, weeklyGoalMinutes: 180, archived: 0 },
  { id: 'subject-science', name: 'Science', color: '#2c9d81', examDate: null, weeklyGoalMinutes: 150, archived: 0 },
];

const coaching: CoachingSession = {
  id: 'coaching-math-monday', subjectId: 'subject-math', subjectName: 'Mathematics',
  title: 'Math coaching', dayOfWeek: 1, startTime: '16:00', endTime: '17:30',
};

const task: Task = {
  id: 'task-math-equations', subjectId: 'subject-math', subjectName: 'Mathematics', subjectColor: '#35614d',
  title: 'Practise two-step equations', type: 'revision', dueAt: '2026-12-16T00:00:00.000Z',
  plannedDate: null, plannedStartTime: null, coachingConflicts: [], priority: 'high', estimatedMinutes: 25,
  status: 'todo', notes: '', createdAt: '2026-12-10T12:00:00.000Z',
};

const notes: Note[] = [
  { id: 'note-math', subjectId: 'subject-math', subjectName: 'Mathematics', title: 'Equations', body: 'Undo operations in reverse order.', tags: 'algebra', favorite: 0, updatedAt: '2026-12-10T12:00:00.000Z' },
];

const attempts: QuizAttempt[] = [
  { id: 'attempt-math', subjectId: 'subject-math', topic: 'Fractions', score: 3, totalQuestions: 5, missedTopics: 'Equivalent fractions', createdAt: '2026-12-12T12:00:00.000Z' },
];

const grades: GradeItem[] = [
  { id: 'grade-equations', subjectId: 'subject-math', subjectName: 'Mathematics', title: 'Equation check', score: 84, weight: 20, assessmentDate: '2026-12-10', createdAt: '2026-12-10T12:00:00.000Z' },
  { id: 'grade-fractions', subjectId: 'subject-math', subjectName: 'Mathematics', title: 'Fractions practice', score: 76, weight: 25, assessmentDate: '2026-12-12', createdAt: '2026-12-12T12:00:00.000Z' },
  { id: 'grade-cells', subjectId: 'subject-science', subjectName: 'Science', title: 'Cell parts check', score: 88, weight: 30, assessmentDate: '2026-12-11', createdAt: '2026-12-11T12:00:00.000Z' },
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
    { id: 'subject-math', name: 'Mathematics', color: '#35614d', taskCount: 1, completedTasks: 0, quizScore: 3, quizQuestions: 5, taskProgress: 0, quizAccuracy: 60 },
    { id: 'subject-science', name: 'Science', color: '#2c9d81', taskCount: 0, completedTasks: 0, quizScore: 0, quizQuestions: 0, taskProgress: 0, quizAccuracy: null },
  ],
};

const focusSession: FocusSession = {
  id: 'focus-sample', subjectId: 'subject-math', subjectName: 'Mathematics', taskId: 'task-math-equations',
  taskTitle: 'Practise two-step equations', minutesStudied: 25,
  startedAt: '2026-12-14T11:00:00.000Z', endedAt: '2026-12-14T11:25:00.000Z',
};

function summaries(targetGrade = 80): GradeSummary[] {
  return [
    { subjectId: 'subject-math', subjectName: 'Mathematics', assessmentCount: 2, currentGrade: 79.6, gradedWeight: 45, remainingWeight: 55, targetGrade, requiredAverage: targetGrade === 80 ? 80.4 : 82.2 },
    { subjectId: 'subject-science', subjectName: 'Science', assessmentCount: 1, currentGrade: 88, gradedWeight: 30, remainingWeight: 70, targetGrade, requiredAverage: targetGrade === 80 ? 76.6 : 79.4 },
  ];
}

function setApiDefaults() {
  vi.mocked(api.subjects).mockResolvedValue(subjects);
  vi.mocked(api.tasks).mockResolvedValue([task]);
  vi.mocked(api.coachingSessions).mockResolvedValue([coaching]);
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
    kind: 'recommendation', task, suggestedMinutes: 25, rationale: ['This task fits your available time.'],
    message: 'Try this next.', disclaimer: 'This suggestion follows a few simple rules, not a prediction.',
  });
  vi.mocked(api.practiceFocus).mockImplementation(async ({ subjectId, topic }) => ({
    subjectId,
    focusTopic: topic || (subjectId === 'subject-science' ? 'Cell parts' : 'Equivalent fractions'),
    source: topic ? 'student-input' : 'recent-miss',
    rationale: topic ? 'Using the topic you entered.' : 'Using the latest missed quiz topic.',
    disclaimer: 'This rule-based helper uses checked sample questions.',
  }));
}

async function renderApp() {
  render(<App />);
  await screen.findByRole('heading', { level: 1, name: 'Today at the desk' });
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

describe('StudySpace user journeys', () => {
  it('keeps the margin note hidden until a home control is tapped repeatedly', async () => {
    const user = userEvent.setup();
    await renderApp();

    expect(screen.queryByText('FOUND IN THE MARGIN')).toBeNull();
    const brand = screen.getByRole('button', { name: 'StudySpace home' });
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

  it('switches to the read-only mentor view and persists accessible display settings', async () => {
    const user = userEvent.setup();
    await renderApp();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Demo role' }), 'mentor');
    expect(await screen.findByRole('heading', { name: 'Support the student’s next step.' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Add a task/i })).toBeNull();
    expect(screen.getByText('READ-ONLY SAMPLE VIEW')).toBeTruthy();

    await user.click(screen.getByText('Display'));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Theme' }), 'rosewood');
    await user.click(screen.getByRole('checkbox', { name: 'Large text' }));
    await user.click(screen.getByRole('checkbox', { name: 'High contrast' }));
    expect(document.querySelector('.app-shell')?.getAttribute('data-theme')).toBe('rosewood');
    expect(document.querySelector('.app-shell')?.classList.contains('access-large-text')).toBe(true);
    expect(document.querySelector('.app-shell')?.classList.contains('access-high-contrast')).toBe(true);
    expect(window.localStorage.getItem('studyspace-large-text')).toBe('true');
    expect(window.localStorage.getItem('studyspace-high-contrast')).toBe('true');
    await waitFor(() => expect(window.localStorage.getItem('studyspace-theme')).toBe('rosewood'));
  });

  it('customizes and restores a saved color theme and accent', async () => {
    const user = userEvent.setup();
    await renderApp();
    const app = document.querySelector('.app-shell') as HTMLDivElement;

    expect(app.getAttribute('data-theme')).toBe('paper');
    expect(app.style.getPropertyValue('--user-accent')).toBe('#35614d');
    await user.click(screen.getByText('Display'));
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

    await user.click(screen.getByText('Display'));
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect((document.querySelector('.app-shell') as HTMLDivElement).style.getPropertyValue('--user-accent')).toBe('#315e7b');
    await waitFor(() => expect(window.localStorage.getItem('studyspace-accent')).toBeNull());
  });

  it('uses the selected time and subject for a transparent Today study suggestion', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Available time' }), '45');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Subject (optional)' }), 'subject-science');
    await user.click(screen.getByRole('button', { name: 'Find a next step' }));

    expect(await screen.findByText('This task fits your available time.')).toBeTruthy();
    expect(screen.getByText(/simple rules, not a prediction/i)).toBeTruthy();
    expect(api.studyPlan).toHaveBeenCalledWith({ availableMinutes: 45, subjectId: 'subject-science' });
  });

  it('picks a subject from the Cambridge dropdown and adds it with the chosen color', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Subjects' }));

    // The manual subject-name text field is gone; a searchable combobox replaces it.
    expect(screen.queryByRole('textbox', { name: 'Subject name' })).toBeNull();
    const picker = screen.getByRole('combobox', { name: /Choose a subject/ });

    const history: Subject = { id: 'subject-history', name: 'History', color: '#a16443', examDate: null, weeklyGoalMinutes: 0, archived: 0 };
    vi.mocked(api.createSubject).mockImplementation(async () => {
      vi.mocked(api.subjects).mockResolvedValue([...subjects, history]);
      return history;
    });

    // Search narrows the list by syllabus code, showing the official name and code together.
    await user.click(picker);
    await user.type(picker, '2147');
    const listbox = within(screen.getByRole('listbox', { name: 'Cambridge O Level subjects' }));
    const historyOption = await listbox.findByRole('option', { name: /History/ });
    expect(historyOption.textContent).toContain('2147');
    expect(listbox.getAllByRole('option')).toHaveLength(1);

    // Search by name, select the subject, and add it through the existing API flow.
    await user.clear(picker);
    await user.type(picker, 'history');
    await user.click(listbox.getByRole('option', { name: /History/ }));
    expect((picker as HTMLInputElement).value).toBe('History');
    expect(screen.getByText('2147')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Add subject' }));

    expect(await screen.findByText('History added to your subjects.')).toBeTruthy();
    expect(await screen.findByRole('heading', { name: 'History' })).toBeTruthy();
    expect(api.createSubject).toHaveBeenCalledWith({ name: 'History', color: '#35614d' });
  });

  it('marks subjects already added and refuses to add them a second time', async () => {
    const user = userEvent.setup();
    const history: Subject = { id: 'subject-history', name: 'History', color: '#a16443', examDate: null, weeklyGoalMinutes: 0, archived: 0 };
    vi.mocked(api.subjects).mockResolvedValue([...subjects, history]);
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Subjects' }));

    const picker = screen.getByRole('combobox', { name: /Choose a subject/ });
    await user.click(picker);
    await user.type(picker, 'hist');

    // The already-added subject stays visible, clearly marked, and cannot be selected.
    const listbox = within(screen.getByRole('listbox', { name: 'Cambridge O Level subjects' }));
    const option = await listbox.findByRole('option', { name: /History/ });
    expect(option.getAttribute('aria-disabled')).toBe('true');
    expect(option.textContent).toContain('Added');
    await user.click(option);
    expect((picker as HTMLInputElement).value).toBe('hist');

    // Submitting without a valid pick never reaches the API.
    await user.click(screen.getByRole('button', { name: 'Add subject' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Choose a subject from the Cambridge list.');
    expect(api.createSubject).not.toHaveBeenCalled();
  });

  it('shows weighted grades and saves a new assessment from the Grade Tracker', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Progress' }));

    expect(await screen.findByRole('heading', { name: 'Current grades & what-if estimates' })).toBeTruthy();
    expect(screen.getByText('79.6%')).toBeTruthy();
    expect(screen.getByText(/80.4%/)).toBeTruthy();
    expect(screen.getByRole('table').textContent).toContain('25');

    await user.clear(screen.getByRole('spinbutton', { name: 'Target overall grade (%)' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Target overall grade (%)' }), '90');
    await user.click(screen.getByRole('button', { name: 'Update estimate' }));
    await waitFor(() => expect(api.gradeSummary).toHaveBeenLastCalledWith(90));
    expect(await screen.findByText(/82.2%/)).toBeTruthy();

    const created: GradeItem = {
      id: 'grade-unit-test', subjectId: 'subject-math', subjectName: 'Mathematics', title: 'Unit test',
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

  it('uses the latest missed topic to build reviewed practice and saves the answer', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Learn' }));
    const savedNote: Note = {
      id: 'note-fractions', subjectId: 'subject-math', subjectName: 'Mathematics', title: 'Fraction steps',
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

    await user.click(screen.getByRole('button', { name: 'Choose my questions' }));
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
    await user.selectOptions(screen.getByRole('combobox', { name: 'Choose a subject' }), 'subject-science');
    await user.click(screen.getByRole('checkbox', { name: /Hard mode/i }));
    await user.click(screen.getByRole('button', { name: 'Choose my questions' }));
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
      subjectId: 'subject-science', topic: 'Cell parts', score: 1, totalQuestions: 1, missedTopics: '',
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
    const savedTimer = JSON.parse(window.localStorage.getItem('studyspace-active-focus') || 'null') as { startedAt: string; token: string } | null;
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
    expect(window.localStorage.getItem('studyspace-active-focus')).toBeNull();
    expect(screen.getByText('Focus time saved to your progress.')).toBeTruthy();
  });

  it('adds and removes a recurring coaching time from My Work', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: /My work/ }));

    const newCoaching: CoachingSession = {
      id: 'coaching-study', subjectId: 'subject-math', subjectName: 'Mathematics', title: 'Study coaching',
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
