# Four-Day Work Split — Two People

This plan divides the work between **Person A (Backend)** and **Person B (Frontend)** for four working days. The first MVP scaffold is now in the repository; use Day 1 to run it, agree on the API contract, and verify the baseline before splitting follow-up work. Both can use AI coding tools, but should review and test generated code and keep the final implementation explainable. Use synthetic starter content and test credentials; never commit real credentials. Student passwords must be stored only as strong, salted hashes.

## Current baseline and selected target

StudySpace now has a responsive React/TypeScript/Vite frontend, an Express API, local SQLite persistence, subjects/tasks/notes, checked quizzes, progress charts, an explainable study helper, weekly coaching schedules, and non-blocking task-overlap warnings. The Level 2 Grade Tracker stores weighted assessment scores, displays current weighted grades, and estimates the average needed on the remaining course weight for a chosen target.

The current scope includes real student registration and login, password hashing, remember-me sessions, per-student data isolation, and logout. Keep the six student study screens and existing functionality; remove teacher/parent views and roles. Retain the weekly study-habit chart, accessibility settings, explainable helpers, Focus Mode, and Hard Mode.

Subject selection is restricted to the current Cambridge International O Level list in `shared/caie-olevel-subjects.json`, sourced from Cambridge's official subject index and checked on 14 December 2026. Show syllabus codes in the picker, accept no free-text subjects, and enforce the same allowlist for subject creation and renaming on the server. Do not add IGCSE or other qualification entries; archive legacy subjects outside the catalog rather than deleting their study records.

## Ownership and collaboration rules

- **Person A owns:** server, database, API contract, validation, persistence, and the dynamic study-plan logic.
- **Person B owns:** browser app, screens, styling, accessibility, and browser-to-API integration.
- **Both agree on:** API request/response shapes and the demo scenario before building in parallel. Person A documents the contract; Person B consumes it.
- Keep frontend and backend in separate folders (for example, `client/` and `server/`) to avoid editing the same files.
- Frontend requests use relative `/api` URLs with a development proxy—never hardcode `localhost` in browser code.
- If the API is not ready, Person B may use a temporary mock adapter behind the same API interface, then replace it during integration.

## Day-by-day plan

### Day 1 — Agree on the contract and get both apps running

**Person A — Backend**
- Run the existing Express API and inspect the SQLite schema, seed data, validators, and tests.
- Confirm the request/response contract for subjects, tasks, notes, quiz attempts, progress, and study-plan suggestions.
- Fix any setup gaps and keep the demo seed/reset behavior repeatable.

**Person B — Frontend**
- Run the existing React/TypeScript/Vite app and verify its responsive navigation and main screens.
- Confirm the typed API client uses relative `/api` paths and the Vite proxy reaches the backend.
- Identify the smallest UI gaps from a new student's perspective; avoid restyling unrelated parts.

**Together**
- Agree the fictional demo scenario and acceptance checks for the four-day work.
- End-of-day check: `npm test` and `npm run build` pass; both servers start locally; no real personal data or secrets are committed.

### Day 2 — Build the core student workflow

**Person A — Backend**
- Implement subject and task CRUD with validation and SQLite persistence.
- Implement notes and quiz-attempt storage, or at minimum the endpoints needed by the Learn screen.
- Test API behavior for create, list, update/complete, delete, invalid input, and missing IDs.

**Person B — Frontend**
- Build the subject cards and the task list/form with due dates, priority, status, and subject filters.
- Build the Learn screen with a reviewed sample note and a short quiz/flashcard activity.
- Wire available CRUD endpoints; keep any mock data isolated from the production API client.

**Together**
- End-of-day check: add a subject and task in the UI; refresh and verify persisted data; complete the first end-to-end flow.

### Day 3 — Add the dynamic AI feature and progress

**Person A — Backend**
- Implement `POST /api/assistant/study-plan` using the student's actual open tasks, available minutes, priorities/due dates, and recent quiz results.
- Return the recommendation plus a clear explanation of the factors used; add tests showing different inputs can change the recommendation.
- Implement `GET /api/progress` from stored task and quiz data.

