# Four-Day Work Split — Two People

This plan divides the work between **Person A (Backend)** and **Person B (Frontend)** for four working days. Both can use AI coding tools, but should review and test generated code and keep the final implementation explainable. The repository currently has no application source code, so Day 1 includes project setup. Assume fictional sample data only—no real student names, passwords, or photos.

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
- Scaffold the Node/TypeScript/Express server and SQLite connection.
- Write down the first-pass data shapes for subjects, tasks, notes, quiz attempts, and progress.
- Implement `GET /api/health` and a seed/reset script with fictional demo records.

**Person B — Frontend**
- Scaffold the React/TypeScript/Vite app.
- Create the navigation and page shells for Subjects, Work, and Learn; add a simple responsive design foundation.
- Create a typed API client using relative `/api` paths. Use a temporary mock adapter only if needed.

**Together**
- Agree the demo user, example subjects/tasks, and request/response contract for the endpoints listed below.
- End-of-day check: both apps start locally; frontend can reach the backend health endpoint; no real personal data or secrets are committed.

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
- Polish the complete demo flow; add grade-tracker UI only if core requirements are already solid.

**Together**
- Run the app from a clean seeded state and rehearse: add/select a subject → create a task → ask what to study with a time limit → use the learning activity → save a result/complete the task → show progress.
- Confirm the AI responds to actual input, data stays after refresh, sample data is fictional, and the team can explain how the recommendation works.

## Four-day scope guardrails

**Must finish:** three working screens for Subjects, Work, and Learn; task/subject data; one input-sensitive AI helper; clear instructions; safe sample data; and a complete demo flow.

**Target if the core is on schedule:** persistence, a progress view, and basic personalization. These strengthen Level 2.

**Only if ahead:** grade tracker/projection, focus timer, calendar/board view, PWA/offline mode, themes, advanced charts, or multiple AI features.

**Defer:** authentication, real student data, teacher/parent accounts, chat rooms, shared documents, live video integrations, and unnecessary external AI/API dependencies.

---

# Implementation Plan — Backend & Frontend

This is a greenfield plan: the repository currently contains the hackathon guide and planning documents, but no application source code. It assumes a single-student demo using fictional sample data, with no login or real personal information. Build Level 1 first, then add Level 2 features if time permits.

## Recommended MVP architecture

| Area | Recommendation | Why |
|---|---|---|
| Frontend | React + TypeScript + Vite | Fast iteration for a small multi-screen web app; typed API contracts. |
| Backend | Node.js LTS + Express + TypeScript | A small REST API for persistence and the dynamic study helper. |
| Database | SQLite | Simple persistent storage without operating a separate database service. |
| API boundary | Relative `/api` routes | Lets the browser use same-origin requests and avoids hardcoded `localhost` URLs. |
| AI feature | Explainable, input-sensitive study recommendation rules for the first version | The guide allows a simple rules-based AI if it responds to actual student input and the team can explain its decisions. An LLM can be added behind the same service interface later. |

If the team chooses a different stack, keep the same product scope and API/data contracts.

# Plan 1 — Backend

## Backend outcome

Provide reliable storage for subjects, tasks, notes, quiz attempts, and progress, plus one working study recommendation feature that changes when the student's real task data, time, or performance changes.

## B1. Bootstrap and boundaries

1. Create the Node/TypeScript server, Express app, SQLite connection, and migration/seed setup.
2. Use a single demo profile with fictional values; do not implement registration, passwords, or real-user accounts for this hackathon MVP.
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
- **GradeItem (Level 2):** `id`, `subjectId`, `name`, `score`, `weight`, optional assessment date.

Use stable IDs and ISO-formatted timestamps. Enforce that linked records refer to an existing subject. Persist tasks and scores so they remain after refresh. Start with a migration and a small seed script rather than depending on in-memory sample arrays.

## B3. REST API

Implement and test the core endpoints in this order:

1. `GET/POST /api/subjects` and `PATCH/DELETE /api/subjects/:id`.
2. `GET/POST /api/tasks`, `PATCH/DELETE /api/tasks/:id`; support filters such as subject, status, and due-date range.
3. `GET/POST /api/notes` and `PATCH/DELETE /api/notes/:id`.
4. `POST /api/quiz-attempts` and `GET /api/quiz-attempts?subjectId=...`.
5. `GET /api/progress` to calculate task completion, quiz results, and focus totals from persisted records.
6. Level 2: `GET/POST/PATCH/DELETE /api/grades` and a grade/target-score calculation endpoint if the UI needs it.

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

**Optional later AI work:** add quiz generation from a student-entered note/topic behind an `AiProvider` interface. If using an external model, send only the minimum necessary input, handle provider failures, keep secrets server-side, and label generated study content for review. The MVP does not need a live provider if the dynamic rule-based helper is implemented honestly and meets the guide's criteria.

## B5. Safety, privacy, and backend quality

- Use synthetic demo data only; do not collect real names, passwords, or photos.
- Avoid logging note text, AI prompts, or other student-entered content by default.
- Limit request body size and validate input before storing or passing it to an AI service.
- Do not return generated study content as guaranteed fact; the frontend must show the AI disclaimer.
- Keep the database local/simple for the demo; no unnecessary authentication or multi-user access system.
- Test CRUD operations, validation, database persistence across restart, progress calculations, and AI ranking behavior.

## Backend completion checklist

- [ ] Subjects, tasks, notes, and quiz attempts persist after server restart.
- [ ] A seeded demo can be reset to a known state.
- [ ] Progress is calculated from stored data, not a hardcoded chart.
- [ ] Study-plan results respond to actual tasks, quiz results, and selected time.
- [ ] Invalid and missing-record requests produce understandable errors.
- [ ] No API keys or real personal information are exposed to the browser.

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
- Let the student enter assessment scores and weights.
- Show current grade and an optional “what score would I need?” estimate, clearly labelled as a projection based on entered values.

### Personalization and persistence

- Support student-entered subjects, dates, priorities, and study goals.
- Confirm that data is still present after refreshing the page.
- Optional settings: light/dark theme, accent color, text-size/high-contrast choice, and reminder toggles.
- Use browser storage only for lightweight preferences or temporary UI state; the backend remains the source of truth for saved tasks and scores.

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
- Add large-text/high-contrast options if time permits, as stretch accessibility features.
- Test important flows: add subject → add task → request recommendation → study/quiz → save score → see progress.
- Verify loading, empty, validation, network-error, and success states.

## Frontend completion checklist

- [ ] Three usable Level 1 screens exist: subjects/work, learning, and home/AI helper.
- [ ] The main demo flow works without developer tools or manual database edits.
- [ ] The recommendation changes when the student changes relevant inputs/data.
- [ ] Quiz results and task completion update backend-backed progress.
- [ ] Layout works on phone and desktop; forms have clear validation.
- [ ] AI limitations are visible and the UI never presents projections as guarantees.

# Integration plan

1. Agree on the API request/response shapes before implementing screens in parallel.
2. Build the server health endpoint and frontend shell first; confirm the browser uses relative `/api` paths.
3. Integrate subject and task CRUD before styling secondary features.
4. Connect the learning activity and saved quiz attempts; then build progress from real API results.
5. Add the study-plan endpoint and its UI together so inputs, ranking reasons, and errors stay aligned.
6. Test the complete student demo on a clean seeded database, then refresh/restart and confirm persistence.
7. Add optional Level 2/3 ideas only after the Level 1 path is reliable.

## Scope guardrails

**Build first:** subjects, work/deadlines, one learning activity, one dynamic AI helper, clear instructions, sample data, and persistence.

**Build next:** progress view, personalization, grade tracker, focus-time logging, and basic accessibility options.

**Defer unless time remains:** accounts, teacher/parent roles, chat rooms, shared documents, live video integrations, advanced charts, push notifications, and multiple AI features.
