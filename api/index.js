import { createApp } from '../server/app.js';
import { createDatabase } from '../server/database.js';
import { ensureDemoAccount } from '../server/demo-account.js';
import { createVercelApiHandler } from '../server/vercel-handler.js';

// Vercel function instances have ephemeral filesystems. Keep this demo-only
// database in memory; it resets when the function instance is recycled.
const db = createDatabase(':memory:');
await ensureDemoAccount(db);

const app = createApp(db);
export default createVercelApiHandler(app);
