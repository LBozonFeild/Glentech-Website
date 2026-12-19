# StudySpace

A student-focused study planner built for the GlenTech AI Hackathon. StudySpace brings subjects, deadlines, weekly commitments, notes, reviewed quizzes, weighted grade tracking, focus-time logging, progress charts, and an explainable study helper into one place. The student account and its workspace are private to that account; there are no teacher or parent views.

## Run locally

Requirements: Node.js 22.5 or newer and npm.

```sh
npm install
npm run dev
```

Open `http://localhost:3001`. The API runs on port `3002` and is reached through the `/api` development proxy. StudySpace is intended to run locally; the project is not configured as a public production service.

```sh
npm test
npm run build
```

`npm test` runs the React/jsdom user-journey tests, API error-diagnostic tests, and backend, subject-catalog, and SQLite tests. The UI tests exercise account registration, logout, expired-session handling, the focused Today dashboard, upcoming exam countdowns, accessible controls, appearance preferences, CAIE O Level subject selection, task/coaching forms, recommendations, grades, note-based flashcards and quizzes, focus timing, and Hard Mode timeout behavior.

## Student accounts and data safety

StudySpace has real, server-backed student registration and sign-in. The API requires a valid session for all study data; only health and account-session endpoints are public. The desktop sign-in panel sits on the right at about 38% of the viewport, and the account form fills the mobile screen.

For local, Arena preview, and Vercel demos, sign in with handle **studyspace_demo** / **StudySpaceDemo2026!**. The writable shared demo account is initialized with its own sample workspace. It is enabled by default in development and on Vercel; elsewhere, it is disabled when `NODE_ENV=production` unless `ENABLE_DEMO_ACCOUNT=true`. Set `ENABLE_DEMO_ACCOUNT=false` to disable it. Do not use the shared demo account for private information.

- **Passwords are not stored in plain text.** This Node built-in implementation uses `crypto.scrypt` with a unique 16-byte salt, 64-byte derived key, and `N=2^17`, `r=8`, `p=1` (about 128 MiB of memory), matching OWASP's scrypt fallback profile. OWASP prefers Argon2id where available; review the choice before wider deployment. Registration requires at least 10 characters. See the [OWASP Password Storage Cheat Sheet](https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/Password_Storage_Cheat_Sheet.md).
- **Sessions are server-backed.** The browser receives a cryptographically random 256-bit session token; only a SHA-256 hash is stored in SQLite. Cookies use HttpOnly and SameSite=Lax locally. Arena's embedded `.e2b.app` preview adds SameSite=None, Secure, and Partitioned; if the browser still blocks embedded cookies, the preview also uses the opaque token as a Bearer credential stored in origin-scoped browser storage. That fallback is only issued for the preview and follows the same expiry and sign-out revocation rules. For this demo, sessions remain valid until sign-out and use persistent HttpOnly cookies with a ten-year maximum age. Browsers may clear cookies sooner. Do not use this setting for sensitive accounts or on shared devices. See the [OWASP Session Management Cheat Sheet](https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/Session_Management_Cheat_Sheet.md).
- **Each account has a separate workspace.** Subjects belong to one student, and tasks, notes, quizzes, grades, coaching times, and focus sessions are only returned or changed through that student's records. New accounts receive their own starter workspace. One student's IDs and records cannot be used to read or modify another student's data.
- **Subjects are limited to Cambridge O Level.** The picker uses the names and syllabus codes from Cambridge International's [official O Level subject index](https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-upper-secondary/cambridge-o-level/subjects/), checked on 14 December 2026. The same catalog is enforced for subject creation and renaming by the API; free-text names and IGCSE/other qualification subjects are rejected. Existing non-catalog subjects are archived, not deleted, during database migration so their related study data is preserved.
- **Legacy demo data is not reassigned.** When an older shared database is opened, existing rows are migrated as unowned and are not exposed through student APIs. The database cannot infer which new account should own old shared demo records.
- **No surprise mass deletion.** Deleting a subject that still has tasks, notes, grades, quiz attempts, or coaching times is rejected with `409 Conflict`, so one `DELETE` cannot unexpectedly erase a student's work.
- **Server-authoritative focus time.** Focus sessions are started with `POST /api/focus-sessions/start`, which records the start time on the server and returns an opaque token. Study time is calculated by the server when the student finishes.
- **Request limits.** Mutating requests are rate-limited; login and registration have tighter limits. Each record type has a cap, and request bodies over 64 KB are rejected with `413`.

