/**
 * Express application for the mini task board API.
 *
 *   GET /api/health
 *   GET /api/tasks?status=&project=&page=&pageSize=
 *   GET /api/tasks/:id
 */
import express from 'express';
import { STATUSES, PROJECTS } from './db.js';
import { listTasks, getTask } from './tasksRepo.js';

export const DEFAULT_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 50;

const STATUS_SET = new Set(STATUSES);
const PROJECT_SET = new Set(PROJECTS);

/** Returns the fallback for an absent/empty value, a positive integer, or null when invalid. */
function parsePositiveInt(raw, fallback) {
  if (raw === undefined || raw === '') return fallback;
  const s = String(raw);
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n < 1) return null;
  return n;
}

export function createApp(db) {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/tasks', (req, res) => {
    const rawStatus = req.query.status;
    const rawProject = req.query.project;
    const status = rawStatus === undefined || rawStatus === '' ? null : String(rawStatus);
    const project = rawProject === undefined || rawProject === '' ? null : String(rawProject);

    if (status !== null && !STATUS_SET.has(status)) {
      return res.status(400).json({ error: 'invalid status' });
    }
    if (project !== null && !PROJECT_SET.has(project)) {
      return res.status(400).json({ error: 'invalid project' });
    }

    const page = parsePositiveInt(req.query.page, 1);
    if (page === null) return res.status(400).json({ error: 'invalid page' });

    const pageSize = parsePositiveInt(req.query.pageSize, DEFAULT_PAGE_SIZE);
    if (pageSize === null || pageSize > MAX_PAGE_SIZE) {
      return res.status(400).json({ error: 'invalid pageSize' });
    }

    res.json(listTasks(db, { status, project, page, pageSize }));
  });

  app.get('/api/tasks/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ error: 'invalid id' });
    }
    const task = getTask(db, id);
    if (!task) return res.status(404).json({ error: 'not found' });
    res.json(task);
  });

  return app;
}
