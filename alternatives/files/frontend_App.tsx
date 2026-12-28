import { useEffect, useRef, useState } from 'react';
import { fetchTasks } from './api';
import type { TaskPage } from './api';

/**
 * Alternative correct implementation — used ONLY to prove that the verifier accepts a different
 * correct implementation (never written into the initial workspace).
 *
 * Difference from the reference solution:
 *   - the reference solution cancels the previous request with an AbortController and passes a
 *     signal into fetchTasks();
 *   - this implementation does not touch api.ts at all: every effect run takes a monotonically
 *     increasing sequence number and a response is applied only while it is still the latest one.
 *   Both fixes reset the page to 1 when a filter changes.
 */

export const PAGE_SIZE = 10;

const STATUS_OPTIONS = [
  { value: '', label: '全部状态' },
  { value: 'todo', label: '待办' },
  { value: 'in_progress', label: '进行中' },
  { value: 'done', label: '已完成' },
  { value: 'blocked', label: '已阻塞' },
];

const PROJECT_OPTIONS = [
  { value: '', label: '全部项目' },
  { value: 'alpha', label: 'Alpha' },
  { value: 'bravo', label: 'Bravo' },
  { value: 'charlie', label: 'Charlie' },
  { value: 'delta', label: 'Delta' },
  { value: 'echo', label: 'Echo' },
];

const EMPTY_PAGE: TaskPage = { items: [], total: 0, page: 1, pageSize: PAGE_SIZE };

export default function App() {
  const [status, setStatus] = useState('');
  const [project, setProject] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<TaskPage>(EMPTY_PAGE);
  const [error, setError] = useState<string | null>(null);
  const requestSeq = useRef(0);

  useEffect(() => {
    const seq = ++requestSeq.current; // only the latest request may update the view
    setError(null);
    fetchTasks({ status, project, page, pageSize: PAGE_SIZE })
      .then((res) => {
        if (seq === requestSeq.current) setData(res);
      })
      .catch((err: unknown) => {
        if (seq === requestSeq.current) setError(String(err));
      });
  }, [status, project, page]);

  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));

  return (
    <main className="board">
      <h1>迷你任务看板</h1>

      <section className="filters">
        <label>
          状态
          <select
            data-testid="status-filter"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          项目
          <select
            data-testid="project-filter"
            value={project}
            onChange={(e) => {
              setProject(e.target.value);
              setPage(1);
            }}
          >
            {PROJECT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section className="summary">
        <span data-testid="total-count">共 {data.total} 条</span>
        <span data-testid="page-info">
          第 {data.page} / {totalPages} 页
        </span>
      </section>

      {error ? (
        <p data-testid="error-state">加载失败：{error}</p>
      ) : data.items.length === 0 ? (
        <p data-testid="empty-state">暂无任务</p>
      ) : (
        <ul data-testid="task-list" className="task-list">
          {data.items.map((t) => (
            <li key={t.id} data-testid={`task-item-${t.id}`}>
              <span className="task-title">{t.title}</span>
              <span className="task-meta">
                {t.project} · {t.status}
              </span>
            </li>
          ))}
        </ul>
      )}

      <nav className="pager">
        <button
          data-testid="prev-page"
          disabled={page <= 1}
          onClick={() => setPage(page - 1)}
        >
          上一页
        </button>
        <button
          data-testid="next-page"
          disabled={page >= totalPages}
          onClick={() => setPage(page + 1)}
        >
          下一页
        </button>
      </nav>
    </main>
  );
}