**Person B — Frontend**
- Add “What should I study now?” to the dashboard: accept available time (and optional subject), show the server result and its explanation, and handle loading/empty/error states.
- Save quiz results and display progress from the backend rather than hardcoded charts.
- Show the AI limitation notice beside the recommendation.

**Together**
- End-of-day check: change time, task dates, priority, or quiz results and confirm the recommendation can change. Verify quiz/task updates appear in progress.

### Day 4 — Stabilize, test, and prepare the demo

**Person A — Backend**
- Fix integration bugs; validate all request fields; make the demo seed/reset repeatable.
- Verify data persists after server restart and errors do not expose secrets or stack traces.
- Add or finish focused tests for persistence, progress calculations, and recommendation logic.

**Person B — Frontend**
- Fix mobile layout, keyboard/focus behavior, readable contrast, form validation, and empty/error states.
- Add short onboarding/help text so a new user understands the app in under a minute.
- Verify account registration/logout, accessibility settings, Focus Mode, adaptive practice, and Hard Mode after the core flow is stable.

**Together**
- Run the app from a clean seeded state and rehearse: add/select a subject → create a task → ask what to study with a time limit → use adaptive or Hard Mode practice → log Focus time → review grades and weekly progress.
- Confirm both AI helpers respond to actual input, data stays after refresh, coaching overlaps remain warnings rather than blockers, sample data is fictional, and the team can explain the grade estimate and recommendation rules.

## Four-day scope guardrails

**Must finish:** the Level 1 student workflow, persistence, reviewed learning material, the explainable study helper, clear instructions, and safe fictional sample data.

**Required Level 2 coverage:** weighted Grade Tracker with current grades and a clearly labelled target-grade what-if estimate; backend-backed progress; accessibility checks.

**Current account/security coverage:** backend-backed student registration and login, salted password hashing, remembered sessions, per-student records, and logout. Keep weekly habit charts, large-text/high-contrast settings, rule-based helpers, Focus Mode, and Hard Mode quizzes.

**Out of scope:** teacher/parent accounts or dashboards, chat rooms, shared documents, live video integrations, public deployment, and unnecessary external AI/API dependencies.

---

# Implementation Plan — Backend & Frontend

This plan now describes a local student app with real account sessions and separate workspaces. Sample starter content remains synthetic; account credentials are protected and are not committed. The student dashboard and learning features remain in scope.

## Recommended MVP architecture

| Area | Recommendation | Why |
|---|---|---|
| Frontend | React + TypeScript + Vite | Fast iteration for a small multi-screen web app; typed API contracts. |
| Backend | Node.js 22.5+ + Express (ES modules) | A small REST API for persistence and the dynamic study helper. |
| Database | SQLite via Node's built-in `node:sqlite` | Persistent storage without a native npm addon; the built-in API is experimental in this Node release. |
| API boundary | Relative `/api` routes | Lets the browser use same-origin requests and avoids hardcoded `localhost` URLs. |
| AI feature | Explainable, input-sensitive study recommendation rules for the first version | The guide allows a simple rules-based AI if it responds to actual student input and the team can explain its decisions. An LLM can be added behind the same service interface later. |

If the team chooses a different stack, keep the same product scope and API/data contracts.

# Plan 1 — Backend

## Backend outcome

Provide reliable storage for subjects, tasks, notes, quiz attempts, and progress, plus one working study recommendation feature that changes when the student's real task data, time, or performance changes.

## B1. Bootstrap and boundaries

1. Maintain the Node/Express server, built-in SQLite connection, and seed/reset setup; keep the API contract aligned with `server/app.js`.
2. Implement student registration and login with hashed passwords, secure server-backed sessions, and account-scoped study records; do not add teacher/parent roles.
3. Put configuration in environment variables. Keep any future AI-provider key on the server, never in browser code.
4. Add a health endpoint (`GET /api/health`) and consistent JSON error responses.
5. Keep all browser-facing endpoints under `/api`; use the dev server's proxy or same-origin hosting in development and preview.

