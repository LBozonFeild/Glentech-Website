import { useCallback, useEffect, useRef, useState } from 'react';
import { driver } from 'driver.js';
import type { Driver, DriveStep, HookOpts, InteractionOpts } from 'driver.js';
import 'driver.js/dist/driver.css';
import type { CSSProperties, FormEvent, ReactNode } from 'react';
import { api } from './api';
import caieSubjectCatalog from '../shared/caie-olevel-subjects.json';
import type { CoachingSession, FocusSession, GeneratedPracticeSet, TeachBackFeedback, NoteExplanation, GradeItem, GradeSummary, Note, PracticeFocus, Progress, QuizAttempt, SchoolSession, StudyPlan, Subject, Task, TaskPriority, TaskType, AuthUser } from './types';

type Screen = 'today' | 'subjects' | 'work' | 'learn' | 'focus' | 'progress';
type AuthMode = 'login' | 'register';
type AppearanceTheme = 'paper' | 'bluegraph' | 'rosewood' | 'dark';
interface ActiveFocusTimer { startedAt: string; subjectId: string | null; taskId: string | null; goalMinutes: number; token: string }

const caieOLevelSubjects = caieSubjectCatalog.subjects;

const appearanceThemes: Array<{ id: AppearanceTheme; label: string; accent: string }> = [
  { id: 'paper', label: 'Paper & Ink', accent: '#35614d' },
  { id: 'bluegraph', label: 'Blue Graph', accent: '#315e7b' },
  { id: 'rosewood', label: 'Rosewood', accent: '#8f4f3a' },
  { id: 'dark', label: 'Dark mode', accent: '#87b7a1' },
];

const schoolWeekdays = [
  { dayOfWeek: 0, label: 'Sunday' },
  { dayOfWeek: 1, label: 'Monday' },
  { dayOfWeek: 2, label: 'Tuesday' },
  { dayOfWeek: 3, label: 'Wednesday' },
  { dayOfWeek: 4, label: 'Thursday' },
];

const screens: Array<{ id: Screen; label: string; icon: 'home' | 'book' | 'check' | 'learn' | 'chart' | 'clock' }> = [

  { id: 'today', label: 'Today', icon: 'home' },
  { id: 'subjects', label: 'Subjects', icon: 'book' },
  { id: 'work', label: 'My work', icon: 'check' },
  { id: 'learn', label: 'Learn', icon: 'learn' },
  { id: 'focus', label: 'Focus', icon: 'clock' },
  { id: 'progress', label: 'Progress', icon: 'chart' },
];

const tutorialSteps: Array<{ screen: Screen; target: string; title: string; description: string; kind: 'feature' | 'navigation' }> = [
  { screen: 'today', target: 'today-tasks', kind: 'feature', title: 'Up next', description: 'See your next open tasks here, mark one complete, or open My work for the full list.' },
  { screen: 'today', target: 'today-plan', kind: 'feature', title: 'Find a next step', description: 'Choose your available time and optional subject, then ask for a suggestion based on your tasks and quiz history.' },
  { screen: 'subjects', target: 'nav-subjects', kind: 'navigation', title: 'Next: Subjects', description: 'Choose Subjects in the left sidebar to continue the tour on that page.' },
  { screen: 'subjects', target: 'subjects-add', kind: 'feature', title: 'Add a subject', description: 'Add a CAIE O Level class with its exam date, weekly goal, and color. The page banner is an introduction, not a separate tour stop.' },
  { screen: 'subjects', target: 'subjects-list', kind: 'feature', title: 'Your subjects', description: 'Subject cards keep class details, related work, and progress together.' },
  { screen: 'work', target: 'nav-work', kind: 'navigation', title: 'Next: My work', description: 'Choose My work in the left sidebar to continue.' },
  { screen: 'work', target: 'work-add', kind: 'feature', title: 'Add a task', description: 'Save work with its subject, deadline, priority, and estimated time.' },
  { screen: 'work', target: 'work-coaching', kind: 'feature', title: 'Coaching schedule', description: 'Add recurring coaching times; possible overlaps with study plans are flagged.' },
  { screen: 'work', target: 'work-school', kind: 'feature', title: 'School schedule', description: 'Set school days and hours so task plans can surface possible conflicts.' },
  { screen: 'work', target: 'work-list', kind: 'feature', title: 'Task list', description: 'Review open work, filter by class, and mark tasks complete as you finish them.' },
  { screen: 'learn', target: 'nav-learn', kind: 'navigation', title: 'Next: Learn', description: 'Choose Learn in the left sidebar to continue.' },
  { screen: 'learn', target: 'learn-add-note', kind: 'feature', title: 'Save a revision note', description: 'Add notes for the selected subject, then review them or turn them into flashcards.' },
  { screen: 'learn', target: 'learn-flashcards', kind: 'feature', title: 'Flashcards and practice', description: 'Use recall cards to rehearse notes, then test yourself with checked practice questions.' },
  { screen: 'learn', target: 'learn-practice', kind: 'feature', title: 'Practice builder', description: 'Choose a topic and build a checked question set; saved results feed into your progress.' },
  { screen: 'focus', target: 'nav-focus', kind: 'navigation', title: 'Next: Focus', description: 'Choose Focus in the left sidebar to continue.' },
  { screen: 'focus', target: 'focus-start', kind: 'feature', title: 'Start a focus session', description: 'Choose a subject or task and session goal, then start the timer. Finish to save your actual study time.' },
  { screen: 'focus', target: 'focus-history', kind: 'feature', title: 'Recent sessions', description: 'Review the focus time you have saved.' },
  { screen: 'progress', target: 'nav-progress', kind: 'navigation', title: 'Next: Progress', description: 'Choose Progress in the left sidebar to continue.' },
  { screen: 'progress', target: 'progress-score', kind: 'feature', title: 'Record an assessment', description: 'Save a score and course weight to update your grade estimate.' },
  { screen: 'progress', target: 'progress-subjects', kind: 'feature', title: 'Progress by subject', description: 'Compare completion and study activity across your classes.' },
  { screen: 'progress', target: 'progress-quizzes', kind: 'feature', title: 'Quiz history', description: 'Review recent results and topics you have practised.' },
  { screen: 'progress', target: 'progress-trends', kind: 'feature', title: 'Topic practice trends', description: 'Use recent topic accuracy as a guide for what to revisit; it is not a grade or mastery measure.' },
  { screen: 'progress', target: 'progress-focus-chart', kind: 'feature', title: 'Focus time', description: 'See saved focus minutes across the last seven days.' },
  { screen: 'today', target: 'account-settings', kind: 'feature', title: 'Settings', description: 'Adjust appearance and reading preferences, manage Gemini, or sign out.' },
];

const pageCopy: Record<Screen, { title: string; subtitle: string }> = {
  today: { title: 'Today at the desk', subtitle: 'Pick one thing to work on; the rest can wait.' },
  subjects: { title: 'My subjects', subtitle: 'Keep each class and its work together.' },
  work: { title: 'My work', subtitle: 'The deadlines and weekly sessions you want to keep in view.' },
  learn: { title: 'Notes & practice', subtitle: 'Review a note, then see what you remember.' },
  focus: { title: 'Focus mode', subtitle: 'Choose a task, start the clock, and log the time you actually spend.' },
  progress: { title: 'My progress', subtitle: 'A record of the work you have put in.' },
};

function Icon({ name, size = 20 }: { name: 'home' | 'book' | 'check' | 'learn' | 'chart' | 'calendar' | 'clock' | 'arrow' | 'plus' | 'checkmark'; size?: number }) {
  const shapes: Record<string, ReactNode> = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21z" /><path d="M4 5.5v13A2.5 2.5 0 0 1 6.5 16H20M8 7h8M8 10h6" /></>,
    check: <><rect x="4" y="4" width="16" height="16" rx="3" /><path d="m8 12 2.5 2.5L16 9" /></>,
    learn: <><path d="M3 5.5c3-1.6 6-.8 9 1.1v13c-3-1.9-6-2.7-9-1.1z" /><path d="M21 5.5c-3-1.6-6-.8-9 1.1v13c3-1.9 6-2.7 9-1.1z" /><path d="M6 9h3M15 9h3" /></>,
    chart: <><path d="M4 19V5M4 19h17" /><rect x="7" y="12" width="3" height="5" rx="1" /><rect x="13" y="8" width="3" height="9" rx="1" /><rect x="19" y="4" width="2" height="13" rx="1" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    checkmark: <><path d="m5 12 4 4L19 6" /></>,
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{shapes[name]}</svg>;
}

function formatDate(value: string | null, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) {
  if (!value) return 'No due date';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date not set';
  return new Intl.DateTimeFormat(undefined, options).format(date);
}

