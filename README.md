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

`npm test` runs twelve React/jsdom user-journey tests plus the backend and SQLite tests. The UI tests exercise the focused Today dashboard, accessible controls, appearance preferences, subject/task/coaching forms, recommendations, grades, notes/quizzes, focus timing, and Hard Mode timeout behavior.

## Data safety and local-only operation

StudySpace is a single-user local demo with no accounts, so it has no login or per-user authorization. It stays safe to run locally because of the following guards, which prevent accidental or malicious data loss and resource abuse from the public API:

- **No surprise mass deletion.** Deleting a subject that still has tasks, notes, grades, quiz attempts, or coaching times is rejected with `409 Conflict` and a message naming what must be cleared first. This stops a single `DELETE` from cascading and wiping a student's whole workspace.
- **Server-authoritative focus time.** Focus sessions are started with `POST /api/focus-sessions/start`, which returns an opaque token and records the start time on the server. A session is finished with `POST /api/focus-sessions` using only that token; the minutes studied are computed from the server clock. Clients can no longer claim arbitrary study time by sending their own start/end timestamps.
- **Rate limiting and record caps.** Mutating requests are rate limited (200 per minute per address; reads are never throttled) and each record type has a sane cap (for example 200 subjects, 500 tasks, 500 notes), so flooding the API cannot bloat the database or lock up the UI.
- **Payload size limit.** Request bodies over 64 KB are rejected with `413` instead of crashing the server with a `500`.
- **Custom error pages.** API and unknown routes return a friendly HTML page (with a matching status code) when the browser requests `text/html`, so direct navigations to the API or a missing path show a styled StudySpace message rather than a raw stack trace.

Because there are no accounts, anyone who can reach the API port can read and edit the dummy demo data. The server binds to `127.0.0.1` by default; set `HOST=0.0.0.0` (and a reverse proxy with real authentication) only if you intend to expose it beyond your machine.

## Browser visual check

With `npm run dev` running, use a second terminal to run:

```sh
npm run visual:check
```

The browser check visits all six student screens and the read-only teacher/parent view at desktop, tablet, and phone widths (1440, 1024, 768, 390, 360, and 320 pixels). It verifies the single bundled handwritten font is used throughout every theme and control, Paper & Ink's torn notebook surfaces, ragged display menu, and softer dotted separators and controls; checks the short Today view keeps its footer at the bottom; confirms screen transitions run and honor reduced-motion preferences, checks the alternate themes retain their own styling, and checks large-text/high-contrast settings for horizontal overflow, accessible navigation and chart data, and browser errors. Desktop full-page and phone viewport screenshots are saved in `.arena/visual-check/` and are not tracked by Git. Linux uses the bundled Chromium; on macOS or Windows, install Playwright's browser once with `npx playwright install chromium` before running the check. Set `PLAYWRIGHT_EXECUTABLE_PATH` to use a different local Chromium binary.

The API uses Node's built-in SQLite module and stores the local demo database at `data/study-space.sqlite`. Node currently marks this built-in API experimental, so an experimental-feature warning in the server terminal is expected. The database is ignored by Git. Delete that file to reset the demo data; the next server start recreates fictional sample records.

## What works

- Add subjects, tasks, and notes; complete or reopen tasks; and filter work by subject.
- Add recurring weekly coaching times. Study plans that overlap them are saved with a warning, never blocked.
- Record assessment scores, course-weight percentages, and optional dates. The tracker shows each subject's weighted current grade and estimates the average needed on the remaining course weight to reach a chosen target. This is a what-if calculation based on entered values—not a prediction. Assessment weights for a subject may total up to 100%.
- Use team-checked Mathematics and Science quizzes. Adaptive practice uses a typed topic or the most recently missed quiz topic to select from the reviewed question bank. Hard Mode uses separate checked questions and a 60-second timer; completed answers can be saved after time expires.
- Use Focus Mode to track an actual study session against an optional subject or task. Time is logged only when the student finishes and saves the session.
- Review progress from saved tasks, quiz attempts, grades, and focus sessions, including an accessible seven-day focus chart.
- Switch between the editable student screen and a read-only teacher/parent demo view. This is only a local demo-role switch, not an authenticated account or a privacy/security boundary.
- Choose Paper & Ink (the default notebook theme, with ruled pages, binder holes, ragged paper edges, and subtle paper texture), Blue Graph, or Rosewood; each theme uses the same locally bundled handwritten font. Adjust the accent color or enable large text and high contrast. Display preferences and an active timer are stored in the current browser; study records are saved in local SQLite.

The Study Helper and practice-focus helper are explainable, rules-based features—not live language-model services. Study suggestions respond to current tasks, quiz results, available time, or a typed practice topic. Reviewed quizzes are fixed sample content, not generated answers. Rules can still mis-rank a task and sample questions may not match every course, so check class materials. StudySpace uses fictional demo data only and does not provide accounts or collect real student profile information.
