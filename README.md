# StudySpace

A local, sample-data study planner built for the GlenTech AI Hackathon. StudySpace brings subjects, deadlines, coaching schedules, notes, reviewed quizzes, weighted grade tracking, focus-time logging, progress charts, and an explainable study helper into one place. It targets the guide through Level 3, including all selected stretch ideas.

## Run locally

Requirements: Node.js 22.5 or newer and npm.

```sh
npm install
npm run dev
```

Open `http://localhost:3001`. The API runs on port `3002` and is reached through the `/api` development proxy. The app is intended to stay local; it is not configured for public deployment.

```sh
npm test
npm run build
```

`npm test` runs nine React/jsdom user-journey tests plus the backend and SQLite tests. The UI tests exercise accessible controls, subject/task/coaching forms, recommendations, grades, notes/quizzes, focus timing, and Hard Mode timeout behavior. They simulate interactions but do not replace a visual browser review.

The API uses Node's built-in SQLite module and stores the local demo database at `data/study-space.sqlite`. Node currently marks this built-in API experimental, so an experimental-feature warning in the server terminal is expected. The database is ignored by Git. Delete that file to reset the demo data; the next server start recreates fictional sample records.

## What works

- Add subjects, tasks, and notes; complete or reopen tasks; and filter work by subject.
- Add recurring weekly coaching times. Study plans that overlap them are saved with a warning, never blocked.
- Record assessment scores, course-weight percentages, and optional dates. The tracker shows each subject's weighted current grade and estimates the average needed on the remaining course weight to reach a chosen target. This is a what-if calculation based on entered values—not a prediction. Assessment weights for a subject may total up to 100%.
- Use team-checked Mathematics and Science quizzes. Adaptive practice uses a typed topic or the most recently missed quiz topic to select from the reviewed question bank. Hard Mode uses separate checked questions and a 60-second timer; completed answers can be saved after time expires.
- Use Focus Mode to track an actual study session against an optional subject or task. Time is logged only when the student finishes and saves the session.
- Review progress from saved tasks, quiz attempts, grades, and focus sessions, including an accessible seven-day focus chart.
- Switch between the editable student screen and a read-only teacher/parent demo view. This is only a local demo-role switch, not an authenticated account or a privacy/security boundary.
- Turn on large text or high contrast. Display preferences and an active timer are stored in the current browser; study records are saved in local SQLite.

The Study Helper and practice-focus helper are explainable, rules-based features—not live language-model services. Study suggestions respond to current tasks, quiz results, available time, or a typed practice topic. Reviewed quizzes are fixed sample content, not AI-generated answers. AI-assisted suggestions can still be wrong, so check class materials. StudySpace uses fictional demo data only and does not provide accounts or collect real student profile information.
