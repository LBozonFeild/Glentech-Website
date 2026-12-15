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
    updateSubject: vi.fn(),
    tasks: vi.fn(),
    createTask: vi.fn(),
    updateTask: vi.fn(),
    deleteTask: vi.fn(),
    coachingSessions: vi.fn(),
    createCoachingSession: vi.fn(),
    deleteCoachingSession: vi.fn(),
    focusSessions: vi.fn(),
    createFocusSession: vi.fn(),
    grades: vi.fn(),
    createGrade: vi.fn(),
    updateGrade: vi.fn(),
    deleteGrade: vi.fn(),
    gradeSummary: vi.fn(),
    notes: vi.fn(),
    createNote: vi.fn(),
    updateNote: vi.fn(),
    deleteNote: vi.fn(),
    quizAttempts: vi.fn(),
    createQuizAttempt: vi.fn(),
    progress: vi.fn(),
    studyPlan: vi.fn(),
    practiceFocus: vi.fn(),
  },
}));

const subjects: Subject[] = [
  { id: 'subject-math', name: 'Mathematics', color: '#6d63d9', examDate: null, weeklyGoalMinutes: 180, archived: 0 },
  { id: 'subject-science', name: 'Science', color: '#2c9d81', examDate: null, weeklyGoalMinutes: 150, archived: 0 },
];

const coaching: CoachingSession = {
  id: 'coaching-math-monday', subjectId: 'subject-math', subjectName: 'Mathematics',
  title: 'Math coaching', dayOfWeek: 1, startTime: '16:00', endTime: '17:30',
};