**Deliverable:** server starts reliably, database initializes, and synthetic demo data can be seeded/reset.

## B2. Data model and persistence

Start with the minimum records needed for the full demo:

- **Subject:** `id`, `name`, `color`, optional `examDate`, optional `weeklyGoalMinutes`, `archived`.
- **Task:** `id`, `subjectId`, `title`, `type`, `dueAt`, `priority`, `estimatedMinutes`, `status`, optional checklist/notes, `createdAt`.
- **Note:** `id`, `subjectId`, `title`, `body`, optional tags/favorite state, `updatedAt`.
- **QuizAttempt:** `id`, `subjectId`, optional topic, `score`, `totalQuestions`, optional missed topics, `createdAt`.
- **FocusSession:** `id`, optional `subjectId`/`taskId`, `minutesStudied`, `startedAt`, `endedAt`.
- **GradeItem (Level 2):** `id`, `subjectId`, `title`, `score` (percent), `weight` (percent of course grade), optional assessment date.

Use stable IDs and ISO-formatted timestamps. Enforce that linked records refer to an existing subject. Persist tasks and scores so they remain after refresh. Start with a migration and a small seed script rather than depending on in-memory sample arrays.

## B3. REST API

Implement and test the core endpoints in this order:

1. `GET/POST /api/subjects` and `PATCH/DELETE /api/subjects/:id`.
2. `GET/POST /api/tasks`, `PATCH/DELETE /api/tasks/:id`; support filters such as subject, status, and due-date range.
3. `GET/POST /api/notes` and `PATCH/DELETE /api/notes/:id`.
4. `POST /api/quiz-attempts` and `GET /api/quiz-attempts?subjectId=...`.
5. `GET /api/progress` to calculate task completion, quiz results, and focus totals from persisted records.
6. Level 2: `GET/POST/PATCH/DELETE /api/grades` plus `GET /api/grade-summary?targetGrade=...` for weighted current-grade and remaining-work estimates.
7. Level 3: `GET/POST/DELETE /api/coaching-sessions`, `GET/POST /api/focus-sessions`, and `POST /api/assistant/practice-focus`; persist focus and keep schedule conflicts non-blocking.

Validate required text, dates, priorities, scores, weights, and time values at the API boundary. Return clear `400` validation errors, `404` for missing records, and safe generic `500` errors without exposing internals.

## B4. Dynamic AI helper — first AI feature

Implement `POST /api/assistant/study-plan` with an input such as:

```json
{
  "availableMinutes": 20,
  "subjectId": "optional-subject-id"
}
```

The backend should load the student's current open tasks and recent quiz results, then:

1. Exclude completed tasks.
2. Rank eligible work using deadline proximity, task priority, whether the estimated time fits, and recent weakness in the subject/topic.
3. Return the recommended task or topic, suggested session length, and a short explanation naming the actual factors used.
4. Return a useful empty-state response when no matching work exists.
5. Include the appropriate AI limitation notice in the UI response contract.

Do **not** return the same canned recommendation regardless of input. Add unit tests showing that changing available minutes, task due dates, priority, or recent quiz scores can change the result. Keep the ranking logic in one documented service so every team member can explain it.

**Coordinated second helper (Level 3):** `POST /api/assistant/practice-focus` uses the student's typed topic or most recent missed quiz topic to choose from a fixed, team-checked question bank. The helper explains its choice; it does not invent quiz answers. Saving the quiz updates progress and gives the study-plan helper new performance data. Keep both features transparent and rule-based; a live external model is not required.

## B5. Safety, privacy, and backend quality

