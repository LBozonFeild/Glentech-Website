# Studyline

Studyline is a local-first study planner for Cambridge O Level students. It brings subject work, deadlines, weekly commitments, notes, practice, grades, focus sessions, progress, and optional AI study support together in one private student workspace.

## Get started

**Requirements:** Node.js 22.5 or newer and npm.

```sh
npm install
npm run dev
```

Open **http://localhost:3001**. The web app runs on port 3001 and forwards `/api` requests to the local API on port 3002. Keep the terminal running while you use Studyline; it shows API errors and restarts the API when server files change.

For a ready-to-explore local demo, sign in with:

- **Handle:** `studyspace_demo`
- **Password:** `StudySpaceDemo2026!`

Or choose **Create account** to make a separate local workspace. Do not store personal or sensitive information in the shared demo account. To disable the demo account, set `ENABLE_DEMO_ACCOUNT=false` before starting the server.

## Features

- Organize tasks, notes, exam dates, and weekly study goals by Cambridge O Level subject.
- Plan study sessions and add recurring coaching or school hours; overlapping commitments are shown as warnings.
- Record weighted assessments and see a current-grade estimate and a what-if target calculation.
- Practise with reviewed sample quizzes, adaptive topic selection, timed Hard Mode, and note-based flashcards.
- Optionally use Gemini for a note-grounded practice set, an explanation of a saved note, teach-back feedback, or a short study-plan coaching note.
- Track focus sessions and review progress across tasks, quizzes, grades, and study time.
- Customize themes, accent colors, text size, contrast, and the bundled OpenDyslexic font.

## Timing inputs

Enter times using the browser's time picker in **hours and minutes** (for example, `16:30`). Seconds are not needed. Times are saved in 24-hour `HH:mm` format.

## Optional Gemini features

Gemini is optional. Without an API key, rule-based study suggestions, reviewed quizzes, and the rest of the app continue to work. To enable Gemini features, add a key in **Settings**. The key stays in this browser's local storage and is sent to the local API only when you request a Gemini feature; it is not saved with your account or included in the request URL. Only the selected saved note or relevant study context is sent for the feature you choose. AI output can be wrong, so check it against your notes and class materials.

Never paste an API key into source code or commit it to the repository. If a key has been shared publicly or in a chat, revoke it and create a replacement.

## Checks

```sh
npm test
npm run build
```

`npm test` runs the React/jsdom UI tests and the Node backend tests. The optional browser layout check requires the app to be running in one terminal:

```sh
npm run visual:check
```

On macOS or Windows, install Playwright's Chromium once if needed with `npx playwright install chromium`. Set `PLAYWRIGHT_EXECUTABLE_PATH` to use another local Chromium binary.

## Data and privacy notes

- The API stores local study data in `data/study-space.sqlite` using Node's built-in SQLite module. The database is ignored by Git. Deleting this file resets local accounts and study records.
- Passwords are hashed with Node's `crypto.scrypt`; they are not stored in plain text. Accounts use a unique handle, and this local app does not collect email or provide password recovery.
- Session tokens are generated randomly; only their SHA-256 hashes are stored in SQLite. Sign out to revoke a session. Avoid shared devices and do not use the demo account for private information.
- Each student's subjects and study records belong to that account. Removing a subject with linked work is blocked to prevent accidental data loss.
- The server listens on `127.0.0.1` by default. This repository is intended for local use and has not been prepared for public production hosting.

## Project commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local web app and API |
| `npm test` | Run UI and backend tests |
| `npm run build` | Type-check and build the web app |
| `npm run visual:check` | Check key screens at a range of browser widths |