const task: Task = {
  id: 'task-math-equations', subjectId: 'subject-math', subjectName: 'Mathematics', subjectColor: '#6d63d9',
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
    { id: 'subject-math', name: 'Mathematics', color: '#6d63d9', taskCount: 1, completedTasks: 0, quizScore: 3, quizQuestions: 5, taskProgress: 0, quizAccuracy: 60 },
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
  vi.mocked(api.updateSubject).mockResolvedValue(subjects[0]);
  vi.mocked(api.tasks).mockResolvedValue([task]);
  vi.mocked(api.deleteTask).mockResolvedValue(undefined);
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
  vi.mocked(api.createGrade).mockResolvedValue(grades[0]);
  vi.mocked(api.updateGrade).mockResolvedValue(grades[0]);
  vi.mocked(api.deleteGrade).mockResolvedValue(undefined);
  vi.mocked(api.createNote).mockResolvedValue(notes[0]);
  vi.mocked(api.updateNote).mockResolvedValue(notes[0]);
  vi.mocked(api.deleteNote).mockResolvedValue(undefined);
  vi.mocked(api.createQuizAttempt).mockResolvedValue(attempts[0]);
  vi.mocked(api.studyPlan).mockResolvedValue({
    kind: 'recommendation', task, suggestedMinutes: 25, rationale: ['This task fits your available time.'],
    message: 'Try this next.', disclaimer: 'AI can make mistakes.',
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
  await screen.findByRole('heading', { level: 1, name: /student/i });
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
  it('switches to the read-only mentor view and persists accessible display settings', async () => {
    const user = userEvent.setup();
    await renderApp();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Demo role' }), 'mentor');
    expect(await screen.findByRole('heading', { name: 'Support the student’s next step.' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Add a task/i })).toBeNull();
    expect(screen.getByText('READ-ONLY SAMPLE VIEW')).toBeTruthy();

    await user.click(screen.getByText('Display'));
    await user.click(screen.getByRole('checkbox', { name: 'Large text' }));
    await user.click(screen.getByRole('checkbox', { name: 'High contrast' }));
    expect(document.querySelector('.app-shell')?.classList.contains('access-large-text')).toBe(true);
    expect(document.querySelector('.app-shell')?.classList.contains('access-high-contrast')).toBe(true);
    expect(window.localStorage.getItem('studyspace-large-text')).toBe('true');
    expect(window.localStorage.getItem('studyspace-high-contrast')).toBe('true');
  });

  it('uses the selected time and subject for a transparent Today study suggestion', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Available time' }), '45');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Subject (optional)' }), 'subject-science');
    await user.click(screen.getByRole('button', { name: 'Find my next step' }));

    expect(await screen.findByText('This task fits your available time.')).toBeTruthy();
    expect(screen.getByText(/rule-based helper uses your real tasks and study results/i)).toBeTruthy();
    expect(api.studyPlan).toHaveBeenCalledWith({ availableMinutes: 45, subjectId: 'subject-science' });
  });

  it('creates a subject and reloads the subject card from saved data', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Subjects' }));

    const history: Subject = { id: 'subject-history', name: 'History', color: '#a16443', examDate: null, weeklyGoalMinutes: 0, archived: 0 };
    vi.mocked(api.createSubject).mockImplementation(async () => {
      vi.mocked(api.subjects).mockResolvedValue([...subjects, history]);
      return history;
    });
    await user.type(screen.getByRole('textbox', { name: 'Subject name' }), 'History');
    await user.click(screen.getByRole('button', { name: 'Add subject' }));

    expect(await screen.findByText('History added to your subjects.')).toBeTruthy();
    expect(await screen.findByRole('heading', { name: 'History' })).toBeTruthy();
    expect(api.createSubject).toHaveBeenCalledWith({ name: 'History', color: '#6d63d9' });
  });

  it('creates a subject with an exam date and weekly goal', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Subjects' }));

    const physics: Subject = { id: 'subject-physics', name: 'Physics', color: '#2c9d81', examDate: '2027-03-05T00:00:00.000Z', weeklyGoalMinutes: 240, archived: 0 };
    vi.mocked(api.createSubject).mockImplementation(async () => {
      vi.mocked(api.subjects).mockResolvedValue([...subjects, physics]);
      return physics;
    });

    await user.type(screen.getByRole('textbox', { name: 'Subject name' }), 'Physics');
    fireEvent.change(screen.getByLabelText(/Exam date/), { target: { value: '2027-03-05' } });
    fireEvent.change(screen.getByLabelText(/Weekly goal/), { target: { value: '240' } });
    await user.click(screen.getByRole('button', { name: 'Add subject' }));

    expect(await screen.findByRole('heading', { name: 'Physics' })).toBeTruthy();
    expect(await screen.findByText(/Next exam/)).toBeTruthy();
    expect(api.createSubject).toHaveBeenCalledWith({ name: 'Physics', color: '#6d63d9', examDate: '2027-03-05', weeklyGoalMinutes: 240 });
  });

  it('updates the exam date and weekly goal from the subject card', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Subjects' }));

    const updated: Subject = { ...subjects[0], examDate: '2027-05-20T00:00:00.000Z', weeklyGoalMinutes: 300 };
    vi.mocked(api.updateSubject).mockImplementation(async () => {
      vi.mocked(api.subjects).mockResolvedValue([updated, subjects[1]]);
      return updated;
    });

    await user.click(screen.getByRole('button', { name: 'Edit Mathematics' }));
    const editForm = screen.getByRole('form', { name: 'Edit Mathematics' });
    fireEvent.change(within(editForm).getByLabelText(/Exam date/), { target: { value: '2027-05-20' } });
    fireEvent.change(within(editForm).getByLabelText(/Weekly goal/), { target: { value: '300' } });
    await user.click(within(editForm).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Subject updated.')).toBeTruthy();
    expect(api.updateSubject).toHaveBeenCalledWith('subject-math', {
      name: 'Mathematics', color: '#6d63d9', examDate: '2027-05-20', weeklyGoalMinutes: 300,
    });
    expect(await screen.findByText(/Next exam/)).toBeTruthy();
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
    fireEvent.click(screen.getByRole('button', { name: 'Start focus timer' }));
    const savedTimer = JSON.parse(window.localStorage.getItem('studyspace-active-focus') || 'null') as { startedAt: string } | null;
    expect(savedTimer?.startedAt).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(61_000); });
    expect(document.querySelector('.focus-clock')?.textContent).toBe('01:01');
    fireEvent.click(screen.getByRole('button', { name: 'Finish & save' }));
    await act(async () => {
      for (let index = 0; index < 10; index += 1) await Promise.resolve();
    });

    expect(api.createFocusSession).toHaveBeenCalledTimes(1);
    const input = vi.mocked(api.createFocusSession).mock.calls[0][0];
    expect(Date.parse(input.endedAt) - Date.parse(input.startedAt)).toBe(61_000);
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

  it('favorites a note, edits its text, and deletes it', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Learn' }));

    vi.mocked(api.updateNote).mockImplementation(async (_id, input) => {
      const updated: Note = { ...notes[0], ...input, favorite: input.favorite === undefined ? notes[0].favorite : input.favorite ? 1 : 0 };
      vi.mocked(api.notes).mockResolvedValue([updated]);
      return updated;
    });
    vi.mocked(api.deleteNote).mockImplementation(async () => {
      vi.mocked(api.notes).mockResolvedValue([]);
      return undefined;
    });

    await user.click(screen.getByRole('button', { name: 'Add Equations to favorites' }));
    expect(await screen.findByText('Note updated.')).toBeTruthy();
    expect(api.updateNote).toHaveBeenCalledWith('note-math', { favorite: true });

    await user.click(screen.getByRole('button', { name: 'Edit Equations' }));
    const editForm = screen.getByRole('form', { name: 'Edit note Equations' });
    fireEvent.change(within(editForm).getByLabelText('Study note'), { target: { value: 'Undo operations in reverse order, then check each step.' } });
    await user.click(within(editForm).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText(/check each step/)).toBeTruthy();
    expect(api.updateNote).toHaveBeenCalledWith('note-math', {
      title: 'Equations', body: 'Undo operations in reverse order, then check each step.', tags: 'algebra',
    });

    await user.click(screen.getByRole('button', { name: 'Delete Equations' }));
    expect(await screen.findByText('Note removed.')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Equations' })).toBeNull();
    expect(api.deleteNote).toHaveBeenCalledWith('note-math');
  });

  it('deletes a task from My work', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: /My work/ }));

    vi.mocked(api.deleteTask).mockImplementation(async () => {
      vi.mocked(api.tasks).mockResolvedValue([]);
      return undefined;
    });

    await user.click(screen.getByRole('button', { name: 'Delete Practise two-step equations' }));
    expect(await screen.findByText('Task removed from your work list.')).toBeTruthy();
    expect(screen.queryByText('Practise two-step equations')).toBeNull();
    expect(api.deleteTask).toHaveBeenCalledWith('task-math-equations');
  });
});
