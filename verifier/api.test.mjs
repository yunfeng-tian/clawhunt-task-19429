/**
 * Black-box API verifier for the task "迷你任务看板：筛选+分页组合漏项与在途请求竞态的缺陷修复".
 *
 * It only talks HTTP to a running backend (BASE_URL, e.g. http://127.0.0.1:3400/api).
 * It never imports workspace code and never inspects the database, so any correct
 * implementation that keeps the HTTP contract passes.
 *
 * Test names are prefixed:
 *   "REG " – behaviour that exists in the initial workspace and must keep working;
 *   "NEW " – behaviour required by the task (broken on the initial workspace).
 *
 * Test names, groups and counts are listed in verifier/manifest.json — run.mjs rejects
 * missing, duplicated or unexpected tests.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';

// Self-test hook: lets selftest.mjs simulate "the test program printed every PASS result and then
// died abnormally" — the verifier must reject that run (exit code 3, summary/plan missing).
after(() => {
  if (process.env.VERIFIER_SELFTEST_CRASH_AFTER_ALL_PASS === '1') {
    process.exit(3);
  }
});

const BASE = process.env.BASE_URL;
if (!BASE) {
  throw new Error('BASE_URL is required, e.g. BASE_URL=http://127.0.0.1:3400/api node --test api.test.mjs');
}

async function call(path) {
  const res = await fetch(BASE + path);
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  return { status: res.status, body, text };
}

/** Fetch every task through the unfiltered list (works on the initial workspace too). */
async function allTasks() {
  const out = [];
  for (let page = 1; page <= 10; page++) {
    const r = await call(`/tasks?page=${page}&pageSize=50`);
    assert.equal(r.status, 200, `GET /tasks?page=${page} -> HTTP ${r.status}`);
    assert.ok(Array.isArray(r.body.items), 'items must be an array');
    out.push(...r.body.items);
    if (r.body.items.length === 0) break;
  }
  return out;
}

const byId = (a, b) => a.id - b.id;
const STATUSES = ['todo', 'in_progress', 'done', 'blocked'];
const PROJECTS = ['alpha', 'bravo', 'charlie', 'delta', 'echo'];

// ------------------------------------------------------------------ REG (existing behaviour)

test('REG health endpoint', async () => {
  const r = await call('/health');
  assert.equal(r.status, 200);
  assert.equal(r.body.status, 'ok');
});

test('REG list tasks default paging', async () => {
  const r = await call('/tasks');
  assert.equal(r.status, 200);
  assert.equal(r.body.page, 1);
  assert.equal(r.body.pageSize, 10);
  assert.equal(r.body.total, 60);
  assert.equal(r.body.items.length, 10);
  assert.deepEqual(
    r.body.items.map((t) => t.id),
    [60, 59, 58, 57, 56, 55, 54, 53, 52, 51],
    'default order must be createdAt DESC, id DESC',
  );
  for (const t of r.body.items) {
    for (const key of ['id', 'title', 'description', 'status', 'project', 'createdAt', 'updatedAt']) {
      assert.ok(key in t, `task is missing field "${key}"`);
    }
  }
});

test('REG pagination walks all tasks without duplicates', async () => {
  const seen = new Set();
  let count = 0;
  for (let page = 1; page <= 6; page++) {
    const r = await call(`/tasks?page=${page}&pageSize=10`);
    assert.equal(r.status, 200);
    assert.equal(r.body.total, 60);
    assert.equal(r.body.page, page);
    assert.equal(r.body.items.length, 10);
    for (const t of r.body.items) {
      assert.ok(!seen.has(t.id), `duplicate id ${t.id} on page ${page}`);
      seen.add(t.id);
      count++;
    }
  }
  assert.equal(count, 60);
  assert.equal(seen.size, 60);
});

