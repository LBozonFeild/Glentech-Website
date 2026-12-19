export interface AuthUser {
  id: string;
  handle: string;
}

export interface Subject {
  id: string;
  name: string;
  color: string;
  examDate: string | null;
  weeklyGoalMinutes: number;
  archived: number;
}

export type TaskStatus = 'todo' | 'in-progress' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskType = 'homework' | 'test' | 'revision' | 'project' | 'other';

export interface CoachingSession {
  id: string;
  subjectId: string | null;
  subjectName: string | null;
  title: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

export interface CoachingConflict extends CoachingSession {}

export interface SchoolSession {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

export interface SchoolConflict extends SchoolSession {
  title: string;
}

export interface Task {
  id: string;
  subjectId: string;
  subjectName: string;
  subjectColor: string;
  title: string;
  type: TaskType;
  dueAt: string | null;
  plannedDate: string | null;
  plannedStartTime: string | null;
  coachingConflicts: CoachingConflict[];
  schoolConflicts?: SchoolConflict[];
  priority: TaskPriority;
  estimatedMinutes: number;
  status: TaskStatus;
  notes: string;
  createdAt: string;
}

export interface Note {
  id: string;
  subjectId: string;
  subjectName: string;
  title: string;
  body: string;
  tags: string;
  favorite: number;
  updatedAt: string;
}

export interface QuizAttempt {
  id: string;
  subjectId: string;
  topic: string;
  score: number;
  totalQuestions: number;
  missedTopics: string;
  createdAt: string;
}

export interface GradeItem {
  id: string;
  subjectId: string;
  subjectName: string;
  title: string;
  score: number;
  weight: number;
  assessmentDate: string | null;
  createdAt: string;
}

export interface GradeSummary {
  subjectId: string;
  subjectName: string;
  assessmentCount: number;
  currentGrade: number | null;
  gradedWeight: number;
  remainingWeight: number;
  targetGrade: number;
  requiredAverage: number | null;
}

export interface FocusSession {
  id: string;
  subjectId: string | null;
  subjectName: string | null;
  taskId: string | null;
  taskTitle: string | null;
  minutesStudied: number;
  startedAt: string;
  endedAt: string;
}

export interface FocusStartInput {
  subjectId: string | null;
  taskId: string | null;
}

export interface FocusStartResult {
  token: string;
  startedAt: string;
}

export interface FocusFinishInput {
  token: string;
}

export interface GeneratedPracticeSet {
  questions: Array<{ topic: string; prompt: string; options: string[]; answer: string; explanation: string }>;
  reviewTopic: string | null;
  noteTitles: string[];
}

export interface PracticeFocus {
  subjectId: string;
  focusTopic: string | null;
  source: 'student-input' | 'recent-miss' | 'recent-quiz' | 'general';
  rationale: string;
  disclaimer: string;
}

export interface Progress {
  tasks: {
    total: number;
    completed: number;
    open: number;
    overdue: number;
    completionRate: number;
  };
  quizAccuracy: number | null;
  focus: {
    sessionCount: number;
    totalMinutes: number;
    week: Array<{ date: string; minutes: number }>;
  };
  subjects: Array<{
    id: string;
    name: string;
    color: string;
    taskCount: number;
    completedTasks: number;
    quizScore: number;
    quizQuestions: number;
    taskProgress: number;
    quizAccuracy: number | null;
  }>;
}

export interface StudyPlan {
  kind: 'recommendation' | 'empty';
  task: Pick<Task, 'id' | 'title' | 'subjectId' | 'subjectName' | 'subjectColor' | 'dueAt' | 'priority' | 'estimatedMinutes'> | null;
  suggestedMinutes: number | null;
  planItems?: Array<{ task: Pick<Task, 'id' | 'title' | 'subjectId' | 'subjectName' | 'subjectColor' | 'dueAt' | 'priority' | 'estimatedMinutes'>; minutes: number }>;
  totalPlannedMinutes?: number;
  practiceTopic?: string | null;
  aiGuidance?: string | null;
  aiNotice?: string;
  aiProvider?: 'gemini';
  rationale: string[];
  message: string;
  disclaimer: string;
}

// Teach-back feedback is grounded in an excerpt from one of the student's saved notes.
export interface NoteExplanation {
  noteTitle: string;
  explanation: string;
}

export interface TeachBackFeedback {
  acknowledgement: string;
  clarification: string;
  followUpQuestion: string;
  evidence: string;
  noteTitle: string;
}