function daysUntilDate(value: string | null): number | null {
  if (!value) return null;
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return null;
  const today = new Date();
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const examUtc = Date.UTC(year, month - 1, day);
  const days = Math.round((examUtc - todayUtc) / 86_400_000);
  return days >= 0 ? days : null;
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

function readDisplayPreference(key: string) {
  try { return typeof window !== 'undefined' && window.localStorage.getItem(key) === 'true'; }
  catch { return false; }
}

function readGeminiApiKey() {
  try { return typeof window !== 'undefined' ? window.localStorage.getItem('studyspace-gemini-api-key') ?? '' : ''; }
  catch { return ''; }
}

function readAppearanceTheme(): AppearanceTheme {
  try {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('studyspace-theme') : null;
    return appearanceThemes.some((theme) => theme.id === saved) ? saved as AppearanceTheme : 'paper';
  } catch { return 'paper'; }
}

function readCustomAccent() {
  try {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('studyspace-accent') : null;
    return saved && /^#[0-9a-f]{6}$/i.test(saved) ? saved.toLowerCase() : '';
  } catch { return ''; }
}

function darkenHexColor(hex: string) {
  const channels = [1, 3, 5].map((offset) => Math.round(Number.parseInt(hex.slice(offset, offset + 2), 16) * 0.76));
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

function relativeLuminance(hex: string) {
  const channels = [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const linear = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(first: string, second: string) {
  const [lighter, darker] = [relativeLuminance(first), relativeLuminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

function readableAccent(hex: string) {
  let readable = hex;
  for (let step = 0; step < 16 && contrastRatio(readable, '#fffdf5') < 4.5; step += 1) {
    readable = darkenHexColor(readable);
  }
  return readable;
}

function contrastingInk(hex: string) {
  return contrastRatio(hex, '#fffdf5') >= contrastRatio(hex, '#000000') ? '#fffdf5' : '#000000';
}

function errorStatus(error: unknown) {
  return error && typeof error === 'object' && 'status' in error
    ? Number((error as { status?: unknown }).status) || 0
    : 0;
}

function readActiveFocusTimer(userId: string): ActiveFocusTimer | null {
  try {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem(`studyspace-active-focus-${userId}`) : null;
    if (!saved) return null;
    const value = JSON.parse(saved) as Partial<ActiveFocusTimer>;
    if (typeof value.startedAt !== 'string' || !Number.isFinite(Date.parse(value.startedAt))) return null;
    if (![15, 25, 45].includes(Number(value.goalMinutes))) return null;
    if (typeof value.token !== 'string' || !value.token) return null;
    if (value.subjectId !== null && typeof value.subjectId !== 'string') return null;
    if (value.taskId !== null && typeof value.taskId !== 'string') return null;
    return {
      startedAt: value.startedAt,
      subjectId: value.subjectId ?? null,
      taskId: value.taskId ?? null,
      goalMinutes: Number(value.goalMinutes),
      token: value.token,
    };
  } catch { return null; }
}

function PublicHome({ onGetStarted, onSignIn, onDemo, error, busy }: { onGetStarted: () => void; onSignIn: () => void; onDemo: () => void; error: string; busy: boolean }) {
  return <main className="public-home">
    <header className="public-nav"><a href="#top" className="public-brand"><span className="brand-mark"><Icon name="learn" size={21} /></span><span className="brand-name">study<span>line</span></span></a><nav aria-label="Page navigation"><button className="public-demo-link" onClick={onDemo} disabled={busy}>{busy ? 'Opening demo…' : 'Try demo · no sign-up'}</button><button className="button button-quiet" onClick={onSignIn}>Sign in</button></nav></header>
    <section className="public-hero" id="top"><div className="public-hero-copy"><p className="public-eyebrow">A CAMBRIDGE O LEVEL STUDY SPACE</p><h1>Make room for<br /><em>what you’re learning.</em></h1><p>Bring O Level subjects, exam dates, tasks, notes, focused study, and progress together—then take the next step at your own pace.</p>{error && <p className="public-error" role="alert">{error}</p>}<div className="public-actions"><button className="button button-primary" onClick={onGetStarted}>Build your study space <Icon name="arrow" size={17} /></button></div><div className="public-proof"><span>✳</span> One calm place for the work ahead</div></div><div className="public-desk" aria-label="A preview of a weekly study plan"><div className="desk-top"><span>YOUR WEEK, AT A GLANCE</span><span className="desk-spark">✳</span></div><div className="desk-date">A little progress adds up.</div><div className="desk-task"><span className="desk-check">✓</span><span><b>Review biology notes</b><small>Biology · 20 min</small></span></div><div className="desk-task"><span className="desk-check desk-check-empty"></span><span><b>Practice equations</b><small>Mathematics · 25 min</small></span></div><div className="desk-progress"><div><span>FOCUS THIS WEEK</span><b>2h 15m</b></div><div className="desk-progress-track"><i /></div></div><div className="desk-note">“Start with one thing.<br />The rest can wait.”</div></div></section>
    <footer className="public-footer"><span>studyline · made for the work ahead</span></footer>
  </main>;
}

function AuthExperience({
  error,
  submitting,
  initialMode = 'login',
  onBack,
  onAuthenticate,
}: {
  error: string;
  submitting: boolean;
  initialMode?: AuthMode;
  onBack: () => void;
  onAuthenticate: (input: { mode: AuthMode; handle: string; password: string; rememberMe: boolean }) => void;
}) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [showPassword, setShowPassword] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onAuthenticate({
      mode,
      handle: String(data.get('handle') || '').trim(),
      password: String(data.get('password') || ''),
      rememberMe: data.get('rememberMe') === 'on',
    });
  }

  return (
    <main className="auth-shell" data-theme="paper">
      <section className="auth-story" aria-labelledby="auth-story-heading">
        <div className="auth-story-topline">
          <span className="auth-brand-mark"><Icon name="learn" size={21} /></span>
          <span className="auth-brand-name">study<span>line</span></span>
        </div>
        <div className="auth-story-copy">
          <p className="auth-eyebrow">A LITTLE SPACE TO THINK</p>
          <h1 id="auth-story-heading">Bring your learning back to one place.</h1>
          <p>Keep the work in front of you, the notes you want to remember, and the progress you have made—all in your own study space.</p>
        </div>
        <div className="auth-story-note" aria-hidden="true">
          <span className="auth-note-date">A NOTE TO SELF</span>
          <span className="auth-note-rule" />
          <strong>Start with one thing.<br />The rest can wait.</strong>
          <span className="auth-note-doodle">✳</span>
        </div>
        <span className="auth-story-footer">A calm desk for the work ahead.</span>
      </section>

      <section className="auth-panel" aria-labelledby="auth-heading">
        <div className="auth-mobile-brand">
          <span className="auth-brand-mark"><Icon name="learn" size={20} /></span>
          <span className="auth-brand-name">study<span>line</span></span>
        </div>
        <div className="auth-panel-content">
          <button className="auth-back" type="button" onClick={onBack}>← Back to home</button>
          <p className="auth-eyebrow">{mode === 'login' ? 'YOUR DESK IS READY' : 'MAKE YOUR SPACE YOURS'}</p>
          <h2 id="auth-heading">{mode === 'login' ? 'Welcome back.' : 'A fresh start.'}</h2>
          <p className="auth-intro">{mode === 'login' ? 'Sign in to pick up where you left off.' : 'Create your student account to keep your work together.'}</p>
          {error && <div className="auth-error" role="alert">{error}</div>}
          <form className="auth-form" onSubmit={submit}>
            <label className="auth-field"><span>Handle / username</span><input name="handle" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} minLength={3} maxLength={24} pattern="[A-Za-z0-9][A-Za-z0-9._-]{2,23}" placeholder={mode === 'register' ? 'Choose a handle' : 'Enter your handle'} required disabled={submitting} /></label>
            <label className="auth-field"><span>Password</span><div className="auth-password-input">
              <input name="password" type={showPassword ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'register' ? 10 : undefined} maxLength={128} placeholder={mode === 'register' ? 'At least 10 characters' : 'Enter your password'} required disabled={submitting} />
              <button className="auth-password-toggle" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)} disabled={submitting}>
                <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  {showPassword ? <><path d="M3 3l18 18" /><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" /><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5.2 0 8.7 4.3 10 7-0.5 1-1.4 2.2-2.7 3.3M6.2 6.2C4 7.6 2.6 9.7 2 12c1.3 2.7 4.8 7 10 7 1.3 0 2.5-.3 3.6-.8" /></> : <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>}
                </svg>
              </button>
            </div></label>
            <label className="auth-remember"><input name="rememberMe" type="checkbox" disabled={submitting} /><span>Remember me on this device</span></label>
            <button className="auth-submit" type="submit" disabled={submitting}>
              {submitting ? 'One moment…' : mode === 'login' ? 'Sign in' : 'Create account'}
              {!submitting && <Icon name="arrow" size={18} />}
            </button>
          </form>
          <p className="auth-switch">
            {mode === 'login' ? 'New to Studyline?' : 'Already have an account?'}{' '}
            <button type="button" disabled={submitting} onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
              {mode === 'login' ? 'Create an account' : 'Sign in'}
            </button>
          </p>
          <p className="auth-privacy">Your account is private. Your password is stored as a secure hash, never as plain text.</p>
        </div>
      </section>
    </main>
  );
}

function App() {
  const [screen, setScreen] = useState<Screen>('today');
  const [tutorialStep, setTutorialStep] = useState<number | null>(null);
  const tutorialDriver = useRef<Driver | null>(null);
  const tutorialStepIndexRef = useRef(0);
  const tutorialStartTimer = useRef<number | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [initialAuthMode, setInitialAuthMode] = useState<AuthMode>('login');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [coachingSessions, setCoachingSessions] = useState<CoachingSession[]>([]);
  const [schoolSessions, setSchoolSessions] = useState<SchoolSession[]>([]);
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
  const [largeText, setLargeText] = useState(() => readDisplayPreference('studyspace-large-text'));
  const [highContrast, setHighContrast] = useState(() => readDisplayPreference('studyspace-high-contrast'));
  const [dyslexiaFont, setDyslexiaFont] = useState(() => readDisplayPreference('studyspace-dyslexia-font'));
  const [appearanceTheme, setAppearanceTheme] = useState<AppearanceTheme>(readAppearanceTheme);
  const [customAccent, setCustomAccent] = useState(readCustomAccent);
  const [geminiApiKey, setGeminiApiKey] = useState(readGeminiApiKey);
  const [showGeminiApiKey, setShowGeminiApiKey] = useState(false);
  const [activeFocus, setActiveFocus] = useState<ActiveFocusTimer | null>(null);
  const [focusNow, setFocusNow] = useState(Date.now());
  const [marginNoteOpen, setMarginNoteOpen] = useState(false);
  const homeTapCount = useRef(0);
  const homeTapTimeout = useRef<number | null>(null);

  useEffect(() => () => { tutorialDriver.current?.destroy(); }, []);


  const clearStudentWorkspace = useCallback(() => {
    setSubjects([]);
    setTasks([]);
    setCoachingSessions([]);
    setSchoolSessions([]);
    setFocusSessions([]);
    setGrades([]);
    setNotes([]);
    setAttempts([]);
    setProgress(null);
    setActiveFocus(null);
    setPlan(null);
    setPlanLoading(false);
    setPlanSubject('');
    setLearnSubject('');
    setFilterSubject('all');
    setNotice('');
    setError('');
    setMarginNoteOpen(false);
    setLoading(true);
  }, []);

  const handleUnauthorized = useCallback((requestError: unknown) => {
    if (errorStatus(requestError) !== 401) return false;
    clearStudentWorkspace();
    setAuthUser(null);
    setAuthChecked(true);
    setShowAuth(true);
    setInitialAuthMode('login');
    setAuthError('Your session expired. Sign in again to continue.');
    return true;
  }, [clearStudentWorkspace]);

  const loadData = useCallback(async (showLoading = true): Promise<boolean> => {
    if (showLoading) setLoading(true);
    try {
      const [nextSubjects, nextTasks, nextCoachingSessions, nextSchoolSessions, nextFocusSessions, nextGrades, nextNotes, nextAttempts, nextProgress] = await Promise.all([
        api.subjects(), api.tasks(), api.coachingSessions(), api.schoolSessions(), api.focusSessions(), api.grades(), api.notes(), api.quizAttempts(), api.progress(),
      ]);
      setSubjects(nextSubjects);
      setTasks(nextTasks);
      setCoachingSessions(nextCoachingSessions);
      setSchoolSessions(nextSchoolSessions);
      setFocusSessions(nextFocusSessions);
      setGrades(nextGrades);
      setNotes(nextNotes);
      setAttempts(nextAttempts);
      setProgress(nextProgress);
      setError('');
      return true;
    } catch (loadError) {
      if (!handleUnauthorized(loadError)) {
        setError(loadError instanceof Error ? loadError.message : 'Could not load your study space.');
      }
      return false;
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [handleUnauthorized]);

  const getGradeSummary = useCallback(async (targetGrade: number) => {
    try {
      return await api.gradeSummary(targetGrade);
    } catch (summaryError) {
      handleUnauthorized(summaryError);
      throw summaryError;
    }
  }, [handleUnauthorized]);

  async function authenticate(input: { mode: AuthMode; handle: string; password: string; rememberMe: boolean }) {
    setAuthBusy(true);
    setAuthError('');
    try {
      const result = input.mode === 'register'
        ? await api.register({ handle: input.handle, password: input.password, rememberMe: input.rememberMe })
        : await api.login({ handle: input.handle, password: input.password, rememberMe: input.rememberMe });
      clearStudentWorkspace();
      setScreen('today');
      setAuthUser(result.user);
      setAuthChecked(true);
    } catch (authenticationError) {
      setAuthError(authenticationError instanceof Error ? authenticationError.message : 'Could not sign in. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function logout() {
    setAuthBusy(true);
    try {
      await api.logout();
      if (authUser) {
        try { window.localStorage.removeItem(`studyspace-active-focus-${authUser.id}`); } catch { /* Optional local focus state. */ }
      }
      setAuthUser(null);
      setAuthChecked(true);
      setShowAuth(false);
      setAuthError('');
      clearStudentWorkspace();
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : 'Could not sign out. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  }

  useEffect(() => {
    let current = true;
    api.currentUser().then(({ user }) => {
      if (!current) return;
      setAuthUser(user);
      setAuthChecked(true);
      setAuthError('');
    }).catch((sessionError: unknown) => {
      if (!current) return;
      setAuthUser(null);
      setAuthChecked(true);
      if (errorStatus(sessionError) !== 401) {
        setAuthError(sessionError instanceof Error ? sessionError.message : 'Could not connect to Studyline. Try again.');
      }
    });
    return () => { current = false; };
  }, []);

  useEffect(() => {
    if (authUser) void loadData();
  }, [authUser?.id, loadData]);
  useEffect(() => () => {
    if (homeTapTimeout.current !== null) window.clearTimeout(homeTapTimeout.current);
  }, []);
  useEffect(() => {
    try { window.localStorage.setItem('studyspace-large-text', String(largeText)); } catch { /* Preferences are optional. */ }
  }, [largeText]);
  useEffect(() => {
    try { window.localStorage.setItem('studyspace-high-contrast', String(highContrast)); } catch { /* Preferences are optional. */ }
  }, [highContrast]);
  useEffect(() => {
    try { window.localStorage.setItem('studyspace-dyslexia-font', String(dyslexiaFont)); } catch { /* Preferences are optional. */ }
  }, [dyslexiaFont]);
  useEffect(() => {
    try { window.localStorage.setItem('studyspace-theme', appearanceTheme); } catch { /* Theme preferences are optional. */ }
  }, [appearanceTheme]);

  useEffect(() => {
    try {
      if (geminiApiKey) window.localStorage.setItem('studyspace-gemini-api-key', geminiApiKey);
      else window.localStorage.removeItem('studyspace-gemini-api-key');
    } catch { /* The Study Helper still works without persistent browser storage. */ }
  }, [geminiApiKey]);
  useEffect(() => {
    try {
      if (customAccent) window.localStorage.setItem('studyspace-accent', customAccent);
      else window.localStorage.removeItem('studyspace-accent');
    } catch { /* Theme preferences are optional. */ }
  }, [customAccent]);
  useEffect(() => {
    if (authUser) setActiveFocus(readActiveFocusTimer(authUser.id));
    else setActiveFocus(null);
  }, [authUser?.id]);
  useEffect(() => {
    if (!authUser) return;
    const storageKey = `studyspace-active-focus-${authUser.id}`;
    try {
      if (activeFocus) window.localStorage.setItem(storageKey, JSON.stringify(activeFocus));
      else window.localStorage.removeItem(storageKey);
    } catch { /* Focus timing still works if storage is unavailable. */ }
  }, [activeFocus, authUser?.id]);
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

  function handleHomeClick() {
    setScreen('today');
    if (homeTapTimeout.current !== null) window.clearTimeout(homeTapTimeout.current);
    homeTapCount.current += 1;
    if (homeTapCount.current >= 5) {
      homeTapCount.current = 0;
      homeTapTimeout.current = null;
      setMarginNoteOpen(true);
      return;
    }
    homeTapTimeout.current = window.setTimeout(() => {
      homeTapCount.current = 0;
      homeTapTimeout.current = null;
    }, 1_500);
  }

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
      if (!handleUnauthorized(actionError)) {
        setError(actionError instanceof Error ? actionError.message : 'That action did not work. Please try again.');
      }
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
        ...(geminiApiKey.trim() ? { geminiApiKey: geminiApiKey.trim() } : {}),
      });
      setPlan(result);
    } catch (planError) {
      if (!handleUnauthorized(planError)) {
        setError(planError instanceof Error ? planError.message : 'Could not make a study suggestion.');
      }
    } finally {
      setPlanLoading(false);
    }
  }

  async function createSubject(input: { name: string; color: string; examDate?: string | null; weeklyGoalMinutes?: number }) {
    await runAction(() => api.createSubject(input), `${input.name} added to your subjects.`);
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
    const overlaps = [
      ...created.coachingConflicts.map((session) => `${session.title} at ${formatTime(session.startTime)}–${formatTime(session.endTime)}`),
      ...(created.schoolConflicts ?? []).map((session) => `school hours on ${weekdayLabel(session.dayOfWeek)} (ends ${formatTime(session.endTime)})`),
    ];
    if (overlaps.length > 0) setNotice(`Task added, but it overlaps ${overlaps.join(', ')}. See the warning beside it.`);
  }

  async function createCoachingSession(input: Omit<CoachingSession, 'id' | 'subjectName'>) {
    await runAction(() => api.createCoachingSession(input), 'Weekly coaching time added.');
  }

  async function saveSchoolSchedule(input: { daysOfWeek: number[]; startTime?: string; endTime?: string }) {
    await runAction(
      () => api.saveSchoolSchedule(input),
      input.daysOfWeek.length > 0 ? 'School schedule saved.' : 'School times cleared.',
    );
  }

  async function deleteCoachingSession(session: CoachingSession) {
    await runAction(() => api.deleteCoachingSession(session.id), 'Coaching time removed.');
  }

  async function startFocusSession(input: { subjectId: string | null; taskId: string | null; goalMinutes: number }) {
    if (activeFocus) return;
    setNotice('');
    setError('');
    try {
      const session = await api.startFocusSession({ subjectId: input.subjectId, taskId: input.taskId });
      setActiveFocus({ ...input, startedAt: session.startedAt, token: session.token });
    } catch (startError) {
      if (!handleUnauthorized(startError)) {
        setError(startError instanceof Error ? startError.message : 'Could not start a focus session. Try again.');
      }
    }
  }

  async function finishFocusSession() {
    if (!activeFocus) return;
    try {
      await runAction(() => api.createFocusSession({ token: activeFocus.token }), 'Focus time saved to your progress.');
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
    try {
      return await api.practiceFocus(input);
    } catch (practiceError) {
      handleUnauthorized(practiceError);
      throw practiceError;
    }
  }

  async function requestPracticeFromNotes(subjectId: string) {
    try {
      return await api.practiceFromNotes({ subjectId, geminiApiKey: geminiApiKey.trim() });
    } catch (practiceError) {
      handleUnauthorized(practiceError);
      throw practiceError;
    }
  }

  const page = pageCopy[screen];
  const startTutorial = () => {
    tutorialDriver.current?.destroy();
    if (tutorialStartTimer.current !== null) window.clearTimeout(tutorialStartTimer.current);
    tutorialStepIndexRef.current = 0;
    setScreen(tutorialSteps[0].screen);
    setTutorialStep(0);

    const finishTour = (activeTour: Driver) => {
      if (tutorialStartTimer.current !== null) window.clearTimeout(tutorialStartTimer.current);
      tutorialStartTimer.current = null;
      tutorialDriver.current = null;
      setTutorialStep(null);
      activeTour.destroy();
    };
    const goToTourStep = (index: number, activeTour: Driver) => {
      if (index < 0 || index >= tutorialSteps.length) return;
      const nextStep = tutorialSteps[index];
      tutorialStepIndexRef.current = index;
      setTutorialStep(index);
      if (nextStep.kind === 'feature') setScreen(nextStep.screen);
      if (index === tutorialSteps.length - 1) {
        const profileMenu = document.querySelector<HTMLDetailsElement>('.profile-menu');
        if (profileMenu) profileMenu.open = true;
      }
      window.setTimeout(() => {
        if (tutorialDriver.current === activeTour) activeTour.moveTo(index);
      }, 180);
    };

    const activeTour = driver({
      animate: true,
      duration: 600,
      smoothScroll: true,
      overlayColor: '#20251f',
      overlayOpacity: .64,
      stagePadding: 8,
      stageRadius: 10,
      allowScroll: true,
      allowClose: true,
      allowKeyboardControl: false,
      showProgress: true,
      progressText: '{{current}} of {{total}}',
      nextBtnText: 'Next',
      doneBtnText: 'Finish',
      closeBtnLabel: 'Skip',
      onPopoverRender: (popover) => { popover.closeButton.textContent = 'Skip'; },
      onCloseClick: (_element: Element | undefined, _currentStep: DriveStep, { driver: tour }: HookOpts) => finishTour(tour),
      onNextClick: (_element: Element | undefined, _currentStep: DriveStep, { driver: tour }: HookOpts) => {
        const index = tutorialStepIndexRef.current;
        if (tutorialSteps[index].kind === 'navigation') return;
        const nextIndex = index + 1;
        if (nextIndex >= tutorialSteps.length) finishTour(tour);
        else goToTourStep(nextIndex, tour);
      },
      steps: tutorialSteps.map((step, index) => ({
        element: `[data-tour-target="${step.target}"]`,
        waitForElement: 1000,
        popover: {
          title: step.title,
          description: step.description,
          popoverClass: 'studyline-tour-popover',
          showButtons: step.kind === 'feature' ? ['next', 'close'] : ['close'],
          nextBtnText: 'Next',
          doneBtnText: index === tutorialSteps.length - 1 ? 'Finish' : undefined,
          closeBtnLabel: 'Skip',
        },
        onInteraction: (_element: Element | undefined, _currentStep: DriveStep, { event, region, driver: tour }: InteractionOpts) => {
          if (region !== 'element' || event.type !== 'click') return;
          if (step.kind === 'feature') {
            event.preventDefault();
            return false;
          }
          const nextIndex = index + 1;
          if (nextIndex < tutorialSteps.length) goToTourStep(nextIndex, tour);
          else finishTour(tour);
          return false;
        },
      })),
      onDestroyed: () => {
        if (tutorialDriver.current === activeTour) tutorialDriver.current = null;
        setTutorialStep(null);
      },
    });
    tutorialDriver.current = activeTour;
    tutorialStartTimer.current = window.setTimeout(() => {
      tutorialStartTimer.current = null;
      if (tutorialDriver.current === activeTour) activeTour.drive();
    }, 100);
  };
  const activeTasks = tasks.filter((task) => task.status !== 'done');
  const activeAccent = customAccent || appearanceThemes.find((theme) => theme.id === appearanceTheme)!.accent;
  const appearanceStyle = {
    '--user-accent': activeAccent,
    '--user-accent-dark': readableAccent(activeAccent),
    '--user-accent-on': contrastingInk(activeAccent),
    '--user-accent-text': readableAccent(activeAccent),
  } as CSSProperties;

  if (!authChecked) return <main className="auth-checking" aria-live="polite"><span className="spinner" /><p>Checking your study space…</p></main>;
  if (!authUser && !showAuth) return <PublicHome error={authError} busy={authBusy} onGetStarted={() => { setInitialAuthMode('register'); setShowAuth(true); }} onSignIn={() => { setInitialAuthMode('login'); setShowAuth(true); }} onDemo={() => void authenticate({ mode: 'login', handle: 'studyspace_demo', password: 'StudySpaceDemo2026!', rememberMe: false })} />;
  if (!authUser) return <AuthExperience error={authError} submitting={authBusy} initialMode={initialAuthMode} onBack={() => setShowAuth(false)} onAuthenticate={authenticate} />;

  return (
    <div
      className={`app-shell ${largeText ? 'access-large-text' : ''} ${highContrast ? 'access-high-contrast' : ''} ${dyslexiaFont ? 'access-dyslexia-font' : ''} ${tutorialStep !== null ? 'tutorial-active' : ''}`}
      data-theme={appearanceTheme}
      style={appearanceStyle}
    >
      <aside className="sidebar" aria-label="Main navigation">
        <button className="brand" type="button" onClick={handleHomeClick} aria-label="Studyline home">
          <span className="brand-mark"><Icon name="learn" size={22} /></span>
          <span className="brand-name">study<span>line</span></span>
        </button>

        <div className="nav-label">STUDY MENU</div>
        <nav className="nav-list">
          {screens.map((item) => (
            <button
              className={`nav-item ${screen === item.id ? 'active' : ''}`}
              data-tour-target={item.id !== 'today' ? `nav-${item.id}` : undefined}
              key={item.id}
              type="button"
              onClick={item.id === 'today' ? handleHomeClick : () => setScreen(item.id)}
              aria-label={item.label}
              aria-current={screen === item.id ? 'page' : undefined}
            >
              <Icon name={item.icon} size={19} />
              <span>{item.label}</span>
              {item.id === 'work' && activeTasks.length > 0 && <span className="nav-count">{activeTasks.length}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-spacer" />
        <details className="profile-menu">
          <summary className="sidebar-profile" aria-label={`Account menu for ${authUser.handle}`}>
            <div className="avatar" aria-hidden="true">{authUser.handle.slice(0, 1).toUpperCase()}</div>
            <div><strong>{authUser.handle}</strong></div>
            <span className="profile-dot" aria-hidden="true" />
          </summary>
          <div className="profile-menu-panel">
            <button className="button button-quiet button-small tutorial-launch" type="button" onClick={startTutorial}>Take a feature tour</button>
            <details className="display-settings">
              <summary data-tour-target="account-settings" className="button button-quiet button-small">Settings</summary>
              <div className="display-settings-panel">
                <label className="field appearance-theme-field"><span>Theme</span><select aria-label="Theme" value={appearanceTheme} onChange={(event) => setAppearanceTheme(event.target.value as AppearanceTheme)}>{appearanceThemes.map((theme) => <option value={theme.id} key={theme.id}>{theme.label}</option>)}</select></label>
                <div className="field appearance-accent-field"><span>Accent color</span><div className="appearance-accent-row"><input className="appearance-color-input" type="color" aria-label="Accent color" value={activeAccent} onChange={(event) => setCustomAccent(event.target.value.toLowerCase())} /><code>{activeAccent.toUpperCase()}</code><button className="text-action appearance-reset" type="button" onClick={() => setCustomAccent('')} disabled={!customAccent}>Reset</button></div></div>
                <hr className="appearance-divider" />
                <label className="display-option"><input type="checkbox" checked={largeText} onChange={(event) => setLargeText(event.target.checked)} /><span>Large text</span></label>
                <label className="display-option"><input type="checkbox" checked={highContrast} onChange={(event) => setHighContrast(event.target.checked)} /><span>High contrast</span></label>
                <label className="display-option"><input type="checkbox" checked={dyslexiaFont} onChange={(event) => setDyslexiaFont(event.target.checked)} /><span>Dyslexia-friendly font (OpenDyslexic)</span></label>
                <p>Appearance is saved in this browser. Reading preferences work differently for everyone; choose what feels comfortable.</p>
                <hr className="appearance-divider" />
                <section className="gemini-settings" aria-label="Gemini study coach settings">
                  <strong>Gemini study coach</strong>
                  <label className="field"><span>Gemini API key <em>(optional)</em></span><div className="gemini-key-control">
                    <input aria-label="Gemini API key" type={showGeminiApiKey ? 'text' : 'password'} autoComplete="off" maxLength={256} placeholder="Paste your API key" value={geminiApiKey} onChange={(event) => setGeminiApiKey(event.target.value)} />
                    <button className="text-action" type="button" aria-label={showGeminiApiKey ? 'Hide Gemini API key' : 'Show Gemini API key'} aria-pressed={showGeminiApiKey} onClick={() => setShowGeminiApiKey((visible) => !visible)}>{showGeminiApiKey ? 'Hide' : 'Show'}</button>
                  </div></label>
                  <p>Your key stays in this browser and is sent to the Studyline server only when you request a Gemini feature. Study-plan details or saved note excerpts and review topics are sent to Google Gemini. Without a key, the built-in helper is used.</p>
                  {geminiApiKey && <button className="text-action gemini-key-remove" type="button" onClick={() => { setGeminiApiKey(''); setShowGeminiApiKey(false); }}>Remove API key</button>}
                </section>
              </div>
            </details>
            <button className="button button-quiet button-small logout-button" type="button" onClick={() => void logout()} disabled={authBusy}>
              {authBusy ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        </details>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-copy" key={screen}>
            <p className="topbar-date">{new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())}</p>
            <h1>{page.title}</h1>
            <p className="topbar-subtitle">{page.subtitle}</p>
          </div>
          <div className="topbar-actions">
            {activeFocus && <button className="button button-soft button-small focus-running-link" type="button" onClick={() => setScreen('focus')}><Icon name="clock" size={15} />{formatTimer(Math.max(0, Math.floor((focusNow - Date.parse(activeFocus.startedAt)) / 1000)))}</button>}

          </div>
        </header>

        {error && <div className="alert alert-error" role="alert"><strong>Something needs attention.</strong><span>{error}</span><button type="button" className="text-button" onClick={() => void loadData()}>Try again</button></div>}
        {notice && <div className="alert alert-success" role="status"><Icon name="checkmark" size={18} /><span>{notice}</span><button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}>×</button></div>}

        {loading ? (
          <section className="loading-panel" aria-live="polite"><span className="spinner" /><p>Getting your study space ready…</p></section>
        ) : (
          <div className="page-content" key={screen}>
            {screen === 'today' && (
              <TodayScreen
                subjects={subjects}
                tasks={tasks}
                attempts={attempts}
                availableMinutes={studyMinutes}
                onAvailableMinutes={setStudyMinutes}
                selectedSubject={planSubject}
                onSelectedSubject={setPlanSubject}
                plan={plan}
                planLoading={planLoading}
                geminiEnabled={Boolean(geminiApiKey.trim())}
                onRequestPlan={() => void requestStudyPlan()}
                onOpenLearn={(subjectId) => { setLearnSubject(subjectId); setScreen('learn'); }}
                onGoToWork={() => setScreen('work')}
                onGoToSubjects={() => setScreen('subjects')}
                onToggleTask={(task) => { void updateTask(task); }}
              />
            )}
            {screen === 'subjects' && <SubjectsScreen subjects={subjects} tasks={tasks} onCreate={createSubject} onOpenWork={(id) => { setFilterSubject(id); setScreen('work'); }} />}
            {screen === 'work' && <WorkScreen subjects={subjects} tasks={tasks} coachingSessions={coachingSessions} schoolSessions={schoolSessions} filterSubject={filterSubject} onFilterSubject={setFilterSubject} onCreate={createTask} onCreateCoaching={createCoachingSession} onSaveSchoolSchedule={saveSchoolSchedule} onDeleteCoaching={deleteCoachingSession} onToggle={updateTask} />}
            {screen === 'learn' && <LearnScreen subjects={subjects} notes={notes} attempts={attempts} selectedSubject={learnSubject} geminiApiKey={geminiApiKey} onSelectedSubject={setLearnSubject} onCreateNote={createNote} onSaveAttempt={saveAttempt} onRequestPractice={requestPracticeFocus} onPracticeFromNotes={requestPracticeFromNotes} onTeachBack={(input) => api.teachBack({ ...input, geminiApiKey })} onExplainNote={(input) => api.explainNote({ ...input, geminiApiKey })} onRequestStudyPlan={requestStudyPlan} />}
            {screen === 'focus' && <FocusScreen subjects={subjects} tasks={tasks} sessions={focusSessions} activeFocus={activeFocus} elapsedSeconds={activeFocus ? Math.max(0, Math.floor((focusNow - Date.parse(activeFocus.startedAt)) / 1000)) : 0} onStart={startFocusSession} onFinish={() => void finishFocusSession()} onDiscard={discardFocusSession} />}
            {screen === 'progress' && <ProgressScreen progress={progress} attempts={attempts} subjects={subjects} grades={grades} focusSessions={focusSessions} onCreateGrade={createGrade} onDeleteGrade={deleteGrade} onGetGradeSummary={getGradeSummary} />}
          </div>
        )}

        <footer className="page-footer"><span>A notebook for the work in front of you.</span><span>Use class notes and your own judgment as the source of truth.</span></footer>
      </main>
      {marginNoteOpen && <div className="margin-note-toast" role="status" aria-live="polite">
        <span className="margin-note-label">FOUND IN THE MARGIN</span>
        <p>Take a breath, get a drink, then come back to one question.</p>
        <button type="button" aria-label="Dismiss margin note" onClick={() => setMarginNoteOpen(false)}>×</button>
      </div>}
    </div>
  );
}

function TodayScreen({
  subjects, tasks, attempts, availableMinutes, onAvailableMinutes, selectedSubject,
  onSelectedSubject, plan, planLoading, geminiEnabled, onRequestPlan, onOpenLearn, onGoToWork, onGoToSubjects, onToggleTask,
}: {
  subjects: Subject[]; tasks: Task[]; attempts: QuizAttempt[]; availableMinutes: number;
  onAvailableMinutes: (minutes: number) => void; selectedSubject: string; onSelectedSubject: (id: string) => void;
  plan: StudyPlan | null; planLoading: boolean; geminiEnabled: boolean; onRequestPlan: () => void;
  onOpenLearn: (subjectId: string) => void; onGoToWork: () => void; onGoToSubjects: () => void; onToggleTask: (task: Task) => void;
}) {
  const nextTasks = tasks.filter((task) => task.status !== 'done').slice(0, 2);
  const upcomingExams = subjects.map((subject) => ({ subject, daysLeft: daysUntilDate(subject.examDate) }))
    .filter((item): item is { subject: Subject; daysLeft: number } => item.daysLeft !== null)
    .sort((a, b) => a.daysLeft - b.daysLeft)
    .slice(0, 3)
    .map((item) => ({
      ...item,
      openTasks: tasks.filter((task) => task.subjectId === item.subject.id && task.status !== 'done').length,
      latestQuiz: attempts.filter((attempt) => attempt.subjectId === item.subject.id)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0] ?? null,
    }));

  return (
    <>
      {subjects.length === 0 && (
        <section className="quick-start-strip today-onboarding" aria-label="How to get started">
          <span className="quick-start-number">START HERE</span>
          <div className="quick-start-copy"><strong>Just getting set up?</strong><p>Add a subject and one piece of work. Notes and quizzes can come later.</p></div>
          <button className="text-action" type="button" onClick={onGoToSubjects}>Add a subject <Icon name="arrow" size={15} /></button>
        </section>
      )}

      {upcomingExams.length > 0 && <section className="panel exam-countdown-panel" aria-label="Upcoming exams">
        <div className="section-heading"><div><p className="panel-kicker">EXAM COUNTDOWN</p><h2>Coming up</h2></div></div>
        <div className="exam-countdown-list">{upcomingExams.map(({ subject, daysLeft, openTasks, latestQuiz }) => <article className="exam-countdown-item" key={subject.id}>
          <span className="exam-countdown-icon"><Icon name="calendar" size={18} /></span>
          <div className="exam-countdown-copy"><strong>{subject.name}</strong><span>{formatDate(subject.examDate, { weekday: 'short', month: 'short', day: 'numeric' })}</span><small>{openTasks} open {openTasks === 1 ? 'task' : 'tasks'} · {latestQuiz ? `latest quiz ${Math.round((latestQuiz.score / Math.max(1, latestQuiz.totalQuestions)) * 100)}%` : 'no quiz yet'}</small></div>
          <b>{daysLeft === 0 ? 'Today' : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`}</b>
          <button className="text-action" type="button" onClick={() => onOpenLearn(subject.id)}>Review <Icon name="arrow" size={14} /></button>
        </article>)}</div>
      </section>}
      <div className="today-focus-stack">
        <section data-tour-target="today-tasks" className="panel tasks-panel">
          <div className="section-heading"><h2>Up next</h2><button type="button" className="text-action" onClick={onGoToWork}>View all work <Icon name="arrow" size={15} /></button></div>
          {nextTasks.length === 0 ? <EmptyState title="You’re all caught up" copy="Add a task when there is something you want to remember." /> : <div className="task-list">{nextTasks.map((task) => <TaskRow key={task.id} task={task} onToggle={() => onToggleTask(task)} compact />)}</div>}
        </section>

        {subjects.length > 0 && <section className="panel study-helper-panel">
          <div className="panel-heading">
            <div className="assistant-mark"><Icon name="arrow" size={21} /></div>
            <div><div className="panel-kicker">{geminiEnabled ? 'STUDY HELPER · GEMINI + RULES' : 'STUDY HELPER · RULE-BASED'}</div><h2>Need a place to start?</h2></div>
          </div>
          <p className="panel-description">I’ll combine deadlines, saved schedule conflicts, and recent quiz results to suggest a next step—and a review topic when one needs attention.</p>
          <div className="planner-controls">
            <label className="field compact-field"><span>Available time</span><select value={availableMinutes} onChange={(event) => onAvailableMinutes(Number(event.target.value))}><option value={15}>15 minutes</option><option value={25}>25 minutes</option><option value={45}>45 minutes</option><option value={60}>1 hour</option></select></label>
            <label className="field compact-field"><span>Subject <em>(optional)</em></span><select value={selectedSubject} onChange={(event) => onSelectedSubject(event.target.value)}><option value="">Any subject</option>{subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}</select></label>
            <button data-tour-target="today-plan" className="button button-primary planner-button" type="button" onClick={onRequestPlan} disabled={planLoading}>
              {planLoading ? <><span className="button-spinner" /> Checking your list…</> : <><Icon name="arrow" size={17} /> Find a next step</>}
            </button>
          </div>
          {plan && <div className={`recommendation ${plan.kind === 'empty' ? 'recommendation-empty' : ''}`} aria-live="polite">
            <div className="recommendation-title"><span className="recommendation-icon"><Icon name={plan.kind === 'empty' ? 'learn' : 'arrow'} size={18} /></span><div><strong>{plan.kind === 'recommendation' ? plan.task?.title : 'A fresh start'}</strong><span>{plan.kind === 'recommendation' ? `${plan.task?.subjectName} · about ${plan.suggestedMinutes} min` : plan.message}</span></div></div>
            {plan.aiGuidance && <p className="gemini-guidance"><strong>Gemini coach:</strong> {plan.aiGuidance}</p>}
            {plan.aiNotice && <p className="gemini-notice" role="status">{plan.aiNotice}</p>}
            {plan.kind === 'recommendation' && <>
              <ul className="reason-list">{plan.rationale.map((reason) => <li key={reason}>{reason}</li>)}</ul>
              {(plan.planItems?.length ?? 0) > 1 && <div className="tonight-plan"><strong>Session plan · {plan.totalPlannedMinutes ?? plan.suggestedMinutes} minutes</strong><ol>{plan.planItems!.map((item, index) => <li key={item.task.id}><span><b>{index + 1}. {item.task.title}</b><small>{item.task.subjectName}</small></span><em>{item.minutes} min</em></li>)}</ol></div>}
              {plan.practiceTopic && <p className="planner-practice-link">Practice focus from your latest quiz: <strong>{plan.practiceTopic}</strong></p>}
              {plan.task && <button className="text-action" type="button" onClick={() => onOpenLearn(plan.task!.subjectId)}>{plan.practiceTopic ? `Practice ${plan.practiceTopic}` : 'Open learning space'} <Icon name="arrow" size={15} /></button>}
            </>}
            <p className="planner-disclaimer">{plan.disclaimer}</p>
          </div>}
        </section>}

      </div>
    </>
  );
}

function StatCard({ label, value, detail, icon, tone }: { label: string; value: string; detail: string; icon: 'check' | 'chart' | 'learn' | 'clock'; tone: string }) {
  return <article className="stat-card"><span className={`stat-icon ${tone}`}><Icon name={icon} size={19} /></span><div className="stat-copy"><span>{label}</span><strong>{value}</strong><small>{detail}</small></div></article>;
}

function SubjectsScreen({ subjects, tasks, onCreate, onOpenWork }: { subjects: Subject[]; tasks: Task[]; onCreate: (input: { name: string; color: string; examDate?: string | null; weeklyGoalMinutes?: number }) => Promise<void>; onOpenWork: (id: string) => void }) {
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const availableSubjects = caieOLevelSubjects.filter((option) => (
    !subjects.some((subject) => subject.name.toLocaleLowerCase() === option.name.toLocaleLowerCase())
  ));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const color = String(data.get('color') || '#35614d');
    const examDate = String(data.get('examDate') || '');
    const weeklyGoalInput = String(data.get('weeklyGoalMinutes') || '0');
    const weeklyGoalMinutes = Number(weeklyGoalInput);
    if (!name) { setFormError('Choose a CAIE O Level subject first.'); return; }
    if (!Number.isInteger(weeklyGoalMinutes) || weeklyGoalMinutes < 0 || weeklyGoalMinutes > 2400) { setFormError('Weekly study goal must be from 0 to 2,400 minutes.'); return; }
    setSaving(true);
    setFormError('');
    try {
      await onCreate({ name, color, examDate: examDate || null, weeklyGoalMinutes });
      form.reset();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not add that subject.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <section className="page-intro"><div><p className="eyebrow">SUBJECT INDEX</p><h2>One page for each class.</h2><p className="muted-copy">Add the classes you’re taking. Keep their work and notes close at hand.</p></div><div className="intro-art"><Icon name="book" size={35} /></div></section>
      <section className="panel form-panel">
        <div className="section-heading"><div><p className="panel-kicker">QUICK SETUP</p><h2>Add a subject</h2></div></div>
        <form className="inline-form subject-form" onSubmit={(event) => void submit(event)}>
          <label className="field"><span>CAIE O Level subject</span><select name="name" aria-label="CAIE O Level subject" defaultValue="" required disabled={saving || availableSubjects.length === 0}>
            <option value="" disabled>Choose a subject</option>
            {availableSubjects.map((subject) => <option value={subject.name} key={subject.code}>{subject.name} · {subject.code}</option>)}
          </select></label>
          <label className="field"><span>Next exam <em>(optional)</em></span><input name="examDate" type="date" disabled={saving} /></label>
          <label className="field"><span>Weekly study goal <em>(minutes, optional)</em></span><input name="weeklyGoalMinutes" type="number" min={0} max={2400} step={15} defaultValue={0} disabled={saving} /></label>
          <label className="field color-field"><span>Choose a color</span><input name="color" type="color" defaultValue="#35614d" aria-label="Subject color" /></label>
          <button data-tour-target="subjects-add" className="button button-primary" type="submit" disabled={saving || availableSubjects.length === 0}><Icon name="plus" size={17} />{saving ? 'Adding…' : 'Add subject'}</button>
        </form>
        <p className="form-hint">Choose only a Cambridge O Level subject; the syllabus code is shown for clarity. IGCSE and other qualifications are not included.</p>
        {availableSubjects.length === 0 && <p className="form-hint">Every subject in the CAIE O Level list is already in your workspace.</p>}
        {formError && <p className="form-error" role="alert">{formError}</p>}
      </section>
      <section data-tour-target="subjects-list" className="subject-grid" aria-label="Your subjects">
        {subjects.length === 0 ? <div className="panel empty-grid"><EmptyState title="Your subjects will live here" copy="Add your first subject above to start connecting your study work." /></div> : subjects.map((subject) => {
          const subjectTasks = tasks.filter((task) => task.subjectId === subject.id);
          const openCount = subjectTasks.filter((task) => task.status !== 'done').length;
          const doneCount = subjectTasks.length - openCount;
          return <article className="subject-card" key={subject.id} style={{ '--subject-color': subject.color } as CSSProperties}>
            <div className="subject-card-top"><span className="subject-card-symbol"><Icon name="book" size={21} /></span><span className="subject-card-dot" /></div>
            <h3>{subject.name}</h3>
            {subject.examDate && <p className="subject-exam"><Icon name="calendar" size={15} /> Next exam {formatDate(subject.examDate, { month: 'short', day: 'numeric' })}</p>}
            <div className="subject-progress-label"><span>{doneCount} of {subjectTasks.length} work items done</span><strong>{subjectTasks.length ? Math.round((doneCount / subjectTasks.length) * 100) : 0}%</strong></div>
            <div className="progress-track"><span style={{ width: `${subjectTasks.length ? Math.round((doneCount / subjectTasks.length) * 100) : 0}%` }} /></div>
            <div className="subject-card-bottom"><span>{openCount} open {openCount === 1 ? 'task' : 'tasks'}</span><button type="button" onClick={() => onOpenWork(subject.id)} aria-label={`View ${subject.name} tasks`}><Icon name="arrow" size={18} /></button></div>
          </article>;
        })}
      </section>
    </>
  );
}

function WorkScreen({ subjects, tasks, coachingSessions, schoolSessions, filterSubject, onFilterSubject, onCreate, onCreateCoaching, onSaveSchoolSchedule, onDeleteCoaching, onToggle }: {
  subjects: Subject[]; tasks: Task[]; coachingSessions: CoachingSession[]; schoolSessions: SchoolSession[]; filterSubject: string; onFilterSubject: (value: string) => void;
  onCreate: (input: { subjectId: string; title: string; type: TaskType; dueAt?: string | null; plannedDate?: string | null; plannedStartTime?: string | null; priority: TaskPriority; estimatedMinutes: number }) => Promise<void>;
  onCreateCoaching: (input: Omit<CoachingSession, 'id' | 'subjectName'>) => Promise<void>;
  onSaveSchoolSchedule: (input: { daysOfWeek: number[]; startTime?: string; endTime?: string }) => Promise<void>;
  onDeleteCoaching: (session: CoachingSession) => Promise<void>;
  onToggle: (task: Task) => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [coachingSaving, setCoachingSaving] = useState(false);
  const [schoolSaving, setSchoolSaving] = useState(false);
  const [deletingCoachingId, setDeletingCoachingId] = useState('');
  const [formError, setFormError] = useState('');
  const [coachingFormError, setCoachingFormError] = useState('');
  const [schoolFormError, setSchoolFormError] = useState('');
  const [schoolDays, setSchoolDays] = useState<number[]>(() => schoolSessions.map((session) => session.dayOfWeek));
  const [schoolStartTime] = useState('07:00');
  const [schoolEndTime, setSchoolEndTime] = useState(() => schoolSessions[0]?.endTime ?? '');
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
      setFormError('Choose both a study date and start time to check for school or coaching conflicts.');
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

  async function submitSchoolSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const daysOfWeek = [...schoolDays].sort((left, right) => left - right);
    if (daysOfWeek.length > 0 && (!schoolStartTime || !schoolEndTime)) {
      setSchoolFormError('Choose both school start and end times.');
      return;
    }
    if (daysOfWeek.length > 0 && schoolEndTime <= schoolStartTime) {
      setSchoolFormError('School end time must be after its start time.');
      return;
    }
    setSchoolSaving(true);
    setSchoolFormError('');
    try {
      await onSaveSchoolSchedule({
        daysOfWeek,
        ...(daysOfWeek.length > 0 ? { startTime: schoolStartTime, endTime: schoolEndTime } : {}),
      });
    } catch (error) {
      setSchoolFormError(error instanceof Error ? error.message : 'Could not save your school schedule.');
    } finally {
      setSchoolSaving(false);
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
            <label className="field"><span>Start time <em>(optional)</em></span><input name="plannedStartTime" type="time" step={60} aria-describedby="planned-slot-help" /></label>
            <button data-tour-target="work-add" className="button button-primary add-task-button" type="submit" disabled={saving || !subjects.length}><Icon name="plus" size={17} />{saving ? 'Adding…' : 'Add to my work'}</button>
          </div>
          <p className="form-hint" id="planned-slot-help">Add your school end time and recurring lessons in Coaching times. School warnings check only whether a planned task ends between 7:00 AM and school end; plans are still saved.</p>
        </form>
        {formError && <p className="form-error" role="alert">{formError}</p>}
      </section>
      <section data-tour-target="work-coaching" className="panel coaching-panel">
        <div className="section-heading"><div><p className="panel-kicker">WEEKLY SCHEDULE</p><h2>Coaching times</h2></div><span className="section-count">{coachingSessions.length}</span></div>
        <p className="coaching-description">Add recurring weekly lessons or coaching. Study plans that overlap these times will be flagged, not blocked.</p>
        <form className="coaching-form" onSubmit={(event) => void submitCoaching(event)}>
          <div className="coaching-form-grid">
            <label className="field"><span>Session name</span><input name="coachingTitle" placeholder="e.g. Math coaching" maxLength={80} required /></label>
            <label className="field"><span>Subject <em>(optional)</em></span><select name="coachingSubjectId" defaultValue=""><option value="">No subject</option>{subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}</select></label>
            <label className="field"><span>Day</span><select name="dayOfWeek" defaultValue="" required><option value="" disabled>Choose a day</option>{['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((day, index) => <option value={index} key={day}>{day}</option>)}</select></label>
            <label className="field"><span>Starts</span><input name="startTime" type="time" step={60} required /></label>
            <label className="field"><span>Ends</span><input name="endTime" type="time" step={60} required /></label>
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
      <section data-tour-target="work-school" className="panel school-panel">
        <div className="section-heading"><div><p className="panel-kicker">SCHOOL WEEK</p><h2>School times</h2></div><span className="section-count">{schoolSessions.length}</span></div>
        <p className="school-description">Choose your school days and the time school ends. Warnings are based only on when a planned task ends. Only Sunday through Thursday can be selected.</p>
        <form className="school-form" onSubmit={(event) => void submitSchoolSchedule(event)}>
          <div className="school-form-grid">
            <fieldset className="school-day-fieldset">
              <legend>Days you attend</legend>
              <div className="school-day-options">
                {schoolWeekdays.map(({ dayOfWeek, label }) => {
                  const checked = schoolDays.includes(dayOfWeek);
                  return <label className={`school-day-choice${checked ? ' selected' : ''}`} key={dayOfWeek}>
                    <input
                      type="checkbox"
                      name="schoolDays"
                      value={dayOfWeek}
                      aria-label={label}
                      checked={checked}
                      onChange={() => setSchoolDays((current) => checked
                        ? current.filter((day) => day !== dayOfWeek)
                        : [...current, dayOfWeek].sort((left, right) => left - right))}
                    />
                    <span>{label}</span>
                  </label>;
                })}
              </div>
            </fieldset>
            <label className="field"><span>School ends</span><input type="time" step={60} value={schoolEndTime} onChange={(event) => setSchoolEndTime(event.target.value)} required={schoolDays.length > 0} /></label>
            <button className="button button-primary" type="submit" disabled={schoolSaving || (schoolDays.length === 0 && schoolSessions.length === 0)}>
              <Icon name="plus" size={17} />{schoolSaving ? 'Saving…' : schoolDays.length === 0 && schoolSessions.length > 0 ? 'Clear school times' : 'Save school times'}
            </button>
          </div>
        </form>
        {schoolFormError && <p className="form-error" role="alert">{schoolFormError}</p>}
        <div className="coaching-list school-list">
          {schoolSessions.length === 0 ? <p className="coaching-empty">No school times saved yet. Choose the days you attend and add your usual school hours.</p> : schoolSessions.map((session) => (
            <div className="coaching-row school-row" key={session.id}>
              <span className="coaching-row-icon"><Icon name="calendar" size={17} /></span>
              <div className="coaching-row-copy"><strong>{schoolWeekdays.find(({ dayOfWeek }) => dayOfWeek === session.dayOfWeek)?.label ?? weekdayLabel(session.dayOfWeek)}</strong><span>Ends {formatTime(session.endTime)}</span></div>
            </div>
          ))}
        </div>
      </section>
      <section data-tour-target="work-list" className="panel tasks-panel work-list-panel">
        <div className="section-heading work-list-heading"><div><p className="panel-kicker">YOUR WORK</p><h2>{filterSubject === 'all' ? 'All tasks' : subjects.find((subject) => subject.id === filterSubject)?.name || 'Subject tasks'}</h2></div>
          <label className="field filter-field"><span className="sr-only">Filter by subject</span><select aria-label="Filter tasks by subject" value={filterSubject} onChange={(event) => onFilterSubject(event.target.value)}><option value="all">All subjects</option>{subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}</select></label>
        </div>
        {visibleTasks.length === 0 ? <EmptyState title="Nothing on this list yet" copy="Add a task above when you want to make space for it." /> : <div className="task-list">{visibleTasks.map((task) => <TaskRow key={task.id} task={task} onToggle={() => onToggle(task)} />)}</div>}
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
            <button data-tour-target="focus-start" className="button button-primary full-button" type="button" onClick={start}><Icon name="clock" size={17} />Start focus timer</button>
            <p className="focus-help">The timer keeps running as you move around the app. Your time is only recorded if you finish and save it.</p>
          </div>}
        </section>
        <section data-tour-target="focus-history" className="panel focus-history-panel"><div className="section-heading"><div><p className="panel-kicker">RECENT SESSIONS</p><h2>Time you’ve logged</h2></div><span className="section-count">{sessions.length}</span></div>
          {sessions.length === 0 ? <EmptyState title="No focus time yet" copy="Start a session and save it to build your seven-day study chart." /> : <div className="focus-history-list">{sessions.slice(0, 5).map((session) => <article className="focus-history-row" key={session.id}><span className="focus-history-icon"><Icon name="clock" size={16} /></span><div><strong>{session.taskTitle || session.subjectName || 'Independent study'}</strong><span>{formatDate(session.startedAt, { weekday: 'short', month: 'short', day: 'numeric' })} · {formatTimestampTime(session.startedAt)}</span></div><b>{formatDuration(session.minutesStudied)}</b></article>)}</div>}
        </section>
      </div>
    </>
  );
}

function TaskRow({ task, onToggle, compact = false }: { task: Task; onToggle: () => void; compact?: boolean }) {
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
        {(task.schoolConflicts?.length ?? 0) > 0 && <p className="coaching-warning school-warning" role="note"><Icon name="calendar" size={14} /><span>Overlaps {task.schoolConflicts?.map((session) => `school hours (${weekdayLabel(session.dayOfWeek)}, ends ${formatTime(session.endTime)})`).join('; ')}. This plan is saved; consider another time.</span></p>}
      </div>
      <div className={`task-due ${dueLabel(task.dueAt) === 'Overdue' ? 'due-overdue' : ''}`}><span>{dueLabel(task.dueAt)}</span>{task.dueAt && <small>{formatDate(task.dueAt, { weekday: 'short', month: 'short', day: 'numeric' })}</small>}</div>
    </article>
  );
}

interface QuizQuestion { topic: string; prompt: string; options: string[]; answer: string; explanation: string }

const reviewedQuizzes: Record<string, QuizQuestion[]> = {
  'Mathematics (Syllabus D)': [
    { topic: 'Two-step equations', prompt: 'Solve: 2x + 4 = 12', options: ['x = 2', 'x = 4', 'x = 8'], answer: 'x = 4', explanation: 'Subtract 4 from both sides to get 2x = 8, then divide by 2.' },
    { topic: 'Fractions', prompt: 'Which fraction is equal to one half?', options: ['2/4', '2/3', '1/3'], answer: '2/4', explanation: 'Two fourths simplifies to one half when the numerator and denominator are divided by 2.' },
  ],
  Biology: [
    { topic: 'Cell parts', prompt: 'Which cell part controls what enters and leaves the cell?', options: ['Cell membrane', 'Cell wall', 'Chloroplast'], answer: 'Cell membrane', explanation: 'The cell membrane regulates what moves into and out of the cell.' },
    { topic: 'Photosynthesis', prompt: 'Which plant-cell structures capture light for photosynthesis?', options: ['Chloroplasts', 'Ribosomes', 'Vacuoles'], answer: 'Chloroplasts', explanation: 'Chloroplasts contain chlorophyll, which absorbs light energy for photosynthesis.' },
  ],
};

const hardReviewedQuizzes: Record<string, QuizQuestion[]> = {
  'Mathematics (Syllabus D)': [
    { topic: 'Two-step equations', prompt: 'Solve: 3(2x − 1) = 21', options: ['x = 3', 'x = 4', 'x = 12'], answer: 'x = 4', explanation: 'Expand to 6x − 3 = 21, add 3 to get 6x = 24, then divide by 6.' },
    { topic: 'Fractions', prompt: 'Calculate 3/4 + 5/6.', options: ['19/12', '8/10', '11/12'], answer: '19/12', explanation: 'Use denominator 12: 3/4 = 9/12 and 5/6 = 10/12, so the sum is 19/12 (1 7/12).' },
  ],
  Biology: [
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

function LearnScreen({ subjects, notes, attempts, selectedSubject, geminiApiKey, onSelectedSubject, onCreateNote, onSaveAttempt, onRequestPractice, onPracticeFromNotes, onTeachBack, onExplainNote, onRequestStudyPlan }: {
  subjects: Subject[]; notes: Note[]; attempts: QuizAttempt[]; selectedSubject: string; geminiApiKey: string; onSelectedSubject: (id: string) => void;
  onCreateNote: (input: { subjectId: string; title: string; body: string; tags?: string }) => Promise<void>;
  onSaveAttempt: (input: { subjectId: string; topic: string; score: number; totalQuestions: number; missedTopics: string }) => Promise<void>;
  onRequestPractice: (input: { subjectId: string; topic?: string }) => Promise<PracticeFocus>;
  onPracticeFromNotes: (subjectId: string) => Promise<GeneratedPracticeSet>;
  onTeachBack: (input: { subjectId: string; noteTitle: string; response: string }) => Promise<TeachBackFeedback>;
  onExplainNote: (input: { subjectId: string; noteId: string }) => Promise<NoteExplanation>;
  onRequestStudyPlan: () => Promise<void>;
}) {
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [quizResult, setQuizResult] = useState<{ score: number; total: number; timedOut: boolean } | null>(null);
  const [quizError, setQuizError] = useState('');
  const [quizSaving, setQuizSaving] = useState(false);
  const [teachBackText, setTeachBackText] = useState('');
  const [teachBackNoteTitle, setTeachBackNoteTitle] = useState('');
  const [explanation, setExplanation] = useState<NoteExplanation | null>(null);
  const [explanationNoteId, setExplanationNoteId] = useState('');
  const [explanationLoading, setExplanationLoading] = useState(false);
  const [explanationError, setExplanationError] = useState('');
  const [teachBackLoading, setTeachBackLoading] = useState(false);
  const [teachBackError, setTeachBackError] = useState('');
  const [teachBackFeedback, setTeachBackFeedback] = useState<TeachBackFeedback | null>(null);
  const [practiceLoading, setPracticeLoading] = useState(false);
  const [practiceTopic, setPracticeTopic] = useState('');
  const [practiceFocus, setPracticeFocus] = useState<PracticeFocus | null>(null);
  const [practiceSource, setPracticeSource] = useState<'reviewed' | 'gemini-notes'>('reviewed');
  const [generatedNoteTitles, setGeneratedNoteTitles] = useState<string[]>([]);
  const [lockedQuestions, setLockedQuestions] = useState<QuizQuestion[] | null>(null);
  const [hardMode, setHardMode] = useState(false);
  const [hardStarted, setHardStarted] = useState(false);
  const [hardDeadline, setHardDeadline] = useState<number | null>(null);
  const [timeExpired, setTimeExpired] = useState(false);
  const [quizClockNow, setQuizClockNow] = useState(Date.now());
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteError, setNoteError] = useState('');
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [flashcardMode, setFlashcardMode] = useState(false);
  const [flashcardIndex, setFlashcardIndex] = useState(0);
  const [flashcardFlipped, setFlashcardFlipped] = useState(false);
  const [flashcardRatings, setFlashcardRatings] = useState<Record<string, 'review' | 'known'>>({});
  const selected = subjects.find((subject) => subject.id === selectedSubject);
  const currentNotes = notes.filter((note) => note.subjectId === selectedSubject);
  const questionBank = selected ? (hardMode ? hardReviewedQuizzes : reviewedQuizzes)[selected.name] || [] : [];
  const questions = lockedQuestions ?? [];
  const recentAttempts = attempts.filter((attempt) => attempt.subjectId === selectedSubject).slice(0, 3);
  const currentFlashcard = currentNotes[flashcardIndex] ?? currentNotes[0];
  const ratedFlashcards = currentNotes.filter((note) => flashcardRatings[note.id]).length;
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
    setPracticeSource('reviewed');
    setGeneratedNoteTitles([]);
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
      setPracticeSource('reviewed');
      setGeneratedNoteTitles([]);
      setPracticeFocus(selection);
      setLockedQuestions(selectedQuestions);
      setAnswers({});
      setQuizResult(null);
      setHardStarted(false);
      setHardDeadline(null);
      setTimeExpired(false);
      if (selectedQuestions.length === 0) {
        const topics = [...new Set(questionBank.map((question) => question.topic))].join(', ');
        setQuizError(`No team-checked ${hardMode ? 'hard-mode ' : ''}questions match “${selection.focusTopic}”. Try one of these topics: ${topics || 'Mathematics or Biology'}.`);
      }
    } catch (error) {
      setQuizError(error instanceof Error ? error.message : 'Could not choose a practice focus.');
    } finally {
      setPracticeLoading(false);
    }
  }

  async function buildPracticeFromNotes() {
    if (!selected || !geminiApiKey.trim() || currentNotes.length === 0 || hardMode) return;
    setPracticeLoading(true);
    setQuizError('');
    try {
      const generated = await onPracticeFromNotes(selected.id);
      setPracticeSource('gemini-notes');
      setGeneratedNoteTitles(generated.noteTitles);
      setPracticeTopic(generated.reviewTopic || generated.questions[0]?.topic || '');
      setPracticeFocus(null);
      setLockedQuestions(generated.questions);
      setAnswers({});
      setQuizResult(null);
      setHardStarted(false);
      setHardDeadline(null);
      setTimeExpired(false);
    } catch (error) {
      const note = currentNotes[0];
      if (note) {
        try {
          const fallback = await onExplainNote({ subjectId: selected.id, noteId: note.id });
          setExplanation(fallback);
          setExplanationNoteId(note.id);
          setExplanationError('');
          setQuizError(`Could not generate the quiz (${error instanceof Error ? error.message : 'request failed'}). Showing an explanation of “${note.title}” instead.`);
        } catch (fallbackError) {
          setQuizError(`${error instanceof Error ? error.message : 'Could not generate questions from your notes.'} The note-explanation fallback also failed: ${fallbackError instanceof Error ? fallbackError.message : 'try again later.'}`);
        }
      } else {
        setQuizError(error instanceof Error ? error.message : 'Could not generate questions from your notes.');
      }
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

  async function explainNote(note: Note) {
    if (!selected) return;
    setExplanationLoading(true); setExplanationError(''); setExplanation(null); setExplanationNoteId(note.id);
    try { setExplanation(await onExplainNote({ subjectId: selected.id, noteId: note.id })); }
    catch (error) { setExplanationError(error instanceof Error ? error.message : 'Could not explain this note. Try again.'); }
    finally { setExplanationLoading(false); }
  }

  async function submitTeachBack(note: Note) {
    if (!selected || !teachBackText.trim()) return;
    setTeachBackLoading(true); setTeachBackError(''); setTeachBackFeedback(null);
    try {
      setTeachBackFeedback(await onTeachBack({ subjectId: selected.id, noteTitle: note.title, response: teachBackText.trim() }));
    } catch (error) {
      setTeachBackError(error instanceof Error ? error.message : 'Could not get feedback. Try again.');
    } finally { setTeachBackLoading(false); }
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
      <section className="page-intro learn-intro"><div><p className="eyebrow">THE REVIEW DESK</p><h2>Keep notes beside a short check.</h2><p className="muted-copy">Choose a subject, revisit a note, then practise with checked sample questions.</p></div><div className="intro-art intro-art-mint"><Icon name="learn" size={35} /></div></section>
      <div className="learn-toolbar"><label className="field learn-subject-select"><span>Choose a subject</span><select value={selectedSubject} onChange={(event) => { onSelectedSubject(event.target.value); setPracticeTopic(''); resetPractice(); setFlashcardIndex(0); setFlashcardFlipped(false); setFlashcardRatings({}); }} disabled={!subjects.length || practiceLoading || hardControlsLocked}><option value="" disabled>Select a subject</option>{subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}</select></label>
        {selected && <span className="subject-chip"><span className="subject-color" style={{ backgroundColor: selected.color }} />{selected.name}</span>}
      </div>
      {!selected ? <div className="panel empty-grid"><EmptyState title="Add a subject to begin" copy="Once you have a subject, you can keep notes and learning activities together." /></div> : (
        <div className="learning-grid">
          <section className="panel notes-panel">
            <div className="section-heading"><div><p className="panel-kicker">REVIEW MATERIAL</p><h2>{flashcardMode ? `Flashcards for ${selected.name}` : `Notes for ${selected.name}`}</h2></div><div className="note-panel-actions">
              <button data-tour-target="learn-flashcards" className="button button-soft button-small" type="button" onClick={() => { setFlashcardMode((mode) => !mode); setFlashcardFlipped(false); }} disabled={!currentNotes.length}>{flashcardMode ? 'Read notes' : `Study flashcards (${currentNotes.length})`}</button>
              {!flashcardMode && <button data-tour-target="learn-add-note" className="button button-soft button-small" type="button" onClick={() => setShowNoteForm((value) => !value)}><Icon name="plus" size={15} /> Add note</button>}
            </div></div>
            {showNoteForm && !flashcardMode && <form className="note-form" onSubmit={(event) => void submitNote(event)}>
              <label className="field"><span>Note title</span><input name="title" maxLength={100} placeholder="e.g. Key ideas from chapter 2" required /></label>
              <label className="field"><span>Study note</span><textarea name="body" rows={5} maxLength={12000} placeholder="Write or paste a short note to review…" required /></label>
              {noteError && <p className="form-error" role="alert">{noteError}</p>}
              <div className="note-form-actions"><button className="button button-primary button-small" type="submit" disabled={noteSaving}>{noteSaving ? 'Saving…' : 'Save note'}</button><button className="button button-quiet button-small" type="button" onClick={() => { setShowNoteForm(false); setNoteError(''); }}>Cancel</button></div>
            </form>}
            {flashcardMode && currentFlashcard ? <div className="flashcard-review">
              <p className="flashcard-position" aria-live="polite">Card {flashcardIndex + 1} of {currentNotes.length} · {ratedFlashcards} reviewed this session</p>
              <button className={`flashcard-card ${flashcardFlipped ? 'is-flipped' : ''}`} type="button" aria-expanded={flashcardFlipped} onClick={() => setFlashcardFlipped((flipped) => !flipped)}>
                <span>{flashcardFlipped ? 'ANSWER' : 'RECALL PROMPT'}</span>
                <strong>{flashcardFlipped ? currentFlashcard.title : `What do you remember about ${currentFlashcard.title}?`}</strong>
                {flashcardFlipped ? <p>{currentFlashcard.body}</p> : <small>Think of your answer, then reveal the note.</small>}
              </button>
              <div className="flashcard-actions">
                <button className="button button-quiet button-small" type="button" onClick={() => setFlashcardFlipped((flipped) => !flipped)}>{flashcardFlipped ? 'Hide answer' : 'Show answer'}</button>
                {flashcardFlipped && <>
                  <button className="button button-quiet button-small" type="button" onClick={() => setFlashcardRatings((ratings) => ({ ...ratings, [currentFlashcard.id]: 'review' }))}>Need to review</button>
                  <button className="button button-primary button-small" type="button" onClick={() => { setFlashcardRatings((ratings) => ({ ...ratings, [currentFlashcard.id]: 'known' })); setFlashcardFlipped(false); setFlashcardIndex((index) => (index + 1) % currentNotes.length); }}>Got it · next</button>
                </>}
                {currentNotes.length > 1 && <button className="text-action" type="button" onClick={() => { setFlashcardFlipped(false); setFlashcardIndex((index) => (index + 1) % currentNotes.length); }}>Skip <Icon name="arrow" size={14} /></button>}
              </div>
            </div> : !flashcardMode && currentNotes.length === 0 && !showNoteForm ? <EmptyState title="No notes for this subject yet" copy="Add a short study note to make this space yours." /> : !flashcardMode && <div className="notes-list">{currentNotes.map((note) => <article className="note-card" key={note.id}><div className="note-card-heading"><span className="note-icon"><Icon name="book" size={17} /></span><div><h3>{note.title}</h3><small>{note.tags || selected.name}</small></div></div><p>{note.body}</p><button className="button button-quiet button-small" type="button" disabled={!geminiApiKey.trim() || explanationLoading} onClick={() => void explainNote(note)}>{explanationLoading && explanationNoteId === note.id ? 'Explaining…' : 'Explain this note with Gemini'}</button>{explanationNoteId === note.id && explanationError && <p className="form-error" role="alert">{explanationError}</p>}{explanationNoteId === note.id && explanation && <div className="teachback-feedback" role="status"><h4>Explanation · {explanation.noteTitle}</h4><p>{explanation.explanation}</p><small>AI can make mistakes. Check this against your saved note.</small></div>}</article>)}</div>}
          </section>
          <section data-tour-target="learn-practice" className="panel quiz-panel">
            <div className="panel-heading"><div className="quiz-mark"><Icon name="book" size={20} /></div><div><p className="panel-kicker">PRACTICE BUILDER · RULE-BASED</p><h2>Make a practice set</h2></div></div>
            <p className="panel-description">Enter a topic, or let the practice helper use your latest missed topic to pick from the team-checked question bank.</p>
            <div className="practice-controls">
              <label className="field"><span>Topic to practise <em>(optional)</em></span><input value={practiceTopic} maxLength={120} placeholder="e.g. fractions or cell parts" disabled={practiceLoading || hardControlsLocked} onChange={(event) => { setPracticeTopic(event.target.value); resetPractice(); }} /></label>
              <label className="hard-mode-toggle"><input type="checkbox" checked={hardMode} disabled={practiceLoading || hardControlsLocked} onChange={(event) => { setHardMode(event.target.checked); resetPractice(); }} /><span><strong>Hard mode</strong><small>Harder checked questions · 60 seconds</small></span></label>
            </div>
            <button className="button button-soft full-button" type="button" onClick={() => void buildPracticeSet()} disabled={practiceLoading || !selected || hardControlsLocked}>{practiceLoading ? 'Choosing questions…' : <><Icon name="book" size={16} />Choose checked questions</>}</button>
            <button className="button button-quiet full-button" type="button" onClick={() => void buildPracticeFromNotes()} disabled={practiceLoading || !selected || !geminiApiKey.trim() || currentNotes.length === 0 || hardMode || hardControlsLocked}>
              {practiceLoading ? 'Generating practice…' : <><Icon name="learn" size={16} />Generate 3 questions from my notes</>}
            </button>
            {(!geminiApiKey.trim() || currentNotes.length === 0) && <p className="gemini-notice">Add a Gemini API key in Settings and at least one note for this subject to generate a note-based quiz.</p>}
            {practiceSource === 'gemini-notes' && <p className="generated-practice-notice" role="note">AI-generated questions based on: {generatedNoteTitles.join(', ')}. Check answers against your notes; generated questions may contain mistakes.</p>}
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
              {quizResult ? <><div className="quiz-score" role="status"><span className="score-circle">{quizResult.score}/{quizResult.total}</span><div><strong>{quizResult.timedOut ? 'Timed practice saved.' : quizResult.score === quizResult.total ? 'Great recall!' : 'Good practice.'}</strong><p>Your result is in Progress and can shape the next Study Helper suggestion. Revisit any missed topic when you’re ready.</p><button className="text-action" type="button" onClick={() => { setAnswers({}); setQuizResult(null); setQuizError(''); setHardStarted(false); setHardDeadline(null); setTimeExpired(false); setTeachBackFeedback(null); }}>{hardMode ? 'Try the timed set again' : 'Try the set again'}</button></div></div><section className="teachback-panel" aria-labelledby="teachback-title"><h3 id="teachback-title">Explain it back</h3><p>Choose a saved note and explain one idea in your own words. Gemini feedback uses that note only.</p><label className="field"><span>Note to use</span><select value={currentNotes.some((note) => note.title === teachBackNoteTitle) ? teachBackNoteTitle : currentNotes[0]?.title || ''} onChange={(event) => { setTeachBackNoteTitle(event.target.value); setTeachBackFeedback(null); }}>{currentNotes.map((note) => <option key={note.id} value={note.title}>{note.title}</option>)}</select></label><textarea value={teachBackText} maxLength={1600} rows={3} placeholder="Explain one idea from the note…" onChange={(event) => { setTeachBackText(event.target.value); setTeachBackFeedback(null); }} /><button className="button button-soft button-small" type="button" disabled={!currentNotes.length || !teachBackText.trim() || teachBackLoading || !geminiApiKey.trim()} onClick={() => void submitTeachBack(currentNotes.find((note) => note.title === (teachBackNoteTitle || currentNotes[0]?.title)) || currentNotes[0])}>{teachBackLoading ? 'Checking…' : 'Get note-grounded feedback'}</button>{teachBackError && <p className="form-error" role="alert">{teachBackError}</p>}{teachBackFeedback && <div className="teachback-feedback"><p><strong>What you got:</strong> {teachBackFeedback.acknowledgement}</p><p><strong>To consider:</strong> {teachBackFeedback.clarification}</p><p><strong>Try this:</strong> {teachBackFeedback.followUpQuestion}</p><small>From “{teachBackFeedback.noteTitle}”: “{teachBackFeedback.evidence}”</small><p className="muted-copy">AI can make mistakes. Check feedback against your saved note.</p><button className="button button-quiet button-small" type="button" onClick={() => void onRequestStudyPlan()}>Make a study plan</button></div>}</section></> : hardMode && !hardStarted && !timeExpired ? <button className="button button-primary full-button" type="button" onClick={startHardQuiz}>Start 60-second hard quiz</button> : <button className="button button-primary full-button" type="button" onClick={() => void submitQuiz()} disabled={quizSaving}>{quizSaving ? 'Saving result…' : timeExpired ? 'Save timed score' : 'Check my answers'}</button>}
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
            <button data-tour-target="progress-score" className="button button-primary grade-add-button" type="submit" disabled={saving || !subjects.length}>{saving ? 'Saving…' : 'Save score'}</button>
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
              <span className="subject-color" style={{ backgroundColor: subject?.color || '#35614d' }} />
              <div className="grade-subject-name"><h3>{summary.subjectName}</h3><span>{summary.assessmentCount} recorded {summary.assessmentCount === 1 ? 'assessment' : 'assessments'}</span></div>
              <div className="grade-current-value"><strong>{summary.currentGrade === null ? '—' : `${summary.currentGrade}%`}</strong><span>current grade</span></div>
            </div>
            <div className="grade-weight-progress"><div className="subject-progress-label"><span>Course weight recorded</span><strong>{summary.gradedWeight}%</strong></div><div className="progress-track"><span style={{ width: `${summary.gradedWeight}%`, backgroundColor: subject?.color || '#35614d' }} /></div></div>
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

function summarizeTopicPractice(attempts: QuizAttempt[], subjects: Subject[]) {
  const subjectNames = new Map(subjects.map((subject) => [subject.id, subject.name]));
  const groups = new Map<string, { subjectId: string; topic: string; attempts: QuizAttempt[] }>();
  for (const attempt of attempts) {
    if (attempt.totalQuestions <= 0) continue;
    const topic = attempt.topic.trim() || 'Quick practice';
    const key = `${attempt.subjectId}:${topic.toLocaleLowerCase()}`;
    const group = groups.get(key) ?? { subjectId: attempt.subjectId, topic, attempts: [] };
    if (group.attempts.length < 5) group.attempts.push(attempt);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => {
    const totals = group.attempts.reduce((result, attempt) => ({
      score: result.score + attempt.score,
      questions: result.questions + attempt.totalQuestions,
    }), { score: 0, questions: 0 });
    const missedTopics = [...new Set(group.attempts.flatMap((attempt) => attempt.missedTopics.split(',').map((item) => item.trim()).filter(Boolean)))];
    return {
      subjectName: subjectNames.get(group.subjectId) || 'Subject',
      topic: group.topic,
      attempts: group.attempts.length,
      accuracy: Math.round((totals.score / totals.questions) * 100),
      missedTopics,
      latestAt: group.attempts[0].createdAt,
    };
  }).sort((a, b) => a.accuracy - b.accuracy || b.latestAt.localeCompare(a.latestAt)).slice(0, 6);
}

function ProgressScreen({ progress, attempts, subjects, grades, focusSessions, onCreateGrade, onDeleteGrade, onGetGradeSummary }: {
  progress: Progress | null; attempts: QuizAttempt[]; subjects: Subject[]; grades: GradeItem[]; focusSessions: FocusSession[];
  onCreateGrade: (input: { subjectId: string; title: string; score: number; weight: number; assessmentDate?: string | null }) => Promise<void>;
  onDeleteGrade: (grade: GradeItem) => Promise<void>;
  onGetGradeSummary: (targetGrade: number) => Promise<GradeSummary[]>;
}) {
  const latestAttempts = attempts.slice(0, 5);
  const topicPractice = summarizeTopicPractice(attempts, subjects);
  const trackedWeekDates = new Set(progress?.focus.week.map((day) => day.date) ?? []);
  const focusBySubject = new Map<string, number>();
  for (const session of focusSessions) {
    if (session.subjectId && trackedWeekDates.has(session.startedAt.slice(0, 10))) {
      focusBySubject.set(session.subjectId, (focusBySubject.get(session.subjectId) ?? 0) + session.minutesStudied);
    }
  }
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
        <section data-tour-target="progress-subjects" className="panel subject-progress-panel"><div className="section-heading"><div><p className="panel-kicker">BY SUBJECT</p><h2>Study overview</h2></div></div>
          {!progress?.subjects.length ? <EmptyState title="Progress will build here" copy="Finish a task or save a quiz result to see your study overview." /> : <div className="subject-progress-list">{progress.subjects.map((item) => {
            const goal = subjects.find((subject) => subject.id === item.id)?.weeklyGoalMinutes ?? 0;
            const studied = focusBySubject.get(item.id) ?? 0;
            return <article className="subject-progress-row" key={item.id}>
              <div className="subject-progress-top"><span><span className="subject-color" style={{ backgroundColor: item.color }} />{item.name}</span><strong>{item.taskProgress}%</strong></div>
              <div className="progress-track"><span style={{ width: `${item.taskProgress}%`, backgroundColor: item.color }} /></div>
              <div className="subject-progress-foot"><span>{item.completedTasks} of {item.taskCount} tasks complete</span><span>{item.quizAccuracy === null ? 'No quiz yet' : `${item.quizAccuracy}% quiz accuracy`}</span></div>
              {goal > 0 && <div className="weekly-goal-progress"><div><span>Study goal this week</span><strong>{studied} / {goal} min</strong></div><div className="progress-track" role="progressbar" aria-label={`${item.name} weekly study goal`} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(goal, studied)}><span style={{ width: `${Math.min(100, Math.round((studied / goal) * 100))}%` }} /></div></div>}
            </article>;
          })}</div>}
        </section>
        <section data-tour-target="progress-quizzes" className="panel recent-panel"><div className="section-heading"><div><p className="panel-kicker">PRACTICE HISTORY</p><h2>Recent quizzes</h2></div></div>
          {latestAttempts.length === 0 ? <EmptyState title="No saved quizzes yet" copy="Try a quick check in Notes & practice to start your history." /> : <div className="recent-list">{latestAttempts.map((attempt) => <article className="recent-row" key={attempt.id}><div className="recent-score-icon"><Icon name="learn" size={17} /></div><div><strong>{attempt.topic || 'Quick practice'}</strong><span>{subjects.find((subject) => subject.id === attempt.subjectId)?.name || 'Subject'} · {formatDate(attempt.createdAt, { month: 'short', day: 'numeric' })}</span></div><b>{attempt.score}/{attempt.totalQuestions}</b></article>)}</div>}
        </section>
      </div>
      <section data-tour-target="progress-trends" className="panel topic-practice-panel">
        <div className="section-heading"><div><p className="panel-kicker">LEARNING SIGNALS</p><h2>Topic practice trends</h2><p className="panel-description">Recent quiz accuracy by topic can point to what to revisit. It is a learning aid, not a grade or a full measure of mastery.</p></div></div>
        {topicPractice.length === 0 ? <EmptyState title="Topic trends will build here" copy="Save a quiz result with its topic to see where practice is paying off." /> : <div className="topic-practice-list">{topicPractice.map((item) => {
          const status = item.accuracy < 60 ? 'Review soon' : item.accuracy < 85 ? 'Building' : 'Strong recall';
          return <article className="topic-practice-row" key={`${item.subjectName}-${item.topic}`}>
            <div className="topic-practice-heading"><div><strong>{item.topic}</strong><span>{item.subjectName} · {item.attempts} recent {item.attempts === 1 ? 'quiz' : 'quizzes'}</span></div><b>{item.accuracy}%</b></div>
            <div className="topic-practice-track" role="progressbar" aria-label={`${item.topic} recent quiz accuracy`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={item.accuracy}><span style={{ width: `${item.accuracy}%` }} /></div>
            <div className="topic-practice-foot"><span>{status}</span>{item.missedTopics.length > 0 && <span>Revisit: {item.missedTopics.slice(0, 3).join(', ')}</span>}</div>
          </article>;
        })}</div>}
      </section>
      <section data-tour-target="progress-focus-chart" className="panel study-chart-panel"><div className="section-heading"><div><p className="panel-kicker">STUDY HABITS</p><h2>Focus minutes · last 7 days</h2></div></div>
        {weeklyFocusMinutes === 0 ? <EmptyState title="No focus time logged in the last seven days" copy="Use Focus mode to track a real study session; your chart will update here." /> : <StudyHabitChart week={progress?.focus.week ?? []} />}
      </section>
      <p className="projection-note"><Icon name="chart" size={16} /> These numbers come from the work saved in your account. Estimates are not grades or predictions.</p>
    </>
  );
}

function EmptyState({ title, copy }: { title: string; copy: string }) {
  return <div className="empty-state"><span className="empty-state-mark"><Icon name="learn" size={19} /></span><strong>{title}</strong><p>{copy}</p></div>;
}

export default App;