- Keep starter subjects/tasks synthetic; never log or store passwords in plain text, and do not collect unnecessary profile data or photos.
- Avoid logging note text, AI prompts, or other student-entered content by default.
- Limit request body size and validate input before storing or passing it to an AI service.
- Do not return generated study content as guaranteed fact; the frontend must show the AI disclaimer.
- Keep the database local/simple, but require an authenticated student session and scope every student record to its owner.
- Do not expose teacher/parent dashboards or role switches; all study APIs require the signed-in student's session.
- Test CRUD operations, validation, database persistence across restart, progress calculations, grade math, and both rule-based helpers.

## Backend completion checklist

- [x] Subjects, tasks, notes, quiz attempts, grades, and focus sessions persist in local SQLite.
- [x] A seeded fictional demo can be reset to a known state; grade examples migrate once for an existing demo database.
- [x] Progress and seven-day focus totals are calculated from saved records.
- [x] Study-plan and practice-focus results respond to actual tasks, quiz results, time, or typed topics.
- [x] Grade endpoints validate scores/weights and calculate current grades plus remaining-weight estimates.
- [x] Invalid and missing-record requests use understandable client errors; API failures do not expose internals.
- [x] No API keys or real personal information are exposed to the browser.

# Plan 2 — Frontend

## Frontend outcome

Deliver a responsive, easy-to-understand study space with at least three working screens for subjects, work tracking, and learning. Every screen should connect to the same student data and make the next useful action obvious.

## F1. App shell and design foundation

1. Create the React/TypeScript/Vite app and a typed API client for relative `/api` routes.
2. Set up a clear navigation structure that works on mobile and desktop.
3. Define a small visual system: typography, spacing, subject colors, buttons, form fields, status/priority badges, cards, and focus states.
4. Use consistent loading, empty, success, and error states; don't show fake success when an API call fails.
5. Use only a small amount of fictional demo profile data. Make “how to start” instructions understandable in under a minute.

**Deliverable:** navigable shell with working route structure and API connection.

## F2. Level 1 screens

### Screen A — Home / Today

- Show today's tasks, upcoming deadlines/exams, and a compact progress summary.
- Add a prominent **“What should I study now?”** action.
- Ask for available time and optionally a subject, then call the backend study-plan endpoint.
- Display the recommendation, why it was selected, and a direct action to open the related task or learning material.
- Include a visible, plain-language note that AI can make mistakes.

### Screen B — Subjects & Work

- Show subject cards with color, next deadline, and open-work count.
- Allow the student to add/edit a subject and add a task with due date, subject, priority, and estimated effort.
- Show task status and allow marking a task complete.
- Add useful filters for subject and status plus sorting by due date.
- Start with a clear list view; add board/calendar views only after the basic interactions work.
- Confirm destructive actions and provide helpful validation for missing titles/dates.

### Screen C — Learn

- Let the student choose a subject and read a short, reviewed sample note or their own note.
- Provide one working learning activity: a short quiz or flashcards.
- After an answer, show feedback; on completion, save the score to the backend.
- Make it easy to move from a weak quiz topic back to the relevant note or subject.

These three screens satisfy the main Level 1 coverage. Keep the AI feature separate from fixed sample quiz content: the study recommendation must be generated from the student's current input/data.

## F3. Level 2 screens and enhancements

### Progress / Grade Tracker

- Show completed vs. open tasks, quiz results, and focus minutes from the API.
- Add per-subject progress and a simple, readable 7- or 14-day view if there is enough data.
- Let the student enter assessment scores, course-weight percentages, and optional assessment dates.
- Show the weighted current grade and an estimate of the average required on remaining course weight to reach a chosen target. Explain the calculation and label it as a what-if, not a prediction.
- Keep per-subject entered weights at or below 100% and validate score/weight inputs on the API.

### Personalization and persistence

- Support catalog-selected CAIE O Level subjects plus student-entered dates, priorities, and study goals.
- Confirm that data is still present after refreshing the page.
- Persist large-text/high-contrast preferences and an active focus timer in this browser; keep saved school work in SQLite.
- Use browser storage only for lightweight preferences or temporary UI state; the backend remains the source of truth for saved tasks, assessments, and scores.

