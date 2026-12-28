/**
 * Data access for tasks.
 */
const COLUMNS =
  'id, title, description, status, project, created_at AS createdAt, updated_at AS updatedAt';

/**
 * List tasks with optional status / project filters and offset pagination.
 *
 * @param {import('better-sqlite3').Database} db
 * @param {{ status: string | null, project: string | null, page: number, pageSize: number }} query
 * @returns {{ items: object[], total: number, page: number, pageSize: number }}
 */
export function listTasks(db, { status, project, page, pageSize }) {
  const where = [];
  const params = [];
  if (status) {
    where.push('status = ?');
    params.push(status);
  }
  if (project) {
    where.push('project = ?');
    params.push(project);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const offset = (page - 1) * pageSize;

  const items = db
    .prepare(
      `SELECT ${COLUMNS} FROM tasks ${whereSql} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
    )
    .all(...params, pageSize, offset);

  const total = db.prepare('SELECT COUNT(*) AS c FROM tasks').get().c;

  return { items, total, page, pageSize };
}

export function getTask(db, id) {
  return (
    db.prepare(`SELECT ${COLUMNS} FROM tasks WHERE id = ?`).get(id) ?? null
  );
}
