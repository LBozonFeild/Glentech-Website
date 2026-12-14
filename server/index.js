import path from 'node:path';
import { createApp } from './app.js';
import { createDatabase } from './database.js';

const port = Number(process.env.PORT || 3002);
const databasePath = process.env.DB_PATH || path.resolve(process.cwd(), 'data', 'study-space.sqlite');
const db = createDatabase(databasePath);
const app = createApp(db);

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`StudySpace API listening on 0.0.0.0:${port}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
