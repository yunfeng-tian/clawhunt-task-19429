/**
 * SQLite connection + deterministic seed data for the mini task board.
 *
 * Seed rules (fixed, no randomness, no clock):
 *   - 60 tasks, id 1..60
 *   - status = STATUSES[(i - 1) % 4]   -> todo, in_progress, done, blocked, todo, ...
 *   - project = PROJECTS[(i - 1) % 5]  -> alpha, bravo, charlie, delta, echo, alpha, ...
 *   - title = SUBJECTS[(i - 1) % 10] + ' #' + i
 *   - created_at = 2026-01-01T00:00:00Z + (i - 1) hours (updated_at = created_at)
 */
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

export const STATUSES = ['todo', 'in_progress', 'done', 'blocked'];
export const PROJECTS = ['alpha', 'bravo', 'charlie', 'delta', 'echo'];
export const TOTAL_TASKS = 60;

const SUBJECTS = [
  '登录页表单校验',
  '任务卡片拖拽排序',
  '批量导入任务',
  '任务截止日期提醒',
  '成员权限设置',
  '任务评论与回复',
  '项目切换器',
  '搜索框联想',
  '任务归档',
  '导出报表',
];

const SCHEMA = `
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL,
  project TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project);
CREATE INDEX IF NOT EXISTS idx_tasks_created ON tasks(created_at DESC, id DESC);
`;

export function seedIfEmpty(db) {
  const existing = db.prepare('SELECT COUNT(*) AS c FROM tasks').get();
  if (existing.c > 0) return;

  const insert = db.prepare(
    'INSERT INTO tasks (id, title, description, status, project, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  const base = Date.UTC(2026, 0, 1, 0, 0, 0);

  const run = db.transaction(() => {
    for (let i = 1; i <= TOTAL_TASKS; i++) {
      const status = STATUSES[(i - 1) % STATUSES.length];
      const project = PROJECTS[(i - 1) % PROJECTS.length];
      const subject = SUBJECTS[(i - 1) % SUBJECTS.length];
      const ts = new Date(base + (i - 1) * 3600 * 1000).toISOString();
      insert.run(i, `${subject} #${i}`, `第 ${i} 号任务：${subject}（${project} 项目）`, status, project, ts, ts);
    }
  });
  run();
}

/**
 * Open (and if needed create + seed) the SQLite database.
 * `dbPath === ':memory:'` is supported for tests.
 */
export function openDb(dbPath = ':memory:') {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.exec(SCHEMA);
  seedIfEmpty(db);
  return db;
}
