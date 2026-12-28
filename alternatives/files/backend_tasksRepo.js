/**
 * Alternative correct implementation of listTasks() — used ONLY to prove that the verifier
 * accepts a different correct implementation (never written into the initial workspace).
 *
 * Difference from the reference solution:
 *   - the reference solution runs a second `SELECT COUNT(*) ... WHERE ...` query;
 *   - this implementation derives `total` from a window function (COUNT(*) OVER ()) over the
 *     filtered result set, falling back to a COUNT query only when the requested page is empty.
 *   Filters, ordering (`created_at DESC, id DESC`), paging and the response shape are identical.
 */
const COLUMNS =
  'id, title, description, status, project, created_at AS createdAt, updated_at AS updatedAt';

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

  const rows = db
    .prepare(
      `SELECT ${COLUMNS}, COUNT(*) OVER () AS _total FROM tasks ${whereSql} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
    )
    .all(...params, pageSize, offset);

  const total =
    rows.length > 0
      ? rows[0]._total
      : db.prepare(`SELECT COUNT(*) AS c FROM tasks ${whereSql}`).get(...params).c;

  const items = rows.map(({ _total, ...rest }) => rest);

  return { items, total, page, pageSize };
}

export function getTask(db, id) {
  return db.prepare(`SELECT ${COLUMNS} FROM tasks WHERE id = ?`).get(id) ?? null;
}
