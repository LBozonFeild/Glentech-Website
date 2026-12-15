import { useCallback, useEffect, useState } from 'react';
import type { CSSProperties, FormEvent, ReactNode } from 'react';
import { api } from './api';
import type { CoachingSession, FocusSession, GradeItem, GradeSummary, Note, PracticeFocus, Progress, QuizAttempt, StudyPlan, Subject, Task, TaskPriority, TaskType } from './types';

type Screen = 'today' | 'subjects' | 'work' | 'learn' | 'focus' | 'progress';
type DemoRole = 'student' | 'mentor';
interface ActiveFocusTimer { startedAt: string; subjectId: string | null; taskId: string | null; goalMinutes: number }

const screens: Array<{ id: Screen; label: string; icon: 'home' | 'book' | 'check' | 'learn' | 'chart' | 'clock' }> = [

  { id: 'today', label: 'Today', icon: 'home' },
  { id: 'subjects', label: 'Subjects', icon: 'book' },
  { id: 'work', label: 'My work', icon: 'check' },
  { id: 'learn', label: 'Learn', icon: 'learn' },
  { id: 'focus', label: 'Focus', icon: 'clock' },
  { id: 'progress', label: 'Progress', icon: 'chart' },
];

const pageCopy: Record<Screen, { title: string; subtitle: string }> = {
  today: { title: 'Your study space', subtitle: 'A little structure can make a big difference.' },
  subjects: { title: 'My subjects', subtitle: 'Keep each class and its work together.' },
  work: { title: 'My work', subtitle: 'See what is coming up and choose one next step.' },
  learn: { title: 'My learning', subtitle: 'Review your notes, then check what you remember.' },
  focus: { title: 'Focus mode', subtitle: 'Work on one task, then log the time you actually studied.' },
  progress: { title: 'My progress', subtitle: 'Small steps add up. Here is how your study is going.' },
};

function Icon({ name, size = 20 }: { name: 'home' | 'book' | 'check' | 'learn' | 'chart' | 'sparkle' | 'calendar' | 'clock' | 'arrow' | 'plus' | 'checkmark' | 'pencil' | 'trash' | 'star'; size?: number }) {
  const shapes: Record<string, ReactNode> = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21z" /><path d="M4 5.5v13A2.5 2.5 0 0 1 6.5 16H20M8 7h8M8 10h6" /></>,
    check: <><rect x="4" y="4" width="16" height="16" rx="3" /><path d="m8 12 2.5 2.5L16 9" /></>,
    learn: <><path d="M3 5.5c3-1.6 6-.8 9 1.1v13c-3-1.9-6-2.7-9-1.1z" /><path d="M21 5.5c-3-1.6-6-.8-9 1.1v13c3-1.9 6-2.7 9-1.1z" /><path d="M6 9h3M15 9h3" /></>,
    chart: <><path d="M4 19V5M4 19h17" /><rect x="7" y="12" width="3" height="5" rx="1" /><rect x="13" y="8" width="3" height="9" rx="1" /><rect x="19" y="4" width="2" height="13" rx="1" /></>,
    sparkle: <><path d="m12 3 1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5z" /><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    checkmark: <><path d="m5 12 4 4L19 6" /></>,
    pencil: <><path d="M4 20h4L19.4 8.6a2 2 0 0 0-2.8-2.8L5 17.2V21z" /><path d="m14.5 7.5 2.8 2.8" /></>,
    trash: <><path d="M4 7h16" /><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /><path d="m6 7 1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13" /><path d="M10 11v6M14 11v6" /></>,
    star: <><path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.7l5.8-.8z" /></>,
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{shapes[name]}</svg>;
}

function formatDate(value: string | null, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) {
  if (!value) return 'No due date';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date not set';
  return new Intl.DateTimeFormat(undefined, options).format(date);
}

function formatPlannedDate(value: string) {
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(date);
}

function formatTime(value: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return value;
  const date = new Date(2000, 0, 1, Number(match[1]), Number(match[2]));
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date);
}

function weekdayLabel(dayOfWeek: number) {
  const date = new Date(Date.UTC(2024, 0, 7 + dayOfWeek));
  return new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: 'UTC' }).format(date);
}

function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder ? `${hours} hr ${remainder} min` : `${hours} hr`;
}

function formatTimer(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}

function formatTimestampTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return formatTime(`${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`);
}

