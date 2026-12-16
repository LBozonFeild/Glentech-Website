# Smart Study Space — Reference Idea Bank

**Purpose:** a broad, paraphrased pool of feature and experience ideas for the GlenTech AI Hackathon project. This is an idea inventory—not a request to build everything, and not copied source code, UI text, or artwork. The goal is to choose a small set that works together for one real student.

## Product north star

Help one student answer three questions in one place:

1. **What do I have to do, and when is it due?**
2. **What should I study next?**
3. **Am I making progress?**

A useful demo should show one connected journey: add a subject and a deadline → get a sensible next-step suggestion → study from a note, quiz, or flashcard → record the session/result → see the work or progress update.

## Strong demo scenario

Use a fictional student preparing for exams who has several subjects and is unsure where to start. Keep all names, dates, grades, and other profile details synthetic.

1. The student opens a dashboard that shows today's work and the next exam.
2. They add or select a subject, then add a homework task or revision task with a due date and estimated effort.
3. The app recommends one next action and explains why—for example, an exam is close, this task is important, or the student's recent quiz score in that subject is low.
4. The student opens notes or generates a short quiz from notes they entered.
5. The student answers, sees feedback, and can retry a missed concept.
6. The student completes a task or logs a focus session; the progress view changes.

This tells a clearer story than demonstrating unrelated features one by one.

## Level 1 essentials from the hackathon guide

Keep these small and working before adding extras:

- **My Subjects:** add and view subjects, preferably as clear subject cards.
- **My Work:** one list of homework, tests, and deadlines; show due dates and let the student mark work done or not done.
- **My Learning:** at least one usable learning feature, such as notes, flashcards, or a short quiz for a subject.
- **AI Helper:** at least one feature that reacts to the student's actual input and whose decision process the team can explain.
- **Usability:** at least three working screens covering subjects, work, and learning, with instructions that a new user can understand quickly.

The guide says a simple, genuinely working version of each core part is better than one elaborate feature with the other parts missing.

## Idea catalogue

### 1. Home dashboard and “What next?”

- Greeting and a small fictional student profile.
- “Due today,” “Due this week,” and “Upcoming exams” summaries.
- A next-exam countdown and a simple weekly/semester progress indicator.
- A short list of today's schedule, tasks, or planned study blocks.
- Quick-add task and quick-add note controls.
- A “What should I study now?” action that recommends a task based on real app data: due date, priority, estimated time, available study time, and recent quiz results.
- Show a short, honest reason for the recommendation rather than presenting it as magic.
- A low-pressure empty state that tells a new user exactly what to add first.

### 2. Subjects and schedules

- Create, rename, recolor, archive, and browse subjects.
- Give each subject a card showing its next due item, open task count, upcoming test, and optional weekly study goal.
- Let a task, note, quiz, flashcard deck, grade item, and focus session link back to a subject.
- Add a weekly timetable or simple day/week/month calendar.
- Put classes, study blocks, homework, exams, and personal commitments in one calendar view.
- Offer a free-time hint: identify an open block and suggest a study session that fits it.
- Add optional class/day filters, adjustable timetable zoom, or archived-term views as later enhancements.

### 3. Work, assignments, and deadlines

- Support homework, projects, tests, exams, revision, and personal commitments as task types.
- A task can have a title, subject, due date, priority, estimated minutes, status, and optional notes/checklist.
- Useful states: not started, in progress, and done; highlight overdue work without shaming the student.
- Sort by deadline or priority; filter by subject, status, type, or date range.
- Offer list and board views; a calendar view can show the same tasks in context.
- Add checklist items for assignments with several steps.
- Include a deadline countdown and a “next seven days” view.
- Support quick capture, editing, deletion, and undo/confirmation for destructive actions.
- Bulk-complete or archive old tasks only if the basic task flow is already reliable.
- Start with simple in-app reminders; push notifications are optional and should be configurable.

### 4. Learning materials

- Subject-organized notes with headings, lists, checklists, search, and favorites.
- Link notes to a subject or the task they help with.
- Create flashcards manually or from student-provided notes.
- Add spaced review: bring a card back sooner when the student misses it and later when they know it.
- Create a quiz from a topic or notes; let the student choose question count and difficulty.
- Show a score and feedback after each answer; save attempts so the student can revisit weak topics.
- Offer a short study guide or summary from input notes.
- Add a reading tracker or a PDF/reference viewer only if time allows; keep the first version focused on material the student has actually entered.
- Optional richer question formats: multiple choice, true/false, matching, ordering, fill-in-the-blank, and short-answer practice.