The API binds to `127.0.0.1` by default. Do not expose it publicly without a production deployment review (including TLS, backups, account recovery, operational rate limiting, and privacy requirements). Accounts use a unique handle and password; no email address is collected. There is no password-recovery flow in this local project.

## Vercel demo deployment

`vercel.json` builds the Vite app as static files and routes `/api/*` through one Node.js function. Vercel uses a temporary SQLite database under the function instance's `/tmp` directory, so multiple accounts can register and sign in while that instance is warm. The database is not shared between instances and is erased when an instance is recycled; accounts and study changes can disappear or an account may appear to sign out if requests reach a different instance. This is a temporary demo arrangement only, not reliable multi-account production storage. Vercel must use Node.js 22.5 or newer for the built-in `node:sqlite` module. Connect a persistent shared database before relying on accounts or study data.

## Browser visual check

With `npm run dev` running, use a second terminal to run:

```sh
npm run visual:check
```

The browser check first verifies the sign-in and registration layouts at desktop, tablet, and phone widths (1440, 1024, 768, 390, 360, and 320 pixels): the desktop panel uses roughly 30–40% of the viewport on the right, while mobile authentication fills the screen. It then signs in and visits all six student screens at those widths, checking that navigation is accessible and layouts do not overflow. It also checks the shared bundled handwritten font, Paper & Ink's torn notebook surfaces and dotted rules, footer placement on the short Today view, page transitions and reduced-motion support, alternate themes, large text/high contrast, the accessible focus chart, and browser errors. Desktop and phone screenshots are saved in `.arena/visual-check/` and are not tracked by Git. Linux uses the bundled Chromium; on macOS or Windows, install Playwright's browser once with `npx playwright install chromium` before running the check. Set `PLAYWRIGHT_EXECUTABLE_PATH` to use a different local Chromium binary.

## What works

- Select CAIE O Level subjects from the official syllabus-coded catalog, set optional exam dates and weekly study-minute goals, then add tasks and notes; complete or reopen tasks; and filter work by subject.
- Add recurring weekly commitments. Study plans that overlap them are saved with a warning, never blocked.
- Record assessment scores, course-weight percentages, and optional dates. The tracker shows weighted current grades and estimates the average needed on remaining course weight to reach a chosen target. This is a what-if calculation based on entered values—not a prediction. Assessment weights for a subject may total up to 100%.
- Use checked Mathematics (Syllabus D) and Biology quizzes. Adaptive practice uses a typed topic or the most recently missed quiz topic to select from the reviewed question bank. Hard Mode uses separate checked questions and a 60-second timer; completed answers can be saved after time expires.
- Turn saved notes into recall-and-reveal flashcards, self-rate recall, and review recent quiz accuracy by topic in Progress. Today also surfaces the next three subject exam dates with direct links to review.
- Use Focus Mode to track an actual study session against an optional subject or task. Time is logged only when the student finishes and saves the session.
- Review progress from saved tasks, quiz attempts, grades, and focus sessions, including an accessible seven-day focus chart.
- Choose Paper & Ink (the default notebook theme, with ruled pages, binder holes, ragged paper edges, and subtle paper texture), Blue Graph, Rosewood, or Dark mode. Choose the locally bundled OpenDyslexic font, adjust the accent color, or enable large text and high contrast. Display preferences and each student's active timer are stored in the current browser; study records and sessions are stored in local SQLite.

The Study Helper and practice-focus helper combine explainable rules with an optional Gemini coaching note. Without a key, the helper works locally from open tasks, due dates, priorities, available time, recent quiz performance, and saved school/coaching conflicts; it builds a time-bounded session plan of up to three tasks, surfaces the latest missed quiz topic, and links to reviewed practice. To opt in, add your Gemini API key under Settings. The key is stored in this browser's local storage and sent to the StudySpace API only when you request a Gemini feature; it is not saved to the account database. The selected task, rationale, subject, and quiz review topic can be sent to Google Gemini for a short coaching note. From Learn, you can also generate a three-question practice set grounded in up to five of that subject's saved notes and its latest missed quiz topic; those note excerpts are sent to Gemini only after you choose that action. Remove the key at any time to return to rules-only mode. Gemini output may be inaccurate, and reviewed quizzes remain fixed sample content—check generated answers against class materials.

## Local storage

The API uses Node's built-in SQLite module and stores the database at `data/study-space.sqlite`. Node currently marks this built-in API experimental, so an experimental-feature warning in the server terminal is expected. The database is ignored by Git. Removing that file resets local accounts, sessions, and study data; the next server start creates an empty database, and the next account receives its own starter workspace.
