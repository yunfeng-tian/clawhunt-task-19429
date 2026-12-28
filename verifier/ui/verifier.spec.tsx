/**
 * Black-box UI verifier for the task "迷你任务看板：筛选+分页组合漏项与在途请求竞态的缺陷修复".
 *
 * It is copied into workspace/frontend/src/__verifier__/verifier.spec.tsx by run.mjs, so it
 * imports the app through its documented entry (src/App.tsx, default export) and drives it
 * only through the DOM contract in TASK.md (data-testid). `fetch` is replaced by a mock that
 * the test controls (or a deterministic fake server), so the tests never touch the real backend.
 *
 * Test names are prefixed:
 *   "UI-REG " – behaviour that exists in the initial workspace and must keep working;
 *   "UI-NEW " – behaviour required by the task (broken on the initial workspace).
 *
 * Test names, groups and counts are listed in verifier/manifest.json — run.mjs rejects
 * missing, duplicated or unexpected tests.
 */
import { it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';
import App from '../App';

interface TaskLike {
  id: number;
  title: string;
  description: string;
  status: string;
  project: string;
  createdAt: string;
  updatedAt: string;
}

interface PendingCall {
  url: string;
  signal: AbortSignal | null;
  settled: boolean;
  resolve: (body: unknown) => void;
  reject: (err: unknown) => void;
}

const STATUSES = ['todo', 'in_progress', 'done', 'blocked'];
const PROJECTS = ['alpha', 'bravo', 'charlie', 'delta', 'echo'];

function makeTask(id: number, overrides: Partial<TaskLike> = {}): TaskLike {
  const ts = new Date(Date.UTC(2026, 0, 1) + (id - 1) * 3600_000).toISOString();
  return {
    id,
    title: `任务 #${id}`,
    description: `第 ${id} 号任务`,
    status: STATUSES[(id - 1) % 4],
    project: PROJECTS[(id - 1) % 5],
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

const ALL_TASKS: TaskLike[] = Array.from({ length: 60 }, (_, idx) => makeTask(idx + 1));

function jsonResponse(body: unknown) {
  return {
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

function abortError(): unknown {
  const err = new Error('The operation was aborted.');
  err.name = 'AbortError';
  return err;
}

function urlOf(input: unknown): string {
  if (typeof input === 'string') return input;
  const maybe = input as { url?: string } | null;
  return String(maybe?.url ?? input);
}

function parseUrl(url: string) {
  const u = new URL(url, 'http://localhost');
  const num = (raw: string | null, fallback: number) =>
    raw === null || raw === '' ? fallback : Number(raw);
  return {
    path: u.pathname,
    status: u.searchParams.get('status') || null,
    project: u.searchParams.get('project') || null,
    page: num(u.searchParams.get('page'), 1),
    pageSize: num(u.searchParams.get('pageSize'), 10),
  };
}

/** fetch mock whose promises resolve only when the test says so. */
function installControlledFetch() {
  const pending: PendingCall[] = [];
  const fetchMock = vi.fn((input: unknown, init?: { signal?: AbortSignal }) => {
    const url = urlOf(input);
    const signal = init?.signal ?? null;
    return new Promise((resolve, reject) => {
      const entry: PendingCall = {
        url,
        signal,
        settled: false,
        resolve: (body: unknown) => {
          if (entry.settled) return;
          entry.settled = true;
          resolve(jsonResponse(body) as unknown as Response);
        },
        reject: (err: unknown) => {
          if (entry.settled) return;
          entry.settled = true;
          reject(err);
        },
      };
      pending.push(entry);
      if (signal) {
        if (signal.aborted) entry.reject(abortError());
        else signal.addEventListener('abort', () => entry.reject(abortError()));
      }
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, pending };
}

/** Deterministic fake server that answers GET /api/tasks from the fixed seed-like dataset. */
function serverPage(url: string) {
  const q = parseUrl(url);
  const filtered = ALL_TASKS.filter(
    (t) => (!q.status || t.status === q.status) && (!q.project || t.project === q.project),
  ).sort((a, b) => b.id - a.id); // createdAt DESC, id DESC (createdAt grows with id)
  const start = (q.page - 1) * q.pageSize;
  return {
    items: filtered.slice(start, start + q.pageSize),
    total: filtered.length,
    page: q.page,
    pageSize: q.pageSize,
  };
}

function installAutoFetch() {
  const fetchMock = vi.fn((input: unknown) => {
    const url = urlOf(input);
    return Promise.resolve(jsonResponse(serverPage(url)) as unknown as Response);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** Let resolved promises and the react update they trigger run to completion. */
async function flush(times = 12) {
  for (let i = 0; i < times; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

async function changeSelect(testId: string, value: string) {
  fireEvent.change(screen.getByTestId(testId), { target: { value } });
  await flush();
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ------------------------------------------------------------------ UI-REG (existing behaviour)

it('UI-REG renders first page tasks and paginator info', async () => {
  const { pending } = installControlledFetch();
  render(<App />);

  expect(pending.length).toBe(1);
  const q = parseUrl(pending[0].url);
  expect(q.path).toBe('/api/tasks');
  expect(q.status).toBeNull();
  expect(q.project).toBeNull();
  expect(q.page).toBe(1);
  expect(q.pageSize).toBe(10);

  pending[0].resolve({
    items: [makeTask(60), makeTask(59), makeTask(58)],
    total: 60,
    page: 1,
    pageSize: 10,
  });
  await flush();

  expect(screen.getByTestId('task-item-60').textContent).toContain('任务 #60');
  expect(screen.getByTestId('task-item-59').textContent).toContain('任务 #59');
  expect(screen.getByTestId('task-item-58').textContent).toContain('任务 #58');
  expect(screen.getByTestId('page-info').textContent).toBe('第 1 / 6 页');
  expect(screen.getByTestId('total-count').textContent).toBe('共 60 条');
  expect((screen.getByTestId('prev-page') as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByTestId('next-page') as HTMLButtonElement).disabled).toBe(false);
});

it('UI-REG status filter requests filtered page 1 with status param', async () => {
  const { pending } = installControlledFetch();
  render(<App />);
  pending[0].resolve({ items: [makeTask(60)], total: 60, page: 1, pageSize: 10 });
  await flush();

  await changeSelect('status-filter', 'todo');

  expect(pending.length).toBeGreaterThanOrEqual(2);
  const last = pending[pending.length - 1];
  const q = parseUrl(last.url);
  expect(q.status).toBe('todo');
  expect(q.page).toBe(1);

  last.resolve({ items: [makeTask(1)], total: 15, page: 1, pageSize: 10 });
  await flush();

  expect(screen.getByTestId('task-item-1').textContent).toContain('任务 #1');
  expect(screen.queryByTestId('task-item-60')).toBeNull();
  expect(screen.getByTestId('page-info').textContent).toBe('第 1 / 2 页');
  expect(screen.getByTestId('total-count').textContent).toBe('共 15 条');
});

it('UI-REG project filter requests filtered page 1 with project param', async () => {
  const { pending } = installControlledFetch();
  render(<App />);
  pending[0].resolve({ items: [makeTask(60)], total: 60, page: 1, pageSize: 10 });
  await flush();

  await changeSelect('project-filter', 'bravo');

  const last = pending[pending.length - 1];
  const q = parseUrl(last.url);
  expect(q.project).toBe('bravo');
  expect(q.status).toBeNull();
  expect(q.page).toBe(1);

  last.resolve({ items: [makeTask(2)], total: 12, page: 1, pageSize: 10 });
  await flush();

  expect(screen.getByTestId('task-item-2').textContent).toContain('任务 #2');
  expect(screen.getByTestId('page-info').textContent).toBe('第 1 / 2 页');
  expect(screen.getByTestId('total-count').textContent).toBe('共 12 条');
});

it('UI-REG next and prev buttons move between pages', async () => {
  const { pending } = installControlledFetch();
  render(<App />);
  pending[0].resolve({ items: [makeTask(60)], total: 60, page: 1, pageSize: 10 });
  await flush();
  expect(screen.getByTestId('page-info').textContent).toBe('第 1 / 6 页');

  fireEvent.click(screen.getByTestId('next-page'));
  await flush();
  const page2 = pending[pending.length - 1];
  expect(parseUrl(page2.url).page).toBe(2);
  page2.resolve({ items: [makeTask(50)], total: 60, page: 2, pageSize: 10 });
  await flush();
  expect(screen.getByTestId('page-info').textContent).toBe('第 2 / 6 页');
  expect(screen.getByTestId('task-item-50').textContent).toContain('任务 #50');
  expect((screen.getByTestId('prev-page') as HTMLButtonElement).disabled).toBe(false);

  fireEvent.click(screen.getByTestId('prev-page'));
  await flush();
  const page1 = pending[pending.length - 1];
  expect(parseUrl(page1.url).page).toBe(1);
  page1.resolve({ items: [makeTask(60)], total: 60, page: 1, pageSize: 10 });
  await flush();
  expect(screen.getByTestId('page-info').textContent).toBe('第 1 / 6 页');
  expect((screen.getByTestId('prev-page') as HTMLButtonElement).disabled).toBe(true);
});

// ------------------------------------------------------------------ UI-NEW (required by the task)

it('UI-NEW changing status filter resets page to 1', async () => {
  const { pending } = installControlledFetch();
  render(<App />);
  pending[0].resolve({ items: [makeTask(60)], total: 60, page: 1, pageSize: 10 });
  await flush();

  fireEvent.click(screen.getByTestId('next-page'));
  await flush();
  const page2 = pending[pending.length - 1];
  expect(parseUrl(page2.url).page).toBe(2);
  page2.resolve({ items: [makeTask(50)], total: 60, page: 2, pageSize: 10 });
  await flush();
  expect(screen.getByTestId('page-info').textContent).toBe('第 2 / 6 页');

  await changeSelect('status-filter', 'todo');

  const filtered = pending[pending.length - 1];
  const q = parseUrl(filtered.url);
  expect(q.status).toBe('todo');
  expect(q.page).toBe(1);

  filtered.resolve({ items: [makeTask(1)], total: 15, page: 1, pageSize: 10 });
  await flush();
  expect(screen.getByTestId('page-info').textContent).toBe('第 1 / 2 页');
  expect(screen.getByTestId('total-count').textContent).toBe('共 15 条');
  expect(screen.getByTestId('task-item-1').textContent).toContain('任务 #1');
});

it('UI-NEW changing project filter resets page to 1', async () => {
  const { pending } = installControlledFetch();
  render(<App />);
  pending[0].resolve({ items: [makeTask(60)], total: 60, page: 1, pageSize: 10 });
  await flush();

  fireEvent.click(screen.getByTestId('next-page'));
  await flush();
  const page2 = pending[pending.length - 1];
  expect(parseUrl(page2.url).page).toBe(2);
  page2.resolve({ items: [makeTask(50)], total: 60, page: 2, pageSize: 10 });
  await flush();
  expect(screen.getByTestId('page-info').textContent).toBe('第 2 / 6 页');

  await changeSelect('project-filter', 'bravo');

  const filtered = pending[pending.length - 1];
  const q = parseUrl(filtered.url);
  expect(q.project).toBe('bravo');
  expect(q.page).toBe(1);

  filtered.resolve({ items: [makeTask(2)], total: 12, page: 1, pageSize: 10 });
  await flush();
  expect(screen.getByTestId('page-info').textContent).toBe('第 1 / 2 页');
  expect(screen.getByTestId('total-count').textContent).toBe('共 12 条');
  expect(screen.getByTestId('task-item-2').textContent).toContain('任务 #2');
});

it('UI-NEW filtered first page is shown after filter change from page 2', async () => {
  installAutoFetch();
  render(<App />);

  await waitFor(() => expect(screen.getByTestId('page-info').textContent).toBe('第 1 / 6 页'));
  expect(screen.getByTestId('task-item-60')).toBeTruthy();

  fireEvent.click(screen.getByTestId('next-page'));
  await waitFor(() => expect(screen.getByTestId('page-info').textContent).toBe('第 2 / 6 页'));

  fireEvent.change(screen.getByTestId('status-filter'), { target: { value: 'blocked' } });

  // 15 blocked tasks -> 2 pages; page 1 must start with the newest matching task (#60)
  await waitFor(() => expect(screen.getByTestId('page-info').textContent).toBe('第 1 / 2 页'));
  expect(screen.getByTestId('total-count').textContent).toBe('共 15 条');
  expect(screen.getByTestId('task-item-60')).toBeTruthy();
  expect(screen.queryByTestId('task-item-20')).toBeNull();
});

it('UI-NEW stale status response does not overwrite newer result', async () => {
  const { pending } = installControlledFetch();
  render(<App />);
  pending[0].resolve({ items: [makeTask(60)], total: 60, page: 1, pageSize: 10 });
  await flush();

  await changeSelect('status-filter', 'todo');
  const staleCall = pending[pending.length - 1];
  expect(parseUrl(staleCall.url).status).toBe('todo');

  await changeSelect('status-filter', 'blocked');
  const freshCall = pending[pending.length - 1];
  expect(parseUrl(freshCall.url).status).toBe('blocked');

  freshCall.resolve({ items: [makeTask(4)], total: 15, page: 1, pageSize: 10 });
  await flush();
  expect(screen.getByTestId('total-count').textContent).toBe('共 15 条');
  expect(screen.getByTestId('task-item-4')).toBeTruthy();

  // The older (slow) status=todo response arrives now — it must be ignored.
  staleCall.resolve({ items: [makeTask(1)], total: 17, page: 1, pageSize: 10 });
  await flush();

  expect(screen.getByTestId('total-count').textContent).toBe('共 15 条');
  expect(screen.queryByTestId('task-item-1')).toBeNull();
  expect(screen.getByTestId('task-item-4')).toBeTruthy();
});

it('UI-NEW stale project response does not overwrite newer result', async () => {
  const { pending } = installControlledFetch();
  render(<App />);
  pending[0].resolve({ items: [makeTask(60)], total: 60, page: 1, pageSize: 10 });
  await flush();

  await changeSelect('project-filter', 'bravo');
  const staleCall = pending[pending.length - 1];
  expect(parseUrl(staleCall.url).project).toBe('bravo');

  await changeSelect('project-filter', 'echo');
  const freshCall = pending[pending.length - 1];
  expect(parseUrl(freshCall.url).project).toBe('echo');

  freshCall.resolve({ items: [makeTask(5)], total: 12, page: 1, pageSize: 10 });
  await flush();
  expect(screen.getByTestId('total-count').textContent).toBe('共 12 条');
  expect(screen.getByTestId('task-item-5')).toBeTruthy();

  // The older (slow) project=bravo response arrives now — it must be ignored.
  staleCall.resolve({ items: [makeTask(2)], total: 19, page: 1, pageSize: 10 });
  await flush();

  expect(screen.getByTestId('total-count').textContent).toBe('共 12 条');
  expect(screen.queryByTestId('task-item-2')).toBeNull();
  expect(screen.getByTestId('task-item-5')).toBeTruthy();
});

it('UI-NEW stale request failing late does not show error state', async () => {
  const { pending } = installControlledFetch();
  render(<App />);
  pending[0].resolve({ items: [makeTask(60)], total: 60, page: 1, pageSize: 10 });
  await flush();

  await changeSelect('status-filter', 'todo');
  const staleCall = pending[pending.length - 1];
  expect(parseUrl(staleCall.url).status).toBe('todo');

  await changeSelect('status-filter', 'blocked');
  // An implementation that aborts the previous request must not surface the abort as an error.
  expect(screen.queryByTestId('error-state')).toBeNull();

  const freshCall = pending[pending.length - 1];
  expect(parseUrl(freshCall.url).status).toBe('blocked');
  freshCall.resolve({ items: [makeTask(4)], total: 15, page: 1, pageSize: 10 });
  await flush();
  expect(screen.getByTestId('total-count').textContent).toBe('共 15 条');
  expect(screen.getByTestId('task-item-4')).toBeTruthy();

  // The older request fails late (network error) — it must not show an error nor touch the list.
  staleCall.reject(new Error('simulated late network failure'));
  await flush();

  expect(screen.queryByTestId('error-state')).toBeNull();
  expect(screen.getByTestId('total-count').textContent).toBe('共 15 条');
  expect(screen.getByTestId('task-item-4')).toBeTruthy();
  expect(screen.queryByTestId('task-item-1')).toBeNull();
});