### 5. AI Helper ideas

Use one well-explained, input-sensitive feature as the first AI milestone. Possible choices:

- **Study planner:** suggest a short plan using the student's tasks, deadlines, subject, available time, and selected goal.
- **Quiz maker:** create questions from a student-entered topic or notes; allow difficulty and number of questions to change the output.
- **Flashcard maker:** turn the student's notes into question/answer cards.
- **Note summarizer:** condense text the student supplies into key points and a quick review checklist.
- **Study buddy:** answer a question about the selected subject, offer a hint first, then explain when asked.
- **Mistake follow-up:** after a wrong answer, explain the relevant concept and create a new practice question on it.
- **Revision recommender:** use quiz attempts or missed cards to suggest which topic to review again.

A no-service “simple AI” can still be a meaningful demo if its rules react to current student data. For example, rank tasks using deadline proximity, chosen priority, estimated time, and weak-subject signals; then display the factors that affected the result. Do not make every input return the same prewritten answer. If a live model is used, keep its key on a server—not in browser code—and tell users that AI may make mistakes. Check generated study material before presenting it as fact.

### 6. Progress and grades

- Count completed, remaining, and overdue tasks.
- Track quiz scores over time and optionally by subject/topic.
- Show study minutes, focus sessions, and optional daily/weekly goals.
- Add a simple progress bar per subject or exam.
- Use a 7- or 14-day chart, calendar heatmap, or subject breakdown only if the data is understandable and useful.
- A grade tracker can record assessment names, scores, and weights; calculate a current average and answer “what score would I need next?”
- Include a future-grade or “what-if” estimate, clearly labelled as an estimate based on entered values—not a guarantee.
- An exam readiness rating can be based on completed revision tasks or quiz performance, with its basis visible.
- Optional streaks, small milestones, or XP can encourage consistency, but avoid making students feel punished for taking a break.

### 7. Focus mode and study habits

- A Pomodoro-style timer with configurable focus and break durations.
- Start a session from a subject, task, or quiz so the time has context.
- Log actual elapsed study time; allow a student to stop early or record time studied elsewhere.
- Keep focus mode visually quiet, with a clear timer, selected task, and pause/finish controls.
- Show session history and subject totals in progress.
- Optional goals for reading, hydration, or weekly study time can be added later; keep well-being prompts simple and never present them as medical advice.

### 8. Personalization, saving, and offline use

- Let students select CAIE O Level subjects from the official syllabus-coded catalog, then enter their own tasks, deadlines, and study goals.
- Use synthetic starter content, but keep a student's saved records behind their own authenticated account.
- Store passwords only as salted hashes and keep opaque session tokens server-side as hashes; do not collect unnecessary profile details or photos.
- Save study records on the server per student; reserve browser storage for appearance preferences and the student's active timer.
- Offer JSON export/import or a backup reminder if the app stores important data locally.
- Add a new-term reset or archive so old subjects and tasks do not clutter the current view.
- Optional installable/offline PWA behavior can make a student planner easier to open on a phone.
- Keep account creation, cross-device sync, and remote databases out of the MVP unless they are genuinely needed and safely implemented.

### 9. UX, accessibility, and safety

- Responsive layout that works on a phone as well as a laptop.
- Clear labels, readable contrast, keyboard-friendly controls, visible focus, and helpful validation.
- Optional large-text, high-contrast, dark/light, or reduced-motion settings.
- Use consistent subject colors and simple icons, but do not rely on color alone to communicate priority or status.
- Make the next action obvious; avoid a crowded dashboard full of charts.
- Clearly identify AI-generated answers and include a short “AI can make mistakes” notice for live responses.
- Use sample data only; avoid real personal information.
- Review generated notes/quizzes for mistakes, especially if showing a prepared demo set.
- Credit outside code, images, sounds, and other assets; check each repository and asset's own license.

### 10. Optional stretch ideas (only after Level 1 is solid)

- **Hard Mode:** a more challenging quiz with a shorter time limit.
- **Study analytics:** charts for focus time, quiz trends, task completion, and topic strengths.
- **Shared study room:** group focus timer, simple chat, shared calendar, or whiteboard.
- **Study resources:** bookmarks for useful videos or links, with a note about why each resource is relevant.
- **Schedule extras:** import a timetable, detect free blocks, track important days, or archive past semesters.
- **Creative touches:** a schedule wallpaper, theme/accent-color picker, or small achievement badge.
- **Support/help:** searchable instructions, a lightweight FAQ, or a way to report a problem.

