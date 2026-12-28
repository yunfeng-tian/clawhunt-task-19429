/**
 * Entry point: node src/server.js
 *
 * Environment:
 *   PORT     listening port (default 3000)
 *   DB_PATH  SQLite file path (default: <backend>/data/tasks.db)
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.js';
import { createApp } from './app.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

const port = Number(process.env.PORT) || 3000;
const dbPath = process.env.DB_PATH || path.join(root, 'data', 'tasks.db');

const db = openDb(dbPath);
const app = createApp(db);

app.listen(port, '127.0.0.1', () => {
  console.log(`task-board backend listening on http://127.0.0.1:${port} (db: ${dbPath})`);
});