test('REG filter by status returns only matching items', async () => {
  for (const status of STATUSES) {
    const page1 = await call(`/tasks?status=${status}`);
    assert.equal(page1.status, 200, `status=${status} must be accepted`);
    assert.equal(page1.body.items.length, 10, `status=${status} page 1 must hold 10 items`);
    assert.ok(
      page1.body.items.every((t) => t.status === status),
      `status=${status} returned items of another status`,
    );

    const page2 = await call(`/tasks?status=${status}&page=2`);
    assert.equal(page2.status, 200);
    assert.equal(page2.body.items.length, 5, `status=${status} page 2 must hold the remaining 5 items`);
    assert.ok(
      page2.body.items.every((t) => t.status === status),
      `status=${status} page 2 returned items of another status`,
    );
  }
});

test('REG filter by project returns only matching items', async () => {
  for (const project of PROJECTS) {
    const page1 = await call(`/tasks?project=${project}`);
    assert.equal(page1.status, 200, `project=${project} must be accepted`);
    assert.equal(page1.body.items.length, 10);
    assert.ok(
      page1.body.items.every((t) => t.project === project),
      `project=${project} returned items of another project`,
    );

    const page2 = await call(`/tasks?project=${project}&page=2`);
    assert.equal(page2.status, 200);
    assert.equal(page2.body.items.length, 2);
    assert.ok(page2.body.items.every((t) => t.project === project));
  }
});

test('REG filter by status and project combined', async () => {
  const a = await call('/tasks?status=done&project=alpha');
  assert.equal(a.status, 200);
  assert.equal(a.body.items.length, 3);
  assert.ok(a.body.items.every((t) => t.status === 'done' && t.project === 'alpha'));

  const b = await call('/tasks?status=todo&project=echo');
  assert.equal(b.status, 200);
  assert.equal(b.body.items.length, 3);
  assert.ok(b.body.items.every((t) => t.status === 'todo' && t.project === 'echo'));

  // an empty filter value is treated as "not set"
  const c = await call('/tasks?status=&project=');
  assert.equal(c.status, 200);
  assert.equal(c.body.total, 60);
});

test('REG invalid queries return 400', async () => {
  for (const q of [
    'status=nope',
    'project=nope',
    'page=0',
    'page=-1',
    'page=abc',
    'page=1.5',
    'pageSize=0',
    'pageSize=51',
    'pageSize=abc',
  ]) {
    const r = await call('/tasks?' + q);
    assert.equal(r.status, 400, `GET /tasks?${q} must be rejected with 400`);
  }
  const ok = await call('/tasks?pageSize=50');
  assert.equal(ok.status, 200);
  assert.equal(ok.body.items.length, 50);
});

test('REG unknown task returns 404', async () => {
  assert.equal((await call('/tasks/999999')).status, 404);
  assert.equal((await call('/tasks/abc')).status, 400);

  const one = await call('/tasks/1');
  assert.equal(one.status, 200);
  assert.equal(one.body.id, 1);
  assert.equal(one.body.title, '登录页表单校验 #1');
  assert.equal(one.body.status, 'todo');
  assert.equal(one.body.project, 'alpha');
});

test('REG out-of-range page returns empty items', async () => {
  const r = await call('/tasks?page=99');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.items, []);
  assert.equal(r.body.total, 60);
  assert.equal(r.body.page, 99);

  const page7 = await call('/tasks?page=7&pageSize=10');
  assert.equal(page7.status, 200);
  assert.deepEqual(page7.body.items, []);
  assert.equal(page7.body.total, 60);
});

// ------------------------------------------------------------------ NEW (required by the task)

test('NEW total reflects status filter', async () => {
  const all = await allTasks();
  for (const status of STATUSES) {
    const expected = all.filter((t) => t.status === status).length;
    const r = await call(`/tasks?status=${status}`);
    assert.equal(r.status, 200);
    assert.equal(
      r.body.total,
      expected,
      `GET /tasks?status=${status} -> total=${r.body.total}, expected ${expected} (filtered count)`,
    );
    assert.equal(r.body.items.length, Math.min(10, expected));
  }
});