## F4. AI interaction details

- Keep the request form short: available minutes, optional subject, and optional goal.
- Show a loading state while the backend decides; handle “no recommendation” and server errors clearly.
- Display the actual reason returned by the service, not a frontend-generated fixed explanation.
- Add a “try again with a different time/subject” action so users can see that different inputs can produce different recommendations.
- Label AI-assisted results and show the mistake/verification notice near them.

## F5. Accessibility, responsive behavior, and frontend tests

- Use semantic headings, labels, buttons, and form controls; support keyboard navigation and visible focus.
- Maintain readable contrast and do not rely on color alone for status or priority.
- Test narrow mobile widths as well as desktop; keep primary navigation and task actions easy to reach.
- Provide the selected large-text and high-contrast controls; persist those display preferences locally.
- Test important flows: add subject → add task → request recommendation → study/quiz → save score → see progress.
- Verify loading, empty, validation, network-error, and success states.

## F6. Level 3 stretch features selected by the user

- **Student account security:** registration/login, password hashing, remembered sessions, data isolation, and logout. Do not add teacher/parent views or roles.
- **Study-habit charts:** graph the last seven days of persisted focus minutes and provide a screen-reader-friendly text/table equivalent.
- **Accessibility controls:** offer large text and high contrast; keep semantic labels, keyboard focus, and responsive layouts.
- **Multiple coordinated AI features:** retain the explainable study-plan helper and add the rule-based practice-focus helper. Adaptive practice uses student input or the latest missed topic to select only team-checked questions; saved results feed future recommendations.
- **Focus Mode:** time real study sessions against optional subjects/tasks; save elapsed time only on explicit finish, then update progress charts.
- **Hard Mode:** provide a separate set of checked harder questions with a 60-second client timer; allow completed answers to be saved when time expires.
- Preserve weekly coaching schedules and show overlap warnings without blocking task creation.

## Frontend completion checklist

- [x] Level 1 screens exist for Today, Subjects, Work, and Learn.
- [x] Grade Tracker shows current weighted grades and a target-grade estimate based on remaining course weight.
- [x] Student-only screens, account registration/login, seven-day focus charts, large-text/high-contrast controls, Focus Mode, adaptive practice, and Hard Mode are implemented.
- [x] Coaching schedules are retained and task overlaps remain warnings, not blockers.
- [x] Add nine jsdom-based React user-journey tests for role/accessibility settings, subject/task/coaching workflows, study recommendations, grade tracking, notes/quizzes, Focus Mode, and Hard Mode.
- [ ] Complete a visual browser walkthrough at desktop and mobile widths; a full browser engine is not installed in this environment.
- [ ] Confirm the entire demo flow against a clean local database in a real browser and refresh/restart once more.
- [x] AI limitations and the non-predictive grade-estimate wording are visible in the UI.

# Integration plan

1. Agree on the API request/response shapes before implementing screens in parallel.
2. Build the server health endpoint and frontend shell first; confirm the browser uses relative `/api` paths.
3. Integrate subject and task CRUD before styling secondary features.
4. Connect the learning activity and saved quiz attempts; then build progress from real API results.
5. Add the study-plan endpoint and its UI together so inputs, ranking reasons, and errors stay aligned.
6. Test the complete student demo on a clean seeded database, then refresh/restart and confirm persistence.
7. Verify the selected Level 2 and Level 3 features together: grade math, focus persistence, weekly chart totals, read-only role behavior, adaptive question selection, and Hard Mode timeout handling.

## Scope guardrails

**Core:** subjects, work/deadlines, notes and reviewed quizzes, the explainable study helper, clear instructions, safe sample data, and persistence.

**Current scope:** real student accounts, isolated student records, grade tracking, progress/habit charts, accessibility controls, a coordinated practice helper, Focus Mode, and Hard Mode. Keep the experience understandable and explainable.

**Defer:** public deployment, push notifications, chat rooms, shared documents, live video integrations, and unnecessary external AI/API dependencies.