These are a parking lot, not a checklist. Account security and private student records are core requirements; avoid real messaging, video APIs, shared documents, or a large admin system unless they directly solve the chosen student's problem.

## Example concept for a cohesive MVP

**“NextStep Study Space”** (working title): a Grade 10 exam-prep space that turns deadlines and weak topics into a clear next action.

- Screen 1 — **Home:** today's tasks, upcoming exam countdown, and an explainable “Study this next” suggestion.
- Screen 2 — **Subjects & Work:** add subjects; add/filter homework and revision tasks with dates, priority, and completion state.
- Screen 3 — **Learn:** subject notes plus a quiz generated from a student's note or topic; save the score.
- **AI Helper:** plan a realistic short session based on the student's task list and the selected amount of available time; explain why it selected that subject/task.
- **Level 2 additions:** persist tasks and quiz attempts, let the student personalize subjects/dates, show progress, and add a transparent grade/target-score calculator.

A strong demo can show a late or soon-due task, ask “I have 20 minutes—what next?”, accept the student's selected subject/time, explain the recommendation, then launch a quiz and record the result.

## Simple data model ideas

These are conceptual records, not a required implementation:

- **Subject:** CAIE O Level name and syllabus code, color, topics, optional weekly goal, optional exam date, archived state.
- **Task:** title, subject, type, due date, priority, estimated minutes, status, checklist, notes.
- **Note:** title, subject, body, tags, favorite state, optional linked task.
- **Flashcard:** subject, prompt, answer, tags, next-review date, review state.
- **Quiz attempt:** subject/topic, source note or topic, difficulty, score, date, missed concepts.
- **Grade item:** subject, assessment, score, weight, date.
- **Focus session:** subject/task, start/end, minutes actually studied.
- **Schedule item:** subject or commitment, day/time, repeat rule if needed.
- **Settings:** theme, text/contrast preferences, reminder toggles, weekly goal.

## Reference map

The following feature ideas are paraphrased from public repositories and the local hackathon guide. The listed repositories display MIT licenses at the time reviewed; check the current license and the licenses of any included assets/dependencies before reusing code or media.

- **Local guide:** `AI HACKATHON Segment Guide.pdf` — challenge definition, Level 1/2/3 requirements, AI and privacy rules, focus/hard mode ideas, and judging rubric.
- **StudyFlow:** https://github.com/StudyFlowProject/StudyFlow — a compact reference for assignments, due dates, completion filters, progress summary, browser storage, responsive layout, and a no-account approach.
- **Digital Student Planner:** https://github.com/heyitsryn/Digital-Student-Planner — inspiration for timetable/calendar, task checklists, focus timer, spaced-repetition cards, grade what-if calculations, exam countdown/readiness, backup/restore, and offline-first behavior.
- **QCU Student Planner:** https://github.com/MikeyMadeIt/qcu-student-planner — inspiration for a connected dashboard, subject/task/notes/calendar flows, grades and attendance, AI quiz/flashcard creation from user material, settings, notifications, and optional PWA behavior. Its university-specific systems and administrative workflows are much more than this hackathon MVP needs.
- **Student Study Planner Web App:** https://github.com/Bheki0987/student-study-planner-web-app — additional ideas for task calendars, focus analytics, notes, weighted grade projections, spaced-repetition cards, and AI study chat. Its README describes a more complex full-stack setup and external API requirements; use it as a feature reference, not a scope target.
- **ostudy:** https://github.com/jferments/ostudy — additional learning/AI concepts: flashcards, document-based study guides, notes, progress, and a tutor that can ground answers in student material. It is a much more ambitious cross-platform study app.

## Build order recommendation

1. Pick one student and one pain point.
2. Build subjects, work tracking, and one learning screen.
3. Add one input-sensitive AI feature with a visible explanation and limitation notice.
4. Test the full student journey with a person who has not seen the project.
5. Add persistence, personalization, progress, and grade tracking.
6. Only then choose one stretch feature that makes the project more useful.

**Success test:** a new student can understand what to do first, use the app to complete a study action, and see that action reflected in their work or progress—all in a short demo.
