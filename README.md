# Studyline

**Team Apple Juice**

Arena and ChatGPT were used as AI tools during the creation of Studyline, including for coding assistance, documentation, and troubleshooting. The team reviewed and tested the project.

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

## Hackathon project questions

1. **Who is your student, and what do they struggle with?** Our student is a Cambridge O Level student managing homework, tests, and exam dates across several subjects. Work and notes can be scattered, deadlines are easy to miss, and it can be hard to decide what to study next. Studyline brings tasks and study materials together in one place.

2. **How do the parts of your study space work together?** The student adds subjects, exam dates, tasks, notes, and weekly commitments. They can plan work around those commitments, study from notes with flashcards or quizzes, and log focus sessions. Progress brings together saved tasks, quiz results, grades, and focus time. Study Helper uses open work and recent practice to suggest a next step.

3. **What does your AI feature do, and how does it decide?** Studyline combines rule-based study guidance with optional Gemini features. The rule-based helper uses open tasks, due dates, priorities, available study time, recent quiz results, and schedule conflicts to make an explainable, time-bounded plan. When a student explicitly requests a Gemini feature—such as explaining a saved note or generating practice questions from notes—only the selected study material and relevant context are sent to Gemini for a response.

4. **What are the limits of your AI? When could it be wrong?** Gemini can misunderstand a note, miss class context, or give incorrect answers. Generated questions and explanations should be checked against class materials. Gemini features need a valid API key, an internet connection, and service availability. Rule-based plans are suggestions based on student-entered information, not guarantees or predictions. The reviewed quiz bank currently covers selected Mathematics and Biology topics, not every O Level subject.

5. **What did AI tools help you build, and what did your team do yourselves?** Arena and ChatGPT assisted with coding, feature integration, troubleshooting, documentation, and tests. Team Apple Juice chose the project direction and features, reviewed the AI-assisted work, and tested the application. Team members should be credited for their specific contributions in the final submission.

6. **What would you add with one more week?** We would expand the reviewed question bank to more O Level subjects, test the app with more students, and improve study planning based on their feedback. We would also strengthen reliability and data storage before using the app beyond a local demo.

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
