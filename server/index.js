import path from 'node:path';
import { createApp } from './app.js';
import { createDatabase } from './database.js';
import { ensureDemoAccount } from './demo-account.js';

const port = Number(process.env.PORT || 3002);
const host = process.env.HOST || '127.0.0.1';
const databasePath = process.env.DB_PATH || path.resolve(process.cwd(), 'data', 'study-space.sqlite');
const db = createDatabase(databasePath);
await ensureDemoAccount(db);
const app = createApp(db);

const server = app.listen(port, host, () => {
  console.log(`StudySpace API listening on ${host}:${port}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