test('NEW total reflects project filter', async () => {
  const all = await allTasks();
  for (const project of PROJECTS) {
    const expected = all.filter((t) => t.project === project).length;
    const r = await call(`/tasks?project=${project}`);
    assert.equal(r.status, 200);
    assert.equal(
      r.body.total,
      expected,
      `GET /tasks?project=${project} -> total=${r.body.total}, expected ${expected} (filtered count)`,
    );
  }
});

test('NEW total reflects combined filters', async () => {
  const all = await allTasks();
  for (const [status, project] of [
    ['todo', 'alpha'],
    ['done', 'bravo'],
    ['blocked', 'echo'],
    ['in_progress', 'charlie'],
  ]) {
    const expected = all.filter((t) => t.status === status && t.project === project).length;
    const r = await call(`/tasks?status=${status}&project=${project}`);
    assert.equal(r.status, 200);
    assert.equal(
      r.body.total,
      expected,
      `GET /tasks?status=${status}&project=${project} -> total=${r.body.total}, expected ${expected}`,
    );
    assert.equal(r.body.items.length, expected);
  }
});

test('NEW filtered pagination stays consistent across pages', async () => {
  const all = await allTasks();
  for (const status of ['todo', 'blocked']) {
    const expectedIds = all
      .filter((t) => t.status === status)
      .map((t) => t.id)
      .sort(byId);
    const collected = [];
    let total = null;
    for (let page = 1; page <= 3; page++) {
      const r = await call(`/tasks?status=${status}&page=${page}&pageSize=10`);
      assert.equal(r.status, 200);
      if (total === null) total = r.body.total;
      assert.equal(r.body.total, total, `total must be stable across pages (status=${status}, page ${page})`);
      assert.equal(r.body.page, page);
      collected.push(...r.body.items.map((t) => t.id));
    }
    assert.equal(total, expectedIds.length, `status=${status} total must equal the filtered count`);
    assert.equal(collected.length, expectedIds.length, `status=${status} collected ${collected.length} items, expected ${expectedIds.length}`);
    assert.equal(new Set(collected).size, collected.length, `status=${status} returned duplicate ids across pages`);
    assert.deepEqual([...collected].sort(byId), expectedIds);
  }
});

test('NEW out-of-range filtered page keeps filtered total', async () => {
  const p99 = await call('/tasks?status=done&page=99');
  assert.equal(p99.status, 200);
  assert.deepEqual(p99.body.items, []);
  assert.equal(p99.body.total, 15, 'out-of-range filtered page must still report the filtered total');

  const wide = await call('/tasks?status=done&pageSize=50');
  assert.equal(wide.status, 200);
  assert.equal(wide.body.items.length, 15);
  assert.equal(wide.body.total, 15);

  const combo = await call('/tasks?status=done&project=alpha&page=2');
  assert.equal(combo.status, 200);
  assert.deepEqual(combo.body.items, []);
  assert.equal(combo.body.total, 3);

  const comboPaged = await call('/tasks?status=done&project=alpha&pageSize=2&page=2');
  assert.equal(comboPaged.status, 200);
  assert.equal(comboPaged.body.items.length, 1);
  assert.equal(comboPaged.body.total, 3);
});

test('NEW performance: filtered list p95 under 500 ms', async () => {
  const times = [];
  for (let i = 0; i < 20; i++) {
    const t0 = performance.now();
    const r = await call('/tasks?status=done&project=alpha&pageSize=10');
    times.push(performance.now() - t0);
    assert.equal(r.status, 200);
    assert.equal(r.body.total, 3, 'filtered total must be 3 for status=done&project=alpha');
  }
  const sorted = [...times].sort((a, b) => a - b);
  const p95 = sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)];
  const max = sorted[sorted.length - 1];
  const mean = times.reduce((a, b) => a + b, 0) / times.length;
  console.log(
    `[PERF] filtered-list p95_ms=${p95.toFixed(2)} mean_ms=${mean.toFixed(2)} max_ms=${max.toFixed(2)} n=${times.length}`,
  );
  assert.ok(p95 < 500, `p95 latency too high: ${p95.toFixed(1)} ms`);
});