function dueLabel(value: string | null) {
  if (!value) return 'No due date';
  const target = new Date(value);
  if (Number.isNaN(target.getTime())) return 'Date not set';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  const days = Math.round((target.getTime() - today.getTime()) / 86400000);
  if (days < 0) return 'Overdue';
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  if (days <= 7) return `In ${days} days`;
  return formatDate(value);
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function readDisplayPreference(key: string) {
  try { return typeof window !== 'undefined' && window.localStorage.getItem(key) === 'true'; }
  catch { return false; }
}

function readActiveFocusTimer(): ActiveFocusTimer | null {
  try {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('studyspace-active-focus') : null;
    if (!saved) return null;
    const value = JSON.parse(saved) as Partial<ActiveFocusTimer>;
    if (typeof value.startedAt !== 'string' || !Number.isFinite(Date.parse(value.startedAt))) return null;
    if (![15, 25, 45].includes(Number(value.goalMinutes))) return null;
    if (value.subjectId !== null && typeof value.subjectId !== 'string') return null;
    if (value.taskId !== null && typeof value.taskId !== 'string') return null;
    return {
      startedAt: value.startedAt,
      subjectId: value.subjectId ?? null,
      taskId: value.taskId ?? null,
      goalMinutes: Number(value.goalMinutes),
    };
  } catch { return null; }
}

function App() {
  const [screen, setScreen] = useState<Screen>('today');
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [coachingSessions, setCoachingSessions] = useState<CoachingSession[]>([]);
  const [focusSessions, setFocusSessions] = useState<FocusSession[]>([]);
  const [grades, setGrades] = useState<GradeItem[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [plan, setPlan] = useState<StudyPlan | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [studyMinutes, setStudyMinutes] = useState(25);
  const [planSubject, setPlanSubject] = useState('');
  const [filterSubject, setFilterSubject] = useState('all');
  const [learnSubject, setLearnSubject] = useState('');
  const [demoRole, setDemoRole] = useState<DemoRole>('student');
  const [largeText, setLargeText] = useState(() => readDisplayPreference('studyspace-large-text'));
  const [highContrast, setHighContrast] = useState(() => readDisplayPreference('studyspace-high-contrast'));
  const [activeFocus, setActiveFocus] = useState<ActiveFocusTimer | null>(readActiveFocusTimer);
  const [focusNow, setFocusNow] = useState(Date.now());

  const loadData = useCallback(async (showLoading = true): Promise<boolean> => {
    if (showLoading) setLoading(true);
    try {
      const [nextSubjects, nextTasks, nextCoachingSessions, nextFocusSessions, nextGrades, nextNotes, nextAttempts, nextProgress] = await Promise.all([
        api.subjects(), api.tasks(), api.coachingSessions(), api.focusSessions(), api.grades(), api.notes(), api.quizAttempts(), api.progress(),
      ]);
      setSubjects(nextSubjects);
      setTasks(nextTasks);
      setCoachingSessions(nextCoachingSessions);
      setFocusSessions(nextFocusSessions);
      setGrades(nextGrades);
      setNotes(nextNotes);
      setAttempts(nextAttempts);
      setProgress(nextProgress);
      setError('');
      return true;
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load your study space.');
      return false;
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  const getGradeSummary = useCallback((targetGrade: number) => api.gradeSummary(targetGrade), []);

  useEffect(() => { void loadData(); }, [loadData]);
  useEffect(() => {
    try { window.localStorage.setItem('studyspace-large-text', String(largeText)); } catch { /* Preferences are optional. */ }
  }, [largeText]);
  useEffect(() => {
    try { window.localStorage.setItem('studyspace-high-contrast', String(highContrast)); } catch { /* Preferences are optional. */ }
  }, [highContrast]);
  useEffect(() => {
    try {
      if (activeFocus) window.localStorage.setItem('studyspace-active-focus', JSON.stringify(activeFocus));
      else window.localStorage.removeItem('studyspace-active-focus');
    } catch { /* Focus timing still works if storage is unavailable. */ }
  }, [activeFocus]);
  useEffect(() => {
    setFocusNow(Date.now());
    if (!activeFocus) return undefined;
    const timer = window.setInterval(() => setFocusNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeFocus]);
  useEffect(() => {
    if (subjects.length > 0 && !subjects.some((subject) => subject.id === learnSubject)) {
      setLearnSubject(subjects[0].id);
    }
    if (!subjects.some((subject) => subject.id === planSubject)) setPlanSubject('');
    if (filterSubject !== 'all' && !subjects.some((subject) => subject.id === filterSubject)) setFilterSubject('all');
  }, [subjects, learnSubject, planSubject, filterSubject]);

  async function runAction<T>(action: () => Promise<T>, successMessage: string): Promise<T> {
    setNotice('');
    setError('');
    try {
      const result = await action();
      const refreshed = await loadData(false);
      if (!refreshed) throw new Error('Saved, but the refreshed data could not be loaded. Try again.');
      setNotice(successMessage);
      return result;
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'That action did not work. Please try again.');
      throw actionError;
    }
  }

  async function requestStudyPlan() {
    setPlanLoading(true);
    setPlan(null);
    setNotice('');
    setError('');
    try {
      const result = await api.studyPlan({
        availableMinutes: studyMinutes,
        ...(planSubject ? { subjectId: planSubject } : {}),
      });
      setPlan(result);
    } catch (planError) {
      setError(planError instanceof Error ? planError.message : 'Could not make a study suggestion.');
    } finally {
      setPlanLoading(false);
    }
  }

  async function createSubject(input: { name: string; color: string; examDate?: string | null; weeklyGoalMinutes?: number }) {
    await runAction(() => api.createSubject(input), `${input.name} added to your subjects.`);
  }

  async function updateSubject(id: string, input: { name: string; color: string; examDate: string | null; weeklyGoalMinutes: number }) {
    await runAction(() => api.updateSubject(id, input), 'Subject updated.');
  }

  async function createTask(input: {
    subjectId: string;
    title: string;
    type: TaskType;
    dueAt?: string | null;
    plannedDate?: string | null;
    plannedStartTime?: string | null;
    priority: TaskPriority;
    estimatedMinutes: number;
  }) {
    const created = await runAction(() => api.createTask(input), 'Task added to your work list.');
    if (created.coachingConflicts.length > 0) {
      const overlaps = created.coachingConflicts.map((session) => `${session.title} at ${formatTime(session.startTime)}–${formatTime(session.endTime)}`).join(', ');
      setNotice(`Task added, but it overlaps ${overlaps}. See the warning beside it.`);
    }
  }

  async function createCoachingSession(input: Omit<CoachingSession, 'id' | 'subjectName'>) {
    await runAction(() => api.createCoachingSession(input), 'Weekly coaching time added.');
  }

  async function deleteCoachingSession(session: CoachingSession) {
    await runAction(() => api.deleteCoachingSession(session.id), 'Coaching time removed.');
  }

  function startFocusSession(input: { subjectId: string | null; taskId: string | null; goalMinutes: number }) {
    if (activeFocus) return;
    setNotice('');
    setError('');
    setActiveFocus({ ...input, startedAt: new Date().toISOString() });
  }

  async function finishFocusSession() {
    if (!activeFocus) return;
    try {
      await runAction(() => api.createFocusSession({
        subjectId: activeFocus.subjectId,
        taskId: activeFocus.taskId,
        startedAt: activeFocus.startedAt,
        endedAt: new Date().toISOString(),
      }), 'Focus time saved to your progress.');
      setActiveFocus(null);
    } catch {
      // The shared app alert explains the failure; keep the timer active to avoid losing time.
    }
  }

  function discardFocusSession() {
    setActiveFocus(null);
    setNotice('Focus session discarded; no time was recorded.');
    setError('');
  }

  async function updateTask(task: Task) {
    const nextStatus = task.status === 'done' ? 'todo' : 'done';
    try {
      await runAction(() => api.updateTask(task.id, { status: nextStatus }), nextStatus === 'done' ? 'Nice work — task completed.' : 'Task moved back to your list.');
    } catch {
      // The shared alert already explains the failure.
    }
  }

  async function createNote(input: { subjectId: string; title: string; body: string; tags?: string }) {
    await runAction(() => api.createNote(input), 'Note saved.');
  }

  async function updateNote(id: string, input: { title?: string; body?: string; tags?: string; favorite?: boolean }) {
    await runAction(() => api.updateNote(id, input), 'Note updated.');
  }

  async function deleteNote(note: Note) {
    await runAction(() => api.deleteNote(note.id), 'Note removed.');
  }

  async function deleteTask(task: Task) {
    await runAction(() => api.deleteTask(task.id), 'Task removed from your work list.');
  }

  async function saveAttempt(input: { subjectId: string; topic: string; score: number; totalQuestions: number; missedTopics: string }) {
    await runAction(() => api.createQuizAttempt(input), 'Quiz result saved to your progress.');
  }

  async function createGrade(input: { subjectId: string; title: string; score: number; weight: number; assessmentDate?: string | null }) {
    await runAction(() => api.createGrade(input), 'Assessment score saved to your grade tracker.');
  }

  async function deleteGrade(grade: GradeItem) {
    await runAction(() => api.deleteGrade(grade.id), `${grade.title} removed from your grade tracker.`);
  }

  async function requestPracticeFocus(input: { subjectId: string; topic?: string }) {
    return api.practiceFocus(input);
  }

  const page = pageCopy[screen];
  const activeTasks = tasks.filter((task) => task.status !== 'done');
  const completedToday = progress?.tasks.completed ?? 0;

  return (
    <div className={`app-shell ${largeText ? 'access-large-text' : ''} ${highContrast ? 'access-high-contrast' : ''}`}>
      <aside className="sidebar" aria-label="Main navigation">
        <button className="brand" type="button" onClick={() => setScreen('today')} aria-label="StudySpace home">
          <span className="brand-mark"><Icon name="learn" size={22} /></span>
          <span className="brand-name">study<span>space</span></span>
        </button>

        <div className="nav-label">{demoRole === 'student' ? 'STUDY MENU' : 'DEMO VIEW'}</div>
        <nav className={`nav-list ${demoRole === 'mentor' ? 'mentor-nav-list' : ''}`}>
          {demoRole === 'student' ? screens.map((item) => (
            <button
              className={`nav-item ${screen === item.id ? 'active' : ''}`}
              key={item.id}
              type="button"
              onClick={() => setScreen(item.id)}
              aria-label={item.label}
              aria-current={screen === item.id ? 'page' : undefined}
            >
              <Icon name={item.icon} size={19} />
              <span>{item.label}</span>
              {item.id === 'work' && activeTasks.length > 0 && <span className="nav-count">{activeTasks.length}</span>}
            </button>
          )) : <button className="nav-item active" type="button" aria-label="Student view" onClick={() => setDemoRole('student')}><Icon name="home" size={19} /><span>Student view</span></button>}
        </nav>

        <div className="sidebar-spacer" />
        <div className="sidebar-tip">
          <div className="tip-icon"><Icon name="sparkle" size={18} /></div>
          <strong>Small steps count</strong>
          <p>Pick one thing. Give it your attention. That is progress.</p>
        </div>
        <div className="sidebar-profile">
          <div className="avatar">S</div>
          <div><strong>{demoRole === 'student' ? 'Sample student' : 'Teacher / parent'}</strong><span>Fictional demo view</span></div>
          <span className="profile-dot" aria-label="Demo profile" />
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div>
            <p className="topbar-date">{new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())}</p>
            <h1>{demoRole === 'mentor' ? 'Teacher / parent view' : screen === 'today' ? `${greeting()}, student` : page.title}</h1>
            <p className="topbar-subtitle">{demoRole === 'mentor' ? 'A read-only look at the sample student’s study progress.' : screen === 'today' ? 'Ready for one good study step?' : page.subtitle}</p>
          </div>
          <div className="topbar-actions">
            {activeFocus && <button className="button button-soft button-small focus-running-link" type="button" onClick={() => { setDemoRole('student'); setScreen('focus'); }}><Icon name="clock" size={15} />{formatTimer(Math.max(0, Math.floor((focusNow - Date.parse(activeFocus.startedAt)) / 1000)))}</button>}
            <label className="field role-switch"><span className="sr-only">Demo role</span><select aria-label="Demo role" value={demoRole} onChange={(event) => setDemoRole(event.target.value as DemoRole)}><option value="student">Student view</option><option value="mentor">Teacher / parent view</option></select></label>
            <details className="display-settings">
              <summary className="button button-quiet button-small">Display</summary>
              <div className="display-settings-panel">
                <label className="display-option"><input type="checkbox" checked={largeText} onChange={(event) => setLargeText(event.target.checked)} /><span>Large text</span></label>
                <label className="display-option"><input type="checkbox" checked={highContrast} onChange={(event) => setHighContrast(event.target.checked)} /><span>High contrast</span></label>
                <p>Saved in this browser only.</p>
              </div>
            </details>
            <div className="topbar-badge"><span className="status-dot" /> Sample workspace</div>
          </div>
        </header>

        {error && <div className="alert alert-error" role="alert"><strong>Something needs attention.</strong><span>{error}</span><button type="button" className="text-button" onClick={() => void loadData()}>Try again</button></div>}
        {notice && <div className="alert alert-success" role="status"><Icon name="checkmark" size={18} /><span>{notice}</span><button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}>×</button></div>}

        {loading ? (
          <section className="loading-panel" aria-live="polite"><span className="spinner" /><p>Getting your study space ready…</p></section>
        ) : (
          <div className="page-content">
            {demoRole === 'mentor' ? (
              <MentorScreen progress={progress} tasks={tasks} attempts={attempts} subjects={subjects} focusSessions={focusSessions} />
            ) : <>
            {screen === 'today' && (
              <TodayScreen
                subjects={subjects}
                tasks={tasks}
                progress={progress}
                completedToday={completedToday}
                availableMinutes={studyMinutes}
                onAvailableMinutes={setStudyMinutes}
                selectedSubject={planSubject}
                onSelectedSubject={setPlanSubject}
                plan={plan}
                planLoading={planLoading}
                onRequestPlan={() => void requestStudyPlan()}
                onOpenLearn={(subjectId) => { setLearnSubject(subjectId); setScreen('learn'); }}
                onGoToWork={() => setScreen('work')}
                onGoToSubjects={() => setScreen('subjects')}
                onToggleTask={(task) => { void updateTask(task); }}
              />
            )}
            {screen === 'subjects' && <SubjectsScreen subjects={subjects} tasks={tasks} onCreate={createSubject} onUpdate={updateSubject} onOpenWork={(id) => { setFilterSubject(id); setScreen('work'); }} />}
            {screen === 'work' && <WorkScreen subjects={subjects} tasks={tasks} coachingSessions={coachingSessions} filterSubject={filterSubject} onFilterSubject={setFilterSubject} onCreate={createTask} onCreateCoaching={createCoachingSession} onDeleteCoaching={deleteCoachingSession} onDelete={deleteTask} onToggle={updateTask} />}
            {screen === 'learn' && <LearnScreen subjects={subjects} notes={notes} attempts={attempts} selectedSubject={learnSubject} onSelectedSubject={setLearnSubject} onCreateNote={createNote} onUpdateNote={updateNote} onDeleteNote={deleteNote} onSaveAttempt={saveAttempt} onRequestPractice={requestPracticeFocus} />}
            {screen === 'focus' && <FocusScreen subjects={subjects} tasks={tasks} sessions={focusSessions} activeFocus={activeFocus} elapsedSeconds={activeFocus ? Math.max(0, Math.floor((focusNow - Date.parse(activeFocus.startedAt)) / 1000)) : 0} onStart={startFocusSession} onFinish={() => void finishFocusSession()} onDiscard={discardFocusSession} />}
            {screen === 'progress' && <ProgressScreen progress={progress} attempts={attempts} subjects={subjects} grades={grades} onCreateGrade={createGrade} onDeleteGrade={deleteGrade} onGetGradeSummary={getGradeSummary} />}
            </>}
          </div>
        )}

        <footer className="page-footer"><span>Made for focused, kinder study sessions.</span><span>AI suggestions can be wrong — check your class materials.</span></footer>
      </main>
    </div>
  );
}

function TodayScreen({
  subjects, tasks, progress, completedToday, availableMinutes, onAvailableMinutes, selectedSubject,
  onSelectedSubject, plan, planLoading, onRequestPlan, onOpenLearn, onGoToWork, onGoToSubjects, onToggleTask,
}: {
  subjects: Subject[]; tasks: Task[]; progress: Progress | null; completedToday: number; availableMinutes: number;
  onAvailableMinutes: (minutes: number) => void; selectedSubject: string; onSelectedSubject: (id: string) => void;
  plan: StudyPlan | null; planLoading: boolean; onRequestPlan: () => void;
  onOpenLearn: (subjectId: string) => void; onGoToWork: () => void; onGoToSubjects: () => void; onToggleTask: (task: Task) => void;
}) {
  const openTasks = tasks.filter((task) => task.status !== 'done');
  const nextTasks = openTasks.slice(0, 3);
  const completionRate = progress?.tasks.completionRate ?? 0;

  return (
    <>
      <section className="welcome-row">
        <div>
          <p className="eyebrow">YOUR NEXT STEP, MADE SIMPLE</p>
          <h2>Make room for what matters.</h2>
          <p className="muted-copy">Your subjects, deadlines, and study notes — together in one calm space.</p>
        </div>
        <div className="week-pill"><span className="week-pill-icon"><Icon name="calendar" size={17} /></span><span><small>OPEN WORK</small><strong>{openTasks.length} tasks to focus on</strong></span></div>
      </section>

      <section className="quick-start-strip" aria-label="How to get started">
        <span className="quick-start-number">3 STEPS</span>
        <div className="quick-start-copy"><strong>New here? Start in under a minute.</strong><p>Choose a subject, add a due task, then review a note or try the checked quiz.</p></div>
        <button className="text-action" type="button" onClick={onGoToSubjects}>Begin with subjects <Icon name="arrow" size={15} /></button>
      </section>

      <section className="stats-grid" aria-label="Study overview">
        <StatCard label="Open tasks" value={String(progress?.tasks.open ?? 0)} detail="Across your subjects" icon="check" tone="lavender" />
        <StatCard label="Completed" value={String(completedToday)} detail={`${completionRate}% overall completion`} icon="chart" tone="mint" />
        <StatCard label="Quiz accuracy" value={progress?.quizAccuracy === null || progress?.quizAccuracy === undefined ? '—' : `${progress.quizAccuracy}%`} detail="From saved practice" icon="learn" tone="peach" />
      </section>

      <div className="dashboard-grid">
        <section className="panel ai-panel">
          <div className="panel-heading">
            <div className="assistant-mark"><Icon name="sparkle" size={21} /></div>
            <div><div className="panel-kicker">YOUR STUDY HELPER <span className="beta-tag">SMART SUGGESTION</span></div><h2>What should I study now?</h2></div>
          </div>
          <p className="panel-description">Tell me how much time you have. I’ll look at your open tasks and recent practice, then explain the suggestion.</p>
          <div className="planner-controls">
            <label className="field compact-field"><span>Available time</span><select value={availableMinutes} onChange={(event) => onAvailableMinutes(Number(event.target.value))}><option value={15}>15 minutes</option><option value={25}>25 minutes</option><option value={45}>45 minutes</option><option value={60}>1 hour</option></select></label>
            <label className="field compact-field"><span>Subject <em>(optional)</em></span><select value={selectedSubject} onChange={(event) => onSelectedSubject(event.target.value)}><option value="">Any subject</option>{subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}</select></label>
            <button className="button button-primary planner-button" type="button" onClick={onRequestPlan} disabled={planLoading || subjects.length === 0}>
              {planLoading ? <><span className="button-spinner" /> Thinking…</> : <><Icon name="sparkle" size={17} /> Find my next step</>}
            </button>
          </div>
          {plan && <div className={`recommendation ${plan.kind === 'empty' ? 'recommendation-empty' : ''}`} aria-live="polite">
            <div className="recommendation-title"><span className="recommendation-icon"><Icon name={plan.kind === 'empty' ? 'learn' : 'arrow'} size={18} /></span><div><strong>{plan.kind === 'recommendation' ? plan.task?.title : 'A fresh start'}</strong><span>{plan.kind === 'recommendation' ? `${plan.task?.subjectName} · about ${plan.suggestedMinutes} min` : plan.message}</span></div></div>
            {plan.kind === 'recommendation' && <>
              <ul className="reason-list">{plan.rationale.map((reason) => <li key={reason}>{reason}</li>)}</ul>
              {plan.task && <button className="text-action" type="button" onClick={() => onOpenLearn(plan.task!.subjectId)}>Open learning space <Icon name="arrow" size={15} /></button>}
            </>}
            <p className="ai-disclaimer">{plan.disclaimer} This rule-based helper uses your real tasks and study results.</p>
          </div>}
          {!plan && <div className="helper-prompt"><span className="helper-prompt-icon"><Icon name="clock" size={16} /></span><span>Your suggestion adapts to your schedule and study history.</span></div>}
        </section>

        <section className="panel subjects-panel">
          <div className="section-heading"><div><p className="panel-kicker">YOUR CLASSES</p><h2>Subjects</h2></div><span className="section-count">{subjects.length}</span></div>
          {subjects.length === 0 ? <EmptyState title="Start with a subject" copy="Add a subject to organize your work and notes." /> : <div className="subject-list">
            {subjects.slice(0, 4).map((subject) => {
              const open = tasks.filter((task) => task.subjectId === subject.id && task.status !== 'done').length;
              return <button className="subject-row" type="button" key={subject.id} onClick={() => onOpenLearn(subject.id)}>
                <span className="subject-color" style={{ backgroundColor: subject.color }} />
                <span className="subject-row-copy"><strong>{subject.name}</strong><small>{open ? `${open} open ${open === 1 ? 'task' : 'tasks'}` : 'Ready for a study note'}</small></span>
                <Icon name="arrow" size={17} />
              </button>;
            })}
          </div>}
        </section>
      </div>

      <section className="panel tasks-panel">
        <div className="section-heading"><div><p className="panel-kicker">A GOOD PLACE TO BEGIN</p><h2>Up next</h2></div><button type="button" className="text-action" onClick={onGoToWork}>View all work <Icon name="arrow" size={15} /></button></div>
        {nextTasks.length === 0 ? <EmptyState title="You’re all caught up" copy="Add a task when there is something you want to remember." /> : <div className="task-list">{nextTasks.map((task) => <TaskRow key={task.id} task={task} onToggle={() => onToggleTask(task)} compact />)}</div>}
      </section>
    </>
  );
}

function StatCard({ label, value, detail, icon, tone }: { label: string; value: string; detail: string; icon: 'check' | 'chart' | 'learn' | 'clock'; tone: string }) {
  return <article className="stat-card"><span className={`stat-icon ${tone}`}><Icon name={icon} size={19} /></span><div className="stat-copy"><span>{label}</span><strong>{value}</strong><small>{detail}</small></div></article>;
}

function SubjectsScreen({ subjects, tasks, onCreate, onUpdate, onOpenWork }: {
  subjects: Subject[]; tasks: Task[];
  onCreate: (input: { name: string; color: string; examDate?: string | null; weeklyGoalMinutes?: number }) => Promise<void>;
  onUpdate: (id: string, input: { name: string; color: string; examDate: string | null; weeklyGoalMinutes: number }) => Promise<void>;
  onOpenWork: (id: string) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [editingSubjectId, setEditingSubjectId] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');

  function readWeeklyGoal(data: FormData): number | null {
    const raw = String(data.get('weeklyGoalMinutes') || '').trim();
    if (!raw) return 0;
    const minutes = Number(raw);
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 2400) return null;
    return minutes;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const color = String(data.get('color') || '#6d63d9');
    if (!name) { setFormError('Add a subject name first.'); return; }
    const examDate = String(data.get('examDate') || '');
    const weeklyGoalMinutes = readWeeklyGoal(data);
    if (weeklyGoalMinutes === null) { setFormError('Weekly goal must be a whole number of minutes from 0 to 2400.'); return; }
    setSaving(true);
    setFormError('');
    try {
      await onCreate({
        name,
        color,
        ...(examDate ? { examDate } : {}),
        ...(weeklyGoalMinutes ? { weeklyGoalMinutes } : {}),
      });
      form.reset();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not add that subject.');
    } finally {
      setSaving(false);
    }
  }

  async function submitEdit(subject: Subject, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const color = String(data.get('color') || subject.color);
    if (!name) { setEditError('Add a subject name first.'); return; }
    const examDate = String(data.get('examDate') || '');
    const weeklyGoalMinutes = readWeeklyGoal(data);
    if (weeklyGoalMinutes === null) { setEditError('Weekly goal must be a whole number of minutes from 0 to 2400.'); return; }
    setEditSaving(true);
    setEditError('');
    try {
      await onUpdate(subject.id, { name, color, examDate: examDate || null, weeklyGoalMinutes });
      setEditingSubjectId('');
    } catch (error) {
      setEditError(error instanceof Error ? error.message : 'Could not update that subject.');
    } finally {
      setEditSaving(false);
    }
  }

  return (
    <>
      <section className="page-intro"><div><p className="eyebrow">BUILD YOUR STUDY SPACE</p><h2>One home for every class.</h2><p className="muted-copy">Add the subjects you’re studying. Your work and notes can connect back to them.</p></div><div className="intro-art"><Icon name="book" size={35} /></div></section>
      <section className="panel form-panel">
        <div className="section-heading"><div><p className="panel-kicker">QUICK SETUP</p><h2>Add a subject</h2></div></div>
        <form className="inline-form subject-form" onSubmit={(event) => void submit(event)}>
          <label className="field"><span>Subject name</span><input name="name" placeholder="e.g. Mathematics" maxLength={60} required /></label>
          <label className="field color-field"><span>Choose a color</span><input name="color" type="color" defaultValue="#6d63d9" aria-label="Subject color" /></label>
          <label className="field"><span>Exam date <em>(optional)</em></span><input name="examDate" type="date" /></label>
          <label className="field"><span>Weekly goal (minutes) <em>(optional)</em></span><input name="weeklyGoalMinutes" type="number" min={0} max={2400} placeholder="e.g. 180" /></label>
          <button className="button button-primary" type="submit" disabled={saving}><Icon name="plus" size={17} />{saving ? 'Adding…' : 'Add subject'}</button>
        </form>
        {formError && <p className="form-error" role="alert">{formError}</p>}
      </section>
      <section className="subject-grid" aria-label="Your subjects">
        {subjects.length === 0 ? <div className="panel empty-grid"><EmptyState title="Your subjects will live here" copy="Add your first subject above to start connecting your study work." /></div> : subjects.map((subject) => {
          const subjectTasks = tasks.filter((task) => task.subjectId === subject.id);
          const openCount = subjectTasks.filter((task) => task.status !== 'done').length;
          const doneCount = subjectTasks.length - openCount;
          return <article className="subject-card" key={subject.id} style={{ '--subject-color': subject.color } as CSSProperties}>
            <div className="subject-card-top"><span className="subject-card-symbol"><Icon name="book" size={21} /></span><span className="subject-card-dot" /></div>
            <h3>{subject.name}</h3>
            {editingSubjectId === subject.id ? (
              <form className="subject-edit-form" aria-label={`Edit ${subject.name}`} onSubmit={(event) => void submitEdit(subject, event)}>
                <label className="field"><span>Subject name</span><input name="name" defaultValue={subject.name} maxLength={60} required /></label>
                <label className="field color-field"><span>Choose a color</span><input name="color" type="color" defaultValue={subject.color} aria-label={`${subject.name} color`} /></label>
                <label className="field"><span>Exam date <em>(optional)</em></span><input name="examDate" type="date" defaultValue={subject.examDate ? subject.examDate.slice(0, 10) : ''} /></label>
                <label className="field"><span>Weekly goal (minutes) <em>(optional)</em></span><input name="weeklyGoalMinutes" type="number" min={0} max={2400} placeholder="e.g. 180" defaultValue={subject.weeklyGoalMinutes || ''} /></label>
                {editError && <p className="form-error" role="alert">{editError}</p>}
                <div className="subject-edit-actions">
                  <button className="button button-primary button-small" type="submit" disabled={editSaving}>{editSaving ? 'Saving…' : 'Save changes'}</button>
                  <button className="button button-quiet button-small" type="button" onClick={() => { setEditingSubjectId(''); setEditError(''); }}>Cancel</button>
                </div>
              </form>
            ) : <>
            {subject.examDate && <p className="subject-exam"><Icon name="calendar" size={15} /> Next exam {formatDate(subject.examDate, { month: 'short', day: 'numeric' })}</p>}
            <div className="subject-progress-label"><span>{doneCount} of {subjectTasks.length} work items done</span><strong>{subjectTasks.length ? Math.round((doneCount / subjectTasks.length) * 100) : 0}%</strong></div>
            <div className="progress-track"><span style={{ width: `${subjectTasks.length ? Math.round((doneCount / subjectTasks.length) * 100) : 0}%` }} /></div>
            <div className="subject-card-bottom"><span>{openCount} open {openCount === 1 ? 'task' : 'tasks'}</span><span className="subject-card-actions"><button type="button" onClick={() => { setEditingSubjectId(subject.id); setEditError(''); }} aria-label={`Edit ${subject.name}`}><Icon name="pencil" size={14} /></button><button type="button" onClick={() => onOpenWork(subject.id)} aria-label={`View ${subject.name} tasks`}><Icon name="arrow" size={18} /></button></span></div>
            </>}
          </article>;
        })}
      </section>
    </>
  );
}

function WorkScreen({ subjects, tasks, coachingSessions, filterSubject, onFilterSubject, onCreate, onCreateCoaching, onDeleteCoaching, onDelete, onToggle }: {
  subjects: Subject[]; tasks: Task[]; coachingSessions: CoachingSession[]; filterSubject: string; onFilterSubject: (value: string) => void;
  onCreate: (input: { subjectId: string; title: string; type: TaskType; dueAt?: string | null; plannedDate?: string | null; plannedStartTime?: string | null; priority: TaskPriority; estimatedMinutes: number }) => Promise<void>;
  onCreateCoaching: (input: Omit<CoachingSession, 'id' | 'subjectName'>) => Promise<void>;
  onDeleteCoaching: (session: CoachingSession) => Promise<void>;
  onDelete: (task: Task) => Promise<void>;
  onToggle: (task: Task) => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [coachingSaving, setCoachingSaving] = useState(false);
  const [deletingCoachingId, setDeletingCoachingId] = useState('');
  const [deletingTaskId, setDeletingTaskId] = useState('');
  const [formError, setFormError] = useState('');
  const [coachingFormError, setCoachingFormError] = useState('');
  const visibleTasks = tasks.filter((task) => filterSubject === 'all' || task.subjectId === filterSubject);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const title = String(data.get('title') || '').trim();
    const subjectId = String(data.get('subjectId') || '');
    if (!title) { setFormError('Give your task a short title.'); return; }
    if (!subjectId) { setFormError('Add a subject before creating a task.'); return; }
    const dueDate = String(data.get('dueAt') || '');
    const plannedDate = String(data.get('plannedDate') || '');
    const plannedStartTime = String(data.get('plannedStartTime') || '');
    if (Boolean(plannedDate) !== Boolean(plannedStartTime)) {
      setFormError('Choose both a study date and start time to check for coaching conflicts.');
      return;
    }
    const type = String(data.get('type') || 'homework') as TaskType;
    const priority = String(data.get('priority') || 'medium') as TaskPriority;
    const estimatedMinutes = Number(data.get('estimatedMinutes') || 20);
    setSaving(true);
    setFormError('');
    try {
      await onCreate({ subjectId, title, type, dueAt: dueDate || null, plannedDate: plannedDate || null, plannedStartTime: plannedStartTime || null, priority, estimatedMinutes });
      form.reset();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not add that task.');
    } finally {
      setSaving(false);
    }
  }

  async function submitCoaching(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const title = String(data.get('coachingTitle') || '').trim();
    const dayOfWeek = String(data.get('dayOfWeek') || '');
    const subjectId = String(data.get('coachingSubjectId') || '');
    const startTime = String(data.get('startTime') || '');
    const endTime = String(data.get('endTime') || '');
    setCoachingSaving(true);
    setCoachingFormError('');
    try {
      await onCreateCoaching({ title, subjectId: subjectId || null, dayOfWeek: Number(dayOfWeek), startTime, endTime });
      form.reset();
    } catch (error) {
      setCoachingFormError(error instanceof Error ? error.message : 'Could not add that coaching time.');
    } finally {
      setCoachingSaving(false);
    }
  }

  async function removeCoaching(session: CoachingSession) {
    setDeletingCoachingId(session.id);
    try {
      await onDeleteCoaching(session);
    } catch {
      // The shared app alert already explains why the request failed.
    } finally {
      setDeletingCoachingId('');
    }
  }

  async function removeTask(task: Task) {
    setDeletingTaskId(task.id);
    try {
      await onDelete(task);
    } catch {
      // The shared app alert already explains why the request failed.
    } finally {
      setDeletingTaskId('');
    }
  }

  return (
    <>
      <section className="page-intro work-intro"><div><p className="eyebrow">TASKS, TESTS & DEADLINES</p><h2>Turn a long list into one next step.</h2><p className="muted-copy">Add the work you want to remember. Sort it by due date, then make progress at your pace.</p></div><div className="intro-art intro-art-peach"><Icon name="check" size={35} /></div></section>
      <section className="panel form-panel">
        <div className="section-heading"><div><p className="panel-kicker">QUICK CAPTURE</p><h2>Add a task</h2></div></div>
        <form className="task-form" onSubmit={(event) => void submit(event)}>
          <label className="field task-title-field"><span>What do you need to do?</span><input name="title" placeholder="e.g. Review chapter 3 questions" maxLength={100} required /></label>
          <div className="task-form-grid">
            <label className="field"><span>Subject</span><select name="subjectId" defaultValue={subjects[0]?.id || ''} required disabled={!subjects.length}><option value="" disabled>Select a subject</option>{subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}</select></label>
            <label className="field"><span>Work type</span><select name="type" defaultValue="homework"><option value="homework">Homework</option><option value="revision">Revision</option><option value="test">Test or exam</option><option value="project">Project</option><option value="other">Other</option></select></label>
            <label className="field"><span>Due date</span><input name="dueAt" type="date" /></label>
            <label className="field"><span>Priority</span><select name="priority" defaultValue="medium"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
            <label className="field"><span>Estimated time</span><select name="estimatedMinutes" defaultValue="20"><option value="15">15 minutes</option><option value="20">20 minutes</option><option value="30">30 minutes</option><option value="45">45 minutes</option><option value="60">1 hour</option></select></label>
            <label className="field"><span>Study date <em>(optional)</em></span><input name="plannedDate" type="date" aria-describedby="planned-slot-help" /></label>
            <label className="field"><span>Start time <em>(optional)</em></span><input name="plannedStartTime" type="time" aria-describedby="planned-slot-help" /></label>
            <button className="button button-primary add-task-button" type="submit" disabled={saving || !subjects.length}><Icon name="plus" size={17} />{saving ? 'Adding…' : 'Add to my work'}</button>
          </div>
          <p className="form-hint" id="planned-slot-help">Add weekly sessions in Coaching times below. Set both a study date and start time to check for overlaps; overlapping plans are still saved.</p>
        </form>
        {formError && <p className="form-error" role="alert">{formError}</p>}
      </section>
      <section className="panel coaching-panel">
        <div className="section-heading"><div><p className="panel-kicker">WEEKLY SCHEDULE</p><h2>Coaching times</h2></div><span className="section-count">{coachingSessions.length}</span></div>
        <p className="coaching-description">Add recurring weekly lessons or coaching. Study plans that overlap these times will be flagged, not blocked.</p>
        <form className="coaching-form" onSubmit={(event) => void submitCoaching(event)}>
          <div className="coaching-form-grid">
            <label className="field"><span>Session name</span><input name="coachingTitle" placeholder="e.g. Math coaching" maxLength={80} required /></label>
            <label className="field"><span>Subject <em>(optional)</em></span><select name="coachingSubjectId" defaultValue=""><option value="">No subject</option>{subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}</select></label>
            <label className="field"><span>Day</span><select name="dayOfWeek" defaultValue="" required><option value="" disabled>Choose a day</option>{['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((day, index) => <option value={index} key={day}>{day}</option>)}</select></label>
            <label className="field"><span>Starts</span><input name="startTime" type="time" required /></label>
            <label className="field"><span>Ends</span><input name="endTime" type="time" required /></label>
            <button className="button button-primary" type="submit" disabled={coachingSaving}><Icon name="plus" size={17} />{coachingSaving ? 'Adding…' : 'Add time'}</button>
          </div>
        </form>
        {coachingFormError && <p className="form-error" role="alert">{coachingFormError}</p>}
        <div className="coaching-list">
          {coachingSessions.length === 0 ? <p className="coaching-empty">No coaching times saved yet. Add the weekly times you want your study plans checked against.</p> : coachingSessions.map((session) => (
            <div className="coaching-row" key={session.id}>
              <span className="coaching-row-icon"><Icon name="calendar" size={17} /></span>
              <div className="coaching-row-copy"><strong>{session.title}</strong><span>{weekdayLabel(session.dayOfWeek)} · {formatTime(session.startTime)}–{formatTime(session.endTime)}{session.subjectName ? ` · ${session.subjectName}` : ''}</span></div>
              <button className="button button-quiet button-small" type="button" onClick={() => void removeCoaching(session)} disabled={deletingCoachingId === session.id} aria-label={`Remove ${session.title} on ${weekdayLabel(session.dayOfWeek)}`}>
                {deletingCoachingId === session.id ? 'Removing…' : 'Remove'}
              </button>
            </div>
          ))}
        </div>
      </section>
      <section className="panel tasks-panel work-list-panel">
        <div className="section-heading work-list-heading"><div><p className="panel-kicker">YOUR WORK</p><h2>{filterSubject === 'all' ? 'All tasks' : subjects.find((subject) => subject.id === filterSubject)?.name || 'Subject tasks'}</h2></div>
          <label className="field filter-field"><span className="sr-only">Filter by subject</span><select aria-label="Filter tasks by subject" value={filterSubject} onChange={(event) => onFilterSubject(event.target.value)}><option value="all">All subjects</option>{subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}</select></label>
        </div>
        {visibleTasks.length === 0 ? <EmptyState title="Nothing on this list yet" copy="Add a task above when you want to make space for it." /> : <div className="task-list">{visibleTasks.map((task) => <TaskRow key={task.id} task={task} onToggle={() => onToggle(task)} onDelete={() => void removeTask(task)} deleting={deletingTaskId === task.id} />)}</div>}
      </section>
    </>
  );
}

function FocusScreen({ subjects, tasks, sessions, activeFocus, elapsedSeconds, onStart, onFinish, onDiscard }: {
  subjects: Subject[]; tasks: Task[]; sessions: FocusSession[]; activeFocus: ActiveFocusTimer | null; elapsedSeconds: number;
  onStart: (input: { subjectId: string | null; taskId: string | null; goalMinutes: number }) => void;
  onFinish: () => void; onDiscard: () => void;
}) {
  const [subjectId, setSubjectId] = useState('');
  const [taskId, setTaskId] = useState('');
  const [goalMinutes, setGoalMinutes] = useState(25);
  const availableTasks = tasks.filter((task) => task.status !== 'done' && (!subjectId || task.subjectId === subjectId));
  const activeTask = activeFocus?.taskId ? tasks.find((task) => task.id === activeFocus.taskId) : undefined;
  const activeSubject = activeFocus?.subjectId ? subjects.find((subject) => subject.id === activeFocus.subjectId) : undefined;

  useEffect(() => {
    if (subjectId && !subjects.some((subject) => subject.id === subjectId)) setSubjectId('');
    if (taskId && !tasks.some((task) => task.id === taskId && task.status !== 'done')) setTaskId('');
  }, [subjects, tasks, subjectId, taskId]);

  function start() {
    const chosenTask = tasks.find((task) => task.id === taskId);
    onStart({
      subjectId: chosenTask?.subjectId ?? (subjectId || null),
      taskId: taskId || null,
      goalMinutes,
    });
  }

  return (
    <>
      <section className="page-intro focus-intro"><div><p className="eyebrow">FOCUS ON ONE THING</p><h2>Make a little room to concentrate.</h2><p className="muted-copy">Start the timer when you begin. Your actual elapsed study time is saved to Progress when you finish.</p></div><div className="intro-art intro-art-mint"><Icon name="clock" size={35} /></div></section>
      <div className="focus-layout">
        <section className="panel focus-panel">
          <div className="panel-heading"><div className="assistant-mark"><Icon name="clock" size={21} /></div><div><p className="panel-kicker">FOCUS MODE</p><h2>{activeFocus ? 'You’re in a session' : 'Ready when you are'}</h2></div></div>
          {activeFocus ? <div className="focus-active">
            <div className="focus-clock" role="timer" aria-label={`${Math.floor(elapsedSeconds / 60)} minutes and ${elapsedSeconds % 60} seconds elapsed`}>{formatTimer(elapsedSeconds)}</div>
            <p className="focus-clock-caption">elapsed · {activeFocus.goalMinutes}-minute goal</p>
            <progress className="focus-progress" max={activeFocus.goalMinutes * 60} value={Math.min(elapsedSeconds, activeFocus.goalMinutes * 60)} aria-label="Progress toward focus goal" />
            <p className="focus-current-task">Working on <strong>{activeTask?.title || activeSubject?.name || 'independent study'}</strong></p>
            {elapsedSeconds >= activeFocus.goalMinutes * 60 && <p className="focus-goal-reached" role="status">Goal reached. Save your session when you’re ready.</p>}
            {elapsedSeconds < 60 && <p className="form-hint">Study for at least one full minute before saving a session.</p>}
            {elapsedSeconds > 600 * 60 && <p className="form-error" role="alert">This demo records sessions up to ten hours. Discard this timer and start a new one.</p>}
            <div className="focus-actions"><button className="button button-primary" type="button" onClick={onFinish} disabled={elapsedSeconds < 60 || elapsedSeconds > 600 * 60}>Finish & save</button><button className="button button-quiet" type="button" onClick={onDiscard}>Discard session</button></div>
            <p className="focus-started-at">Started {formatDate(activeFocus.startedAt, { weekday: 'short', month: 'short', day: 'numeric' })} at {formatTimestampTime(activeFocus.startedAt)}. Saved minutes are rounded down.</p>
          </div> : <div className="focus-setup">
            <div className="focus-setup-grid">
              <label className="field"><span>Subject <em>(optional)</em></span><select value={subjectId} onChange={(event) => { setSubjectId(event.target.value); setTaskId(''); }}><option value="">General study</option>{subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}</select></label>
              <label className="field"><span>Task <em>(optional)</em></span><select value={taskId} onChange={(event) => { const nextTaskId = event.target.value; setTaskId(nextTaskId); const nextTask = tasks.find((task) => task.id === nextTaskId); if (nextTask) setSubjectId(nextTask.subjectId); }}><option value="">No specific task</option>{availableTasks.map((task) => <option value={task.id} key={task.id}>{task.title}</option>)}</select></label>
              <label className="field"><span>Focus goal</span><select value={goalMinutes} onChange={(event) => setGoalMinutes(Number(event.target.value))}><option value={15}>15 minutes</option><option value={25}>25 minutes</option><option value={45}>45 minutes</option></select></label>
            </div>
            <button className="button button-primary full-button" type="button" onClick={start}><Icon name="clock" size={17} />Start focus timer</button>
            <p className="focus-help">The timer keeps running as you move around the app. Your time is only recorded if you finish and save it.</p>
          </div>}
        </section>
        <section className="panel focus-history-panel"><div className="section-heading"><div><p className="panel-kicker">RECENT SESSIONS</p><h2>Time you’ve logged</h2></div><span className="section-count">{sessions.length}</span></div>
          {sessions.length === 0 ? <EmptyState title="No focus time yet" copy="Start a session and save it to build your seven-day study chart." /> : <div className="focus-history-list">{sessions.slice(0, 5).map((session) => <article className="focus-history-row" key={session.id}><span className="focus-history-icon"><Icon name="clock" size={16} /></span><div><strong>{session.taskTitle || session.subjectName || 'Independent study'}</strong><span>{formatDate(session.startedAt, { weekday: 'short', month: 'short', day: 'numeric' })} · {formatTimestampTime(session.startedAt)}</span></div><b>{formatDuration(session.minutesStudied)}</b></article>)}</div>}
        </section>
      </div>
    </>
  );
}

function TaskRow({ task, onToggle, compact = false, onDelete, deleting = false }: { task: Task; onToggle: () => void; compact?: boolean; onDelete?: () => void; deleting?: boolean }) {
  const completed = task.status === 'done';
  return (
    <article className={`task-row ${completed ? 'task-completed' : ''} ${compact ? 'task-row-compact' : ''}`}>
      <button className={`task-check ${completed ? 'checked' : ''}`} type="button" onClick={onToggle} aria-label={completed ? `Reopen ${task.title}` : `Mark ${task.title} complete`}>
        {completed && <Icon name="checkmark" size={14} />}
      </button>
      <div className="task-main">
        <div className="task-title-line"><strong>{task.title}</strong><span className={`priority priority-${task.priority}`}>{task.priority}</span></div>
        <div className="task-meta"><span className="subject-dot" style={{ backgroundColor: task.subjectColor }} />{task.subjectName}<span className="meta-divider">·</span><span><Icon name="clock" size={13} />{task.estimatedMinutes} min</span>{task.plannedDate && task.plannedStartTime && <span className="task-meta-planned"><Icon name="calendar" size={13} />Planned {formatPlannedDate(task.plannedDate)} · {formatTime(task.plannedStartTime)}</span>}</div>
        {task.coachingConflicts.length > 0 && <p className="coaching-warning" role="note"><Icon name="calendar" size={14} /><span>Overlaps {task.coachingConflicts.map((session) => `${session.title} (${weekdayLabel(session.dayOfWeek)}, ${formatTime(session.startTime)}–${formatTime(session.endTime)})`).join('; ')}. This plan is saved; consider another time.</span></p>}
      </div>
      <div className={`task-due ${dueLabel(task.dueAt) === 'Overdue' ? 'due-overdue' : ''}`}><span>{dueLabel(task.dueAt)}</span>{task.dueAt && <small>{formatDate(task.dueAt, { weekday: 'short', month: 'short', day: 'numeric' })}</small>}</div>
      {onDelete && <button className="task-delete" type="button" onClick={onDelete} disabled={deleting} aria-label={`Delete ${task.title}`}><Icon name="trash" size={15} /></button>}
    </article>
  );
}

interface QuizQuestion { topic: string; prompt: string; options: string[]; answer: string; explanation: string }

const reviewedQuizzes: Record<string, QuizQuestion[]> = {
  Mathematics: [
    { topic: 'Two-step equations', prompt: 'Solve: 2x + 4 = 12', options: ['x = 2', 'x = 4', 'x = 8'], answer: 'x = 4', explanation: 'Subtract 4 from both sides to get 2x = 8, then divide by 2.' },
    { topic: 'Fractions', prompt: 'Which fraction is equal to one half?', options: ['2/4', '2/3', '1/3'], answer: '2/4', explanation: 'Two fourths simplifies to one half when the numerator and denominator are divided by 2.' },
  ],
  Science: [
    { topic: 'Cell parts', prompt: 'Which cell part controls what enters and leaves the cell?', options: ['Cell membrane', 'Cell wall', 'Chloroplast'], answer: 'Cell membrane', explanation: 'The cell membrane regulates what moves into and out of the cell.' },
    { topic: 'Photosynthesis', prompt: 'Which plant-cell structures capture light for photosynthesis?', options: ['Chloroplasts', 'Ribosomes', 'Vacuoles'], answer: 'Chloroplasts', explanation: 'Chloroplasts contain chlorophyll, which absorbs light energy for photosynthesis.' },
  ],
};

const hardReviewedQuizzes: Record<string, QuizQuestion[]> = {
  Mathematics: [
    { topic: 'Two-step equations', prompt: 'Solve: 3(2x − 1) = 21', options: ['x = 3', 'x = 4', 'x = 12'], answer: 'x = 4', explanation: 'Expand to 6x − 3 = 21, add 3 to get 6x = 24, then divide by 6.' },
    { topic: 'Fractions', prompt: 'Calculate 3/4 + 5/6.', options: ['19/12', '8/10', '11/12'], answer: '19/12', explanation: 'Use denominator 12: 3/4 = 9/12 and 5/6 = 10/12, so the sum is 19/12 (1 7/12).' },
  ],
  Science: [
    { topic: 'Cell parts', prompt: 'A cell is making many proteins. Which structure assembles amino acids into proteins?', options: ['Ribosome', 'Nucleus', 'Cell membrane'], answer: 'Ribosome', explanation: 'Ribosomes join amino acids to build proteins.' },
    { topic: 'Photosynthesis', prompt: 'A plant has enough light and water but little CO₂. Which input most likely limits glucose production?', options: ['Carbon dioxide', 'Oxygen', 'Chlorophyll'], answer: 'Carbon dioxide', explanation: 'Carbon dioxide is a reactant in photosynthesis, so a shortage can limit glucose production.' },
  ],
};

function matchReviewedQuestions(questions: QuizQuestion[], focusTopic: string | null) {
  if (!focusTopic?.trim()) return questions;
  const terms = (value: string) => value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').split(/\s+/).filter((word) => word.length > 1);
  const singular = (word: string) => word.length > 3 && word.endsWith('s') ? word.slice(0, -1) : word;
  const query = focusTopic.trim().toLocaleLowerCase();
  const queryTerms = terms(query).map(singular);
  return questions.filter((question) => {
    const topic = question.topic.toLocaleLowerCase();
    const prompt = question.prompt.toLocaleLowerCase();
    const questionTerms = terms(`${topic} ${prompt}`).map(singular);
    return topic.includes(query) || query.includes(topic) || prompt.includes(query) || queryTerms.some((term) => questionTerms.includes(term));
  });
}

function LearnScreen({ subjects, notes, attempts, selectedSubject, onSelectedSubject, onCreateNote, onUpdateNote, onDeleteNote, onSaveAttempt, onRequestPractice }: {
  subjects: Subject[]; notes: Note[]; attempts: QuizAttempt[]; selectedSubject: string; onSelectedSubject: (id: string) => void;
  onCreateNote: (input: { subjectId: string; title: string; body: string; tags?: string }) => Promise<void>;
  onUpdateNote: (id: string, input: { title?: string; body?: string; tags?: string; favorite?: boolean }) => Promise<void>;
  onDeleteNote: (note: Note) => Promise<void>;
  onSaveAttempt: (input: { subjectId: string; topic: string; score: number; totalQuestions: number; missedTopics: string }) => Promise<void>;
  onRequestPractice: (input: { subjectId: string; topic?: string }) => Promise<PracticeFocus>;
}) {
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [quizResult, setQuizResult] = useState<{ score: number; total: number; timedOut: boolean } | null>(null);
  const [quizError, setQuizError] = useState('');
  const [quizSaving, setQuizSaving] = useState(false);
  const [practiceLoading, setPracticeLoading] = useState(false);
  const [practiceTopic, setPracticeTopic] = useState('');
  const [practiceFocus, setPracticeFocus] = useState<PracticeFocus | null>(null);
  const [lockedQuestions, setLockedQuestions] = useState<QuizQuestion[] | null>(null);
  const [hardMode, setHardMode] = useState(false);
  const [hardStarted, setHardStarted] = useState(false);
  const [hardDeadline, setHardDeadline] = useState<number | null>(null);
  const [timeExpired, setTimeExpired] = useState(false);
  const [quizClockNow, setQuizClockNow] = useState(Date.now());
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteError, setNoteError] = useState('');
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState('');
  const [noteEditSaving, setNoteEditSaving] = useState(false);
  const [noteEditError, setNoteEditError] = useState('');
  const [deletingNoteId, setDeletingNoteId] = useState('');
  const selected = subjects.find((subject) => subject.id === selectedSubject);
  const currentNotes = notes.filter((note) => note.subjectId === selectedSubject);
  const questionBank = selected ? (hardMode ? hardReviewedQuizzes : reviewedQuizzes)[selected.name] || [] : [];
  const questions = lockedQuestions ?? [];
  const recentAttempts = attempts.filter((attempt) => attempt.subjectId === selectedSubject).slice(0, 3);
  const hardSecondsLeft = hardDeadline === null ? 60 : Math.max(0, Math.ceil((hardDeadline - quizClockNow) / 1000));
  const hardControlsLocked = hardMode && (hardStarted || timeExpired);

  useEffect(() => {
    if (!hardMode || !hardStarted || !hardDeadline || quizResult) return undefined;
    const timer = window.setInterval(() => setQuizClockNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [hardMode, hardStarted, hardDeadline, quizResult]);

  useEffect(() => {
    if (hardMode && hardStarted && hardDeadline !== null && quizClockNow >= hardDeadline && !quizResult) {
      setHardStarted(false);
      setTimeExpired(true);
    }
  }, [hardMode, hardStarted, hardDeadline, quizClockNow, quizResult]);

  function resetPractice() {
    setPracticeFocus(null);
    setLockedQuestions(null);
    setAnswers({});
    setQuizResult(null);
    setQuizError('');
    setHardStarted(false);
    setHardDeadline(null);
    setTimeExpired(false);
  }

  async function submitNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const title = String(data.get('title') || '').trim();
    const body = String(data.get('body') || '').trim();
    if (!selectedSubject || !title || !body) { setNoteError('Choose a subject and add both a title and note text.'); return; }
    setNoteSaving(true);
    setNoteError('');
    try {
      await onCreateNote({ subjectId: selectedSubject, title, body });
      form.reset();
      setShowNoteForm(false);
    } catch (error) {
      setNoteError(error instanceof Error ? error.message : 'Could not save this note.');
    } finally {
      setNoteSaving(false);
    }
  }

  async function toggleFavorite(note: Note) {
    try {
      await onUpdateNote(note.id, { favorite: !Boolean(note.favorite) });
    } catch {
      // The shared app alert already explains why the request failed.
    }
  }

  async function submitNoteEdit(note: Note, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const title = String(data.get('title') || '').trim();
    const body = String(data.get('body') || '').trim();
    const tags = String(data.get('tags') || '').trim();
    if (!title || !body) { setNoteEditError('Keep both a title and note text.'); return; }
    setNoteEditSaving(true);
    setNoteEditError('');
    try {
      await onUpdateNote(note.id, { title, body, tags });
      setEditingNoteId('');
    } catch (error) {
      setNoteEditError(error instanceof Error ? error.message : 'Could not update this note.');
    } finally {
      setNoteEditSaving(false);
    }
  }

  async function removeNote(note: Note) {
    setDeletingNoteId(note.id);
    try {
      await onDeleteNote(note);
      setEditingNoteId('');
    } catch {
      // The shared app alert already explains why the request failed.
    } finally {
      setDeletingNoteId('');
    }
  }

  async function buildPracticeSet() {
    if (!selected) return;
    setPracticeLoading(true);
    setQuizError('');
    try {
      const selection = await onRequestPractice({
        subjectId: selected.id,
        ...(practiceTopic.trim() ? { topic: practiceTopic.trim() } : {}),
      });
      const selectedQuestions = matchReviewedQuestions(questionBank, selection.focusTopic);
      setPracticeFocus(selection);
      setLockedQuestions(selectedQuestions);
      setAnswers({});
      setQuizResult(null);
      setHardStarted(false);
      setHardDeadline(null);
      setTimeExpired(false);
      if (selectedQuestions.length === 0) {
        const topics = [...new Set(questionBank.map((question) => question.topic))].join(', ');
        setQuizError(`No team-checked ${hardMode ? 'hard-mode ' : ''}questions match “${selection.focusTopic}”. Try one of these topics: ${topics || 'Math or Science'}.`);
      }
    } catch (error) {
      setQuizError(error instanceof Error ? error.message : 'Could not choose a practice focus.');
    } finally {
      setPracticeLoading(false);
    }
  }

  function startHardQuiz() {
    setAnswers({});
    setQuizResult(null);
    setTimeExpired(false);
    setQuizClockNow(Date.now());
    setHardDeadline(Date.now() + 60_000);
    setHardStarted(true);
    setQuizError('');
  }

  async function submitQuiz() {
    if (!selected || questions.length === 0) return;
    if (Object.keys(answers).length !== questions.length && !timeExpired) { setQuizError('Choose an answer for each question first.'); return; }
    const score = questions.filter((question, index) => answers[index] === question.answer).length;
    const missedTopics = questions.filter((question, index) => answers[index] !== question.answer).map((question) => question.topic).join(', ');
    const topic = [...new Set(questions.map((question) => question.topic))].join(', ');
    setQuizSaving(true);
    setQuizError('');
    try {
      await onSaveAttempt({ subjectId: selected.id, topic, score, totalQuestions: questions.length, missedTopics });
      setQuizResult({ score, total: questions.length, timedOut: timeExpired });
      setHardStarted(false);
      setHardDeadline(null);
    } catch (error) {
      setQuizError(error instanceof Error ? error.message : 'Could not save this result.');
    } finally {
      setQuizSaving(false);
    }
  }

  return (
    <>
      <section className="page-intro learn-intro"><div><p className="eyebrow">LEARN A LITTLE, REMEMBER A LOT</p><h2>Study from your own space.</h2><p className="muted-copy">Choose a subject to review a note and try a short, team-checked quiz.</p></div><div className="intro-art intro-art-mint"><Icon name="learn" size={35} /></div></section>
      <div className="learn-toolbar"><label className="field learn-subject-select"><span>Choose a subject</span><select value={selectedSubject} onChange={(event) => { onSelectedSubject(event.target.value); setPracticeTopic(''); resetPractice(); }} disabled={!subjects.length || practiceLoading || hardControlsLocked}><option value="" disabled>Select a subject</option>{subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}</select></label>
        {selected && <span className="subject-chip"><span className="subject-color" style={{ backgroundColor: selected.color }} />{selected.name}</span>}
      </div>
      {!selected ? <div className="panel empty-grid"><EmptyState title="Add a subject to begin" copy="Once you have a subject, you can keep notes and learning activities together." /></div> : (
        <div className="learning-grid">
          <section className="panel notes-panel">
            <div className="section-heading"><div><p className="panel-kicker">REVIEW MATERIAL</p><h2>Notes for {selected.name}</h2></div><button className="button button-soft button-small" type="button" onClick={() => setShowNoteForm((value) => !value)}><Icon name="plus" size={15} /> Add note</button></div>
            {showNoteForm && <form className="note-form" onSubmit={(event) => void submitNote(event)}>
              <label className="field"><span>Note title</span><input name="title" maxLength={100} placeholder="e.g. Key ideas from chapter 2" required /></label>
              <label className="field"><span>Study note</span><textarea name="body" rows={5} maxLength={12000} placeholder="Write or paste a short note to review…" required /></label>
              {noteError && <p className="form-error" role="alert">{noteError}</p>}
              <div className="note-form-actions"><button className="button button-primary button-small" type="submit" disabled={noteSaving}>{noteSaving ? 'Saving…' : 'Save note'}</button><button className="button button-quiet button-small" type="button" onClick={() => { setShowNoteForm(false); setNoteError(''); }}>Cancel</button></div>
            </form>}
            {currentNotes.length === 0 && !showNoteForm ? <EmptyState title="No notes for this subject yet" copy="Add a short study note to make this space yours." /> : <div className="notes-list">{currentNotes.map((note) => (
              <article className="note-card" key={note.id}>
                <div className="note-card-heading">
                  <span className="note-icon"><Icon name="book" size={17} /></span>
                  <div className="note-card-heading-copy"><h3>{note.title}</h3><small>{note.tags || selected.name}</small></div>
                  <span className="note-card-actions">
                    <button className={`note-action ${note.favorite ? 'active' : ''}`} type="button" onClick={() => void toggleFavorite(note)} aria-pressed={Boolean(note.favorite)} aria-label={note.favorite ? `Remove ${note.title} from favorites` : `Add ${note.title} to favorites`}><Icon name="star" size={15} /></button>
                    <button className="note-action" type="button" onClick={() => { setEditingNoteId(editingNoteId === note.id ? '' : note.id); setNoteEditError(''); }} aria-label={editingNoteId === note.id ? `Stop editing ${note.title}` : `Edit ${note.title}`}><Icon name="pencil" size={15} /></button>
                    <button className="note-action" type="button" onClick={() => void removeNote(note)} disabled={deletingNoteId === note.id} aria-label={`Delete ${note.title}`}><Icon name="trash" size={15} /></button>
                  </span>
                </div>
                {editingNoteId === note.id ? (
                  <form className="note-edit-form" aria-label={`Edit note ${note.title}`} onSubmit={(event) => void submitNoteEdit(note, event)}>
                    <label className="field"><span>Note title</span><input name="title" defaultValue={note.title} maxLength={100} required /></label>
                    <label className="field"><span>Study note</span><textarea name="body" rows={4} defaultValue={note.body} maxLength={12000} required /></label>
                    <label className="field"><span>Tags <em>(optional)</em></span><input name="tags" defaultValue={note.tags} maxLength={250} placeholder="e.g. algebra" /></label>
                    {noteEditError && <p className="form-error" role="alert">{noteEditError}</p>}
                    <div className="note-form-actions">
                      <button className="button button-primary button-small" type="submit" disabled={noteEditSaving}>{noteEditSaving ? 'Saving…' : 'Save changes'}</button>
                      <button className="button button-quiet button-small" type="button" onClick={() => { setEditingNoteId(''); setNoteEditError(''); }}>Cancel</button>
                    </div>
                  </form>
                ) : <p>{note.body}</p>}
              </article>
            ))}</div>}
          </section>
          <section className="panel quiz-panel">
            <div className="panel-heading"><div className="quiz-mark"><Icon name="sparkle" size={20} /></div><div><p className="panel-kicker">ADAPTIVE PRACTICE <span className="beta-tag">RULE-BASED</span></p><h2>Build a smart quiz</h2></div></div>
            <p className="panel-description">Enter a topic, or let the practice helper use your latest missed topic to pick from the team-checked question bank.</p>
            <div className="practice-controls">
              <label className="field"><span>Topic to practise <em>(optional)</em></span><input value={practiceTopic} maxLength={120} placeholder="e.g. fractions or cell parts" disabled={practiceLoading || hardControlsLocked} onChange={(event) => { setPracticeTopic(event.target.value); resetPractice(); }} /></label>
              <label className="hard-mode-toggle"><input type="checkbox" checked={hardMode} disabled={practiceLoading || hardControlsLocked} onChange={(event) => { setHardMode(event.target.checked); resetPractice(); }} /><span><strong>Hard mode</strong><small>Harder checked questions · 60 seconds</small></span></label>
            </div>
            <button className="button button-soft full-button" type="button" onClick={() => void buildPracticeSet()} disabled={practiceLoading || !selected || hardControlsLocked}>{practiceLoading ? 'Choosing questions…' : <><Icon name="sparkle" size={16} />Choose my questions</>}</button>
            {practiceFocus && <div className="practice-rationale"><strong>{practiceFocus.rationale}</strong><p>Saving this result feeds your Study Helper, so future task suggestions can respond to your practice.</p><small>{practiceFocus.disclaimer}</small></div>}
            {quizError && <p className="form-error" role="alert">{quizError}</p>}
            {questions.length === 0 ? <div className="quiz-empty"><span className="quiz-empty-icon"><Icon name="learn" size={20} /></span><strong>{practiceFocus ? 'No matching reviewed questions' : 'Choose a practice focus'}</strong><p>{practiceFocus ? 'Try one of the listed topics, or turn off Hard mode to see the regular reviewed set.' : 'The helper uses your entered topic or latest quiz result to pick a checked set.'}</p></div> : <>
              {hardMode && <div className={`hard-timer-band ${timeExpired ? 'timer-expired' : ''}`}>
                <Icon name="clock" size={17} />
                <span>{hardStarted ? 'Time remaining' : timeExpired ? 'Time is up' : '60-second challenge'}</span>
                {(hardStarted || timeExpired) && <strong role="timer" aria-label={`${hardSecondsLeft} seconds remaining`}>{formatTimer(hardSecondsLeft)}</strong>}
                {!hardStarted && !timeExpired && <small>Start when you’re ready.</small>}
                {timeExpired && <small role="status">Save the answers you completed.</small>}
              </div>}
              <div className="questions-list">{questions.map((question, index) => <fieldset className="question-card" key={`${question.topic}-${index}`}><legend><span>QUESTION {index + 1} · {question.topic}</span><strong>{question.prompt}</strong></legend><div className="answer-list">{question.options.map((option) => <label className={`answer-option ${answers[index] === option ? 'selected' : ''} ${quizResult && option === question.answer ? 'answer-correct' : ''} ${quizResult && answers[index] === option && option !== question.answer ? 'answer-wrong' : ''}`} key={option}><input type="radio" name={`question-${index}`} value={option} checked={answers[index] === option} disabled={Boolean(quizResult) || (hardMode && (!hardStarted || timeExpired))} onChange={() => setAnswers((current) => ({ ...current, [index]: option }))} /><span>{option}</span>{quizResult && option === question.answer && <Icon name="checkmark" size={17} />}</label>)}</div>{quizResult && <p className="answer-explanation">{question.explanation}</p>}</fieldset>)}</div>
              {quizResult ? <div className="quiz-score" role="status"><span className="score-circle">{quizResult.score}/{quizResult.total}</span><div><strong>{quizResult.timedOut ? 'Timed practice saved.' : quizResult.score === quizResult.total ? 'Great recall!' : 'Good practice.'}</strong><p>Your result is in Progress and can shape the next Study Helper suggestion. Revisit any missed topic when you’re ready.</p><button className="text-action" type="button" onClick={() => { setAnswers({}); setQuizResult(null); setQuizError(''); setHardStarted(false); setHardDeadline(null); setTimeExpired(false); }}>{hardMode ? 'Try the timed set again' : 'Try the set again'}</button></div></div> : hardMode && !hardStarted && !timeExpired ? <button className="button button-primary full-button" type="button" onClick={startHardQuiz}>Start 60-second hard quiz</button> : <button className="button button-primary full-button" type="button" onClick={() => void submitQuiz()} disabled={quizSaving}>{quizSaving ? 'Saving result…' : timeExpired ? 'Save timed score' : 'Check my answers'}</button>}
            </>}
            {recentAttempts.length > 0 && <div className="recent-attempts"><span>RECENT PRACTICE</span>{recentAttempts.slice(0, 2).map((attempt) => <div className="recent-attempt" key={attempt.id}><span>{attempt.topic || 'Quick quiz'}</span><strong>{attempt.score}/{attempt.totalQuestions}</strong></div>)}</div>}
          </section>
        </div>
      )}
    </>
  );
}

function StudyHabitChart({ week }: { week: Array<{ date: string; minutes: number }> }) {
  const peak = Math.max(30, ...week.map((day) => day.minutes));
  const labelForDay = (value: string) => {
    const date = new Date(`${value}T12:00:00`);
    return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(date);
  };
  return (
    <figure className="study-chart">
      <figcaption>Focus minutes logged each day in the last seven days</figcaption>
      <div className="study-chart-bars" aria-hidden="true">{week.map((day) => <div className="study-chart-day" key={day.date}>
        <span className="study-chart-value">{day.minutes}</span>
        <div className="study-chart-track"><span style={{ height: `${day.minutes ? Math.max(6, (day.minutes / peak) * 100) : 0}%` }} /></div>
        <span className="study-chart-label">{labelForDay(day.date)}</span>
      </div>)}</div>
      <table className="sr-only"><caption>Daily focus minutes for the last seven days</caption><thead><tr><th scope="col">Day</th><th scope="col">Minutes</th></tr></thead><tbody>{week.map((day) => <tr key={day.date}><th scope="row">{formatPlannedDate(day.date)}</th><td>{day.minutes}</td></tr>)}</tbody></table>
    </figure>
  );
}

function MentorScreen({ progress, tasks, attempts, subjects, focusSessions }: {
  progress: Progress | null; tasks: Task[]; attempts: QuizAttempt[]; subjects: Subject[]; focusSessions: FocusSession[];
}) {
  const openTasks = tasks.filter((task) => task.status !== 'done').slice(0, 4);
  const weeklyMinutes = progress?.focus.week.reduce((total, day) => total + day.minutes, 0) ?? 0;
  return (
    <>
      <section className="page-intro mentor-intro"><div><p className="eyebrow">READ-ONLY SAMPLE VIEW</p><h2>Support the student’s next step.</h2><p className="muted-copy">Review workload, recent learning, and logged focus time without changing the student’s records.</p></div><div className="intro-art intro-art-lavender"><Icon name="chart" size={35} /></div></section>
      <section className="stats-grid">
        <StatCard label="Open tasks" value={String(progress?.tasks.open ?? 0)} detail={`Across ${subjects.length} sample subjects`} icon="check" tone="lavender" />
        <StatCard label="Focus last 7 days" value={formatDuration(weeklyMinutes)} detail={`${progress?.focus.sessionCount ?? 0} sessions logged overall`} icon="chart" tone="mint" />
        <StatCard label="Quiz accuracy" value={progress?.quizAccuracy === null || progress?.quizAccuracy === undefined ? '—' : `${progress.quizAccuracy}%`} detail={`${attempts.length} saved practice results`} icon="learn" tone="peach" />
      </section>
      <div className="dashboard-grid mentor-grid">
        <section className="panel mentor-chart-panel"><div className="section-heading"><div><p className="panel-kicker">STUDY HABITS</p><h2>Focus time · last 7 days</h2></div></div><StudyHabitChart week={progress?.focus.week ?? []} /></section>
        <section className="panel mentor-sessions-panel"><div className="section-heading"><div><p className="panel-kicker">RECENT FOCUS</p><h2>Logged sessions</h2></div></div>
          {focusSessions.length === 0 ? <EmptyState title="No sessions logged yet" copy="The student can use Focus mode to record actual study time." /> : <div className="focus-history-list">{focusSessions.slice(0, 4).map((session) => <article className="focus-history-row" key={session.id}><span className="focus-history-icon"><Icon name="clock" size={16} /></span><div><strong>{session.taskTitle || session.subjectName || 'Independent study'}</strong><span>{formatDate(session.startedAt, { month: 'short', day: 'numeric' })}</span></div><b>{formatDuration(session.minutesStudied)}</b></article>)}</div>}
        </section>
      </div>
      <section className="panel mentor-work-panel"><div className="section-heading"><div><p className="panel-kicker">UP NEXT</p><h2>Work to check in on</h2></div><span className="section-count">{openTasks.length}</span></div>
        {openTasks.length === 0 ? <EmptyState title="No open tasks" copy="There is no current work to review." /> : <div className="mentor-task-list">{openTasks.map((task) => <article className="mentor-task-row" key={task.id}><span className="subject-dot" style={{ backgroundColor: task.subjectColor }} /><div><strong>{task.title}</strong><span>{task.subjectName} · {dueLabel(task.dueAt)}</span></div><span className={`priority priority-${task.priority}`}>{task.priority}</span></article>)}</div>}
      </section>
      <p className="projection-note"><Icon name="sparkle" size={16} /> This teacher/parent view is a demo role only. All records are fictional sample data; there are no real accounts.</p>
    </>
  );
}

function GradeTrackerPanel({ subjects, grades, onCreateGrade, onDeleteGrade, onGetGradeSummary }: {
  subjects: Subject[]; grades: GradeItem[];
  onCreateGrade: (input: { subjectId: string; title: string; score: number; weight: number; assessmentDate?: string | null }) => Promise<void>;
  onDeleteGrade: (grade: GradeItem) => Promise<void>;
  onGetGradeSummary: (targetGrade: number) => Promise<GradeSummary[]>;
}) {
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? '');
  const [targetInput, setTargetInput] = useState('80');
  const [targetGrade, setTargetGrade] = useState(80);
  const [summaries, setSummaries] = useState<GradeSummary[]>([]);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState('');
  const [targetError, setTargetError] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState('');

  useEffect(() => {
    if (subjects.length && !subjects.some((subject) => subject.id === subjectId)) setSubjectId(subjects[0].id);
    if (!subjects.length && subjectId) setSubjectId('');
  }, [subjects, subjectId]);

  useEffect(() => {
    let current = true;
    setSummaryLoading(true);
    setSummaryError('');
    onGetGradeSummary(targetGrade).then((nextSummaries) => {
      if (current) setSummaries(nextSummaries);
    }).catch((error) => {
      if (current) {
        setSummaries([]);
        setSummaryError(error instanceof Error ? error.message : 'Could not calculate grade estimates.');
      }
    }).finally(() => {
      if (current) setSummaryLoading(false);
    });
    return () => { current = false; };
  }, [targetGrade, grades, onGetGradeSummary]);

  async function submitGrade(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const title = String(data.get('gradeTitle') || '').trim();
    const scoreInput = String(data.get('gradeScore') || '').trim();
    const weightInput = String(data.get('gradeWeight') || '').trim();
    const score = Number(scoreInput);
    const weight = Number(weightInput);
    const assessmentDate = String(data.get('assessmentDate') || '');
    if (!subjectId) { setFormError('Add a subject before recording an assessment.'); return; }
    if (!title) { setFormError('Add a short name for this assessment.'); return; }
    if (!scoreInput || !Number.isFinite(score) || score < 0 || score > 100) { setFormError('Score must be between 0 and 100 percent.'); return; }
    if (!weightInput || !Number.isFinite(weight) || weight < 0.1 || weight > 100) { setFormError('Weight must be between 0.1 and 100 percent.'); return; }
    setSaving(true);
    setFormError('');
    try {
      await onCreateGrade({ subjectId, title, score, weight, assessmentDate: assessmentDate || null });
      form.reset();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not save this assessment.');
    } finally {
      setSaving(false);
    }
  }

  async function removeGrade(grade: GradeItem) {
    if (!window.confirm(`Remove “${grade.title}” from the grade tracker?`)) return;
    setDeletingId(grade.id);
    setFormError('');
    try {
      await onDeleteGrade(grade);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not remove this assessment.');
    } finally {
      setDeletingId('');
    }
  }

  function applyTarget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = Number(targetInput);
    if (!targetInput.trim() || !Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      setTargetError('Choose a target from 0 to 100 percent.');
      return;
    }
    setTargetError('');
    setTargetGrade(Math.round((parsed + Number.EPSILON) * 10) / 10);
  }

  return (
    <section className="panel grade-tracker-panel">
      <div className="section-heading"><div><p className="panel-kicker">LEVEL 2 · GRADE TRACKER</p><h2>Current grades & what-if estimates</h2></div><span className="section-count">{grades.length}</span></div>
      <p className="grade-explainer">Add assessment scores and their share of the final course grade. Current grades use a weighted average; the estimate shows the average needed across ungraded course weight. It is a what-if calculation, not a prediction.</p>
      <div className="grade-controls-grid">
        <form className="grade-add-form" onSubmit={(event) => void submitGrade(event)}>
          <p className="panel-kicker">RECORD AN ASSESSMENT</p>
          <div className="grade-form-grid">
            <label className="field"><span>Subject</span><select name="subjectId" value={subjectId} onChange={(event) => setSubjectId(event.target.value)} disabled={!subjects.length} required><option value="" disabled>Select a subject</option>{subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}</select></label>
            <label className="field"><span>Assessment name</span><input name="gradeTitle" placeholder="e.g. Unit test" maxLength={100} required /></label>
            <label className="field"><span>Score (%)</span><input name="gradeScore" type="number" min="0" max="100" step="0.1" placeholder="e.g. 84" required /></label>
            <label className="field"><span>Course weight (%)</span><input name="gradeWeight" type="number" min="0.1" max="100" step="0.1" placeholder="e.g. 20" required /></label>
            <label className="field"><span>Assessment date <em>(optional)</em></span><input name="assessmentDate" type="date" /></label>
            <button className="button button-primary grade-add-button" type="submit" disabled={saving || !subjects.length}>{saving ? 'Saving…' : 'Save score'}</button>
          </div>
          <p className="form-hint">Assessment weights can add up to 100% per subject. Use percentage scores, such as 85 for 85%.</p>
          {formError && <p className="form-error" role="alert">{formError}</p>}
        </form>
        <form className="grade-target-form" onSubmit={applyTarget}>
          <p className="panel-kicker">WHAT-IF TARGET</p>
          <label className="field"><span>Target overall grade (%)</span><input aria-describedby={targetError ? 'grade-target-error' : 'grade-target-help'} type="number" min="0" max="100" step="0.1" value={targetInput} onChange={(event) => setTargetInput(event.target.value)} /></label>
          <button className="button button-soft" type="submit">Update estimate</button>
          <p className="form-hint" id="grade-target-help">Current target: {targetGrade}%</p>
          {targetError && <p className="form-error" id="grade-target-error" role="alert">{targetError}</p>}
          {summaryError && <p className="form-error" role="alert">{summaryError}</p>}
        </form>
      </div>
      {summaryLoading ? <p className="grade-loading" role="status">Calculating current grades…</p> : <div className="grade-subject-grid">
        {summaries.map((summary) => {
          const subject = subjects.find((item) => item.id === summary.subjectId);
          const subjectGrades = grades.filter((grade) => grade.subjectId === summary.subjectId);
          return <article className="grade-subject-card" key={summary.subjectId}>
            <div className="grade-subject-heading">
              <span className="subject-color" style={{ backgroundColor: subject?.color || '#6d63d9' }} />
              <div className="grade-subject-name"><h3>{summary.subjectName}</h3><span>{summary.assessmentCount} recorded {summary.assessmentCount === 1 ? 'assessment' : 'assessments'}</span></div>
              <div className="grade-current-value"><strong>{summary.currentGrade === null ? '—' : `${summary.currentGrade}%`}</strong><span>current grade</span></div>
            </div>
            <div className="grade-weight-progress"><div className="subject-progress-label"><span>Course weight recorded</span><strong>{summary.gradedWeight}%</strong></div><div className="progress-track"><span style={{ width: `${summary.gradedWeight}%`, backgroundColor: subject?.color || '#6d63d9' }} /></div></div>
            <div className="grade-projection" role="status">
              <strong>Target: {targetGrade}% overall</strong>
              {summary.requiredAverage === null ? <p>{summary.currentGrade !== null && summary.currentGrade >= targetGrade ? 'All course weight is recorded and this target is reached.' : `All course weight is recorded. The entered grade is ${summary.currentGrade ?? 'not available'}%.`}</p> : summary.requiredAverage <= 0 ? <p>This target is already covered by entered scores; even a 0% average on the remaining {summary.remainingWeight}% would keep it in reach.</p> : summary.requiredAverage > 100 ? <p>This target would require {summary.requiredAverage}% across the remaining {summary.remainingWeight}% — above 100%, so it is not reachable from the entered scores alone.</p> : <p>Aim for about <b>{summary.requiredAverage}%</b> average across the remaining <b>{summary.remainingWeight}%</b> of the course.</p>}
            </div>
            {subjectGrades.length > 0 ? <div className="grade-assessment-list" aria-label={`${summary.subjectName} assessments`}>
              {subjectGrades.map((grade) => <article className="grade-assessment-row" key={grade.id}>
                <div><strong>{grade.title}</strong><span>{grade.assessmentDate ? `${formatPlannedDate(grade.assessmentDate)} · ` : ''}{grade.weight}% of course grade</span></div>
                <b>{grade.score}%</b>
                <button className="text-button grade-remove-button" type="button" onClick={() => void removeGrade(grade)} disabled={deletingId === grade.id} aria-label={`Remove ${grade.title} grade`}>{deletingId === grade.id ? 'Removing…' : 'Remove'}</button>
              </article>)}
            </div> : <p className="grade-empty">No assessment scores yet. Add one above to see the current grade and what-if estimate.</p>}
          </article>;
        })}
        {summaries.length === 0 && <EmptyState title="Add a subject to track grades" copy="Your current grades and what-if estimates will appear here." />}
      </div>}
    </section>
  );
}

function ProgressScreen({ progress, attempts, subjects, grades, onCreateGrade, onDeleteGrade, onGetGradeSummary }: {
  progress: Progress | null; attempts: QuizAttempt[]; subjects: Subject[]; grades: GradeItem[];
  onCreateGrade: (input: { subjectId: string; title: string; score: number; weight: number; assessmentDate?: string | null }) => Promise<void>;
  onDeleteGrade: (grade: GradeItem) => Promise<void>;
  onGetGradeSummary: (targetGrade: number) => Promise<GradeSummary[]>;
}) {
  const latestAttempts = attempts.slice(0, 5);
  const weeklyFocusMinutes = progress?.focus.week.reduce((total, day) => total + day.minutes, 0) ?? 0;
  return (
    <>
      <section className="page-intro progress-intro"><div><p className="eyebrow">NOTICE YOUR PROGRESS</p><h2>Every study session adds up.</h2><p className="muted-copy">Use these snapshots to decide what to revisit, not to judge yourself.</p></div><div className="intro-art intro-art-lavender"><Icon name="chart" size={35} /></div></section>
      <section className="stats-grid progress-stats">
        <StatCard label="Work completed" value={`${progress?.tasks.completed ?? 0}/${progress?.tasks.total ?? 0}`} detail="Tasks marked done" icon="check" tone="lavender" />
        <StatCard label="Completion" value={`${progress?.tasks.completionRate ?? 0}%`} detail={`${progress?.tasks.open ?? 0} tasks still open`} icon="chart" tone="mint" />
        <StatCard label="Quiz accuracy" value={progress?.quizAccuracy === null || progress?.quizAccuracy === undefined ? '—' : `${progress.quizAccuracy}%`} detail={`${attempts.length} saved practice ${attempts.length === 1 ? 'result' : 'results'}`} icon="learn" tone="peach" />
        <StatCard label="Focus last 7 days" value={formatDuration(weeklyFocusMinutes)} detail={`${progress?.focus.sessionCount ?? 0} sessions logged overall`} icon="clock" tone="peach" />
      </section>
      <GradeTrackerPanel subjects={subjects} grades={grades} onCreateGrade={onCreateGrade} onDeleteGrade={onDeleteGrade} onGetGradeSummary={onGetGradeSummary} />
      <div className="dashboard-grid progress-grid">
        <section className="panel subject-progress-panel"><div className="section-heading"><div><p className="panel-kicker">BY SUBJECT</p><h2>Study overview</h2></div></div>
          {!progress?.subjects.length ? <EmptyState title="Progress will build here" copy="Finish a task or save a quiz result to see your study overview." /> : <div className="subject-progress-list">{progress.subjects.map((item) => <article className="subject-progress-row" key={item.id}><div className="subject-progress-top"><span><span className="subject-color" style={{ backgroundColor: item.color }} />{item.name}</span><strong>{item.taskProgress}%</strong></div><div className="progress-track"><span style={{ width: `${item.taskProgress}%`, backgroundColor: item.color }} /></div><div className="subject-progress-foot"><span>{item.completedTasks} of {item.taskCount} tasks complete</span><span>{item.quizAccuracy === null ? 'No quiz yet' : `${item.quizAccuracy}% quiz accuracy`}</span></div></article>)}</div>}
        </section>
        <section className="panel recent-panel"><div className="section-heading"><div><p className="panel-kicker">PRACTICE HISTORY</p><h2>Recent quizzes</h2></div></div>
          {latestAttempts.length === 0 ? <EmptyState title="No saved quizzes yet" copy="Try a quick check in My Learning to start your history." /> : <div className="recent-list">{latestAttempts.map((attempt) => <article className="recent-row" key={attempt.id}><div className="recent-score-icon"><Icon name="learn" size={17} /></div><div><strong>{attempt.topic || 'Quick practice'}</strong><span>{subjects.find((subject) => subject.id === attempt.subjectId)?.name || 'Subject'} · {formatDate(attempt.createdAt, { month: 'short', day: 'numeric' })}</span></div><b>{attempt.score}/{attempt.totalQuestions}</b></article>)}</div>}
        </section>
      </div>
      <section className="panel study-chart-panel"><div className="section-heading"><div><p className="panel-kicker">STUDY HABITS</p><h2>Focus minutes · last 7 days</h2></div></div>
        {weeklyFocusMinutes === 0 ? <EmptyState title="No focus time logged in the last seven days" copy="Use Focus mode to track a real study session; your chart will update here." /> : <StudyHabitChart week={progress?.focus.week ?? []} />}
      </section>
      <p className="projection-note"><Icon name="sparkle" size={16} /> These numbers come from tasks, quiz results, and focus sessions saved in this fictional sample workspace. They are not grades or predictions.</p>
    </>
  );
}

function EmptyState({ title, copy }: { title: string; copy: string }) {
  return <div className="empty-state"><span className="empty-state-mark"><Icon name="learn" size={19} /></span><strong>{title}</strong><p>{copy}</p></div>;
}

export default App;
