import { createApp } from '../server/app.js';
import { createDatabase } from '../server/database.js';
import { ensureDemoAccount } from '../server/demo-account.js';
import { createVercelApiHandler } from '../server/vercel-handler.js';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Temporary per-function-instance SQLite storage allows multiple accounts and
// sessions to survive warm invocations. Vercel may recycle the instance or route
// requests to another instance, so this is a demo-only, non-durable database.
const db = createDatabase(join(tmpdir(), 'study-space.sqlite'));
await ensureDemoAccount(db);

const app = createApp(db);
export default createVercelApiHandler(app);
