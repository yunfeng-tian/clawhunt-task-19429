/**
 * Black-box API verifier for the task "迷你任务看板：筛选+分页组合漏项与在途请求竞态的缺陷修复".
 *
 * It only talks HTTP to two running backends:
 *   BASE_URL       — backend started on a fresh (empty) database: the workspace's fixed 60-task seed;
 *   BASE_URL_SYNTH — backend started on a verifier-generated, NON-UNIFORM synthetic dataset
 *                    (26 tasks, uneven status/project counts, scrambled createdAt with ties).
 *                    Hardcoded response statistics that happen to match the 60-task seed fail here.
 *
 * It never imports workspace code and never inspects the database, so any correct implementation
 * that keeps the HTTP contract passes.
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
// died abnormally" — the verifier must reject that run.
after(() => {
  if (process.env.VERIFIER_SELFTEST_CRASH_AFTER_ALL_PASS === '1') {
    process.exit(3);
  }
});

const BASE = process.env.BASE_URL;
const BASE_SYNTH = process.env.BASE_URL_SYNTH;
if (!BASE) {
  throw new Error('BASE_URL is required, e.g. BASE_URL=http://127.0.0.1:3400/api node --test api.test.mjs');
}
if (!BASE_SYNTH) {
  throw new Error('BASE_URL_SYNTH is required, e.g. BASE_URL_SYNTH=http://127.0.0.1:3401/api node --test api.test.mjs');
}

/** Per-request timeout: a hung backend fails the request instead of hanging the suite. */
const REQUEST_TIMEOUT_MS = 15000;

async function call(base, path) {
  const res = await fetch(base + path, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  return { status: res.status, body, text };
}

const get = (path) => call(BASE, path);
const getSynth = (path) => call(BASE_SYNTH, path);

/** Fetch every task through the unfiltered list (works on the initial workspace too). */
async function allTasks(base) {
  const out = [];
  for (let page = 1; page <= 10; page++) {
    const r = await call(base, `/tasks?page=${page}&pageSize=50`);
    assert.equal(r.status, 200, `GET /tasks?page=${page} -> HTTP ${r.status}`);
    assert.ok(Array.isArray(r.body.items), 'items must be an array');
    out.push(...r.body.items);
    if (r.body.items.length === 0) break;
  }
  return out;
}

/** Expected filtered tasks in the documented order: createdAt DESC, id DESC. */
function expectedFor(tasks, status, project) {
  return tasks
    .filter((t) => (!status || t.status === status) && (!project || t.project === project))
    .slice()
    .sort((a, b) => {
      if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
      return b.id - a.id;
    });
}

const byId = (a, b) => a.id - b.id;
const STATUSES = ['todo', 'in_progress', 'done', 'blocked'];
const PROJECTS = ['alpha', 'bravo', 'charlie', 'delta', 'echo'];

// ------------------------------------------------------------------ REG (existing behaviour)

test('REG health endpoint', async () => {
  const r = await get('/health');
  assert.equal(r.status, 200);
  assert.equal(r.body.status, 'ok');
});

test('REG list tasks default paging', async () => {
  const r = await get('/tasks');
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
    const r = await get(`/tasks?page=${page}&pageSize=10`);
    assert.equal(r.status, 200);
    assert.equal(r.body.total, 60);
    assert.equal(r.body.page, page, 'page must echo the requested page');
    assert.equal(r.body.pageSize, 10, 'pageSize must echo the requested pageSize');
    assert.equal(r.body.items.length, 10);
    for (const t of r.body.items) {
      assert.ok(!seen.has(t.id), `duplicate id ${t.id} on page ${page}`);
      seen.add(t.id);
      count++;
    }
  }
  assert.equal(count, 60);
  assert.equal(seen.size, 60);

  // non-default page/pageSize: the response must echo exactly what was requested
  const odd = await get('/tasks?page=2&pageSize=7');
  assert.equal(odd.status, 200);
  assert.equal(odd.body.page, 2);
  assert.equal(odd.body.pageSize, 7);
  assert.equal(odd.body.total, 60);
  assert.equal(odd.body.items.length, 7);
  assert.deepEqual(odd.body.items.map((t) => t.id), [53, 52, 51, 50, 49, 48, 47]);
});

test('REG filter by status returns only matching items', async () => {
  for (const status of STATUSES) {
    const page1 = await get(`/tasks?status=${status}`);
    assert.equal(page1.status, 200, `status=${status} must be accepted`);
    assert.equal(page1.body.items.length, 10, `status=${status} page 1 must hold 10 items`);
    assert.ok(
      page1.body.items.every((t) => t.status === status),
      `status=${status} returned items of another status`,
    );

    const page2 = await get(`/tasks?status=${status}&page=2`);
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
    const page1 = await get(`/tasks?project=${project}`);
    assert.equal(page1.status, 200, `project=${project} must be accepted`);
    assert.equal(page1.body.items.length, 10);
    assert.ok(
      page1.body.items.every((t) => t.project === project),
      `project=${project} returned items of another project`,
    );

    const page2 = await get(`/tasks?project=${project}&page=2`);
    assert.equal(page2.status, 200);
    assert.equal(page2.body.items.length, 2);
    assert.ok(page2.body.items.every((t) => t.project === project));
  }
});

test('REG filter by status and project combined', async () => {
  const a = await get('/tasks?status=done&project=alpha');
  assert.equal(a.status, 200);
  assert.equal(a.body.items.length, 3);
  assert.ok(a.body.items.every((t) => t.status === 'done' && t.project === 'alpha'));

  const b = await get('/tasks?status=todo&project=echo');
  assert.equal(b.status, 200);
  assert.equal(b.body.items.length, 3);
  assert.ok(b.body.items.every((t) => t.status === 'todo' && t.project === 'echo'));

  // an empty filter value is treated as "not set"
  const c = await get('/tasks?status=&project=');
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
    const r = await get('/tasks?' + q);
    assert.equal(r.status, 400, `GET /tasks?${q} must be rejected with 400`);
  }
  const ok = await get('/tasks?pageSize=50');
  assert.equal(ok.status, 200);
  assert.equal(ok.body.items.length, 50);
});

test('REG unknown task returns 404', async () => {
  assert.equal((await get('/tasks/999999')).status, 404);
  assert.equal((await get('/tasks/abc')).status, 400);

  const one = await get('/tasks/1');
  assert.equal(one.status, 200);
  assert.equal(one.body.id, 1);
  assert.equal(one.body.title, '登录页表单校验 #1');
  assert.equal(one.body.status, 'todo');
  assert.equal(one.body.project, 'alpha');
});

test('REG out-of-range page returns empty items', async () => {
  const r = await get('/tasks?page=99');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.items, []);
  assert.equal(r.body.total, 60);
  assert.equal(r.body.page, 99);

  const page7 = await get('/tasks?page=7&pageSize=10');
  assert.equal(page7.status, 200);
  assert.deepEqual(page7.body.items, []);
  assert.equal(page7.body.total, 60);
});

// ------------------------------------------------------------------ NEW (required by the task)

test('NEW total reflects status filter', async () => {
  const all = await allTasks(BASE);
  for (const status of STATUSES) {
    const expected = all.filter((t) => t.status === status).length;
    const r = await get(`/tasks?status=${status}`);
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
  const all = await allTasks(BASE);
  for (const project of PROJECTS) {
    const expected = all.filter((t) => t.project === project).length;
    const r = await get(`/tasks?project=${project}`);
    assert.equal(r.status, 200);
    assert.equal(
      r.body.total,
      expected,
      `GET /tasks?project=${project} -> total=${r.body.total}, expected ${expected} (filtered count)`,
    );
  }
});

test('NEW all 20 status-project combinations match on the seed dataset', async () => {
  const all = await allTasks(BASE);
  assert.equal(all.length, 60, 'seed dataset must contain 60 tasks');

  let pairs = 0;
  for (const status of STATUSES) {
    for (const project of PROJECTS) {
      pairs++;
      const expected = expectedFor(all, status, project);
      const expectedIds = expected.map((t) => t.id);
      const label = `status=${status}&project=${project}`;

      // full result: total, items count, complete ID set, order, filter match
      const full = await get(`/tasks?${label}&pageSize=50`);
      assert.equal(full.status, 200);
      assert.equal(full.body.page, 1, `${label}: page echo`);
      assert.equal(full.body.pageSize, 50, `${label}: pageSize echo (50)`);
      assert.equal(full.body.total, expected.length, `${label}: total=${full.body.total}, expected ${expected.length}`);
      assert.equal(full.body.items.length, expected.length, `${label}: items count`);
      assert.deepEqual(full.body.items.map((t) => t.id), expectedIds, `${label}: ids and order`);
      assert.ok(
        full.body.items.every((t) => t.status === status && t.project === project),
        `${label}: every item must match both filters`,
      );

      // pagination boundary: pageSize=2 walks the whole filtered set, one extra page is empty
      const lastPage = Math.max(1, Math.ceil(expected.length / 2));
      const collected = [];
      for (let page = 1; page <= lastPage + 1; page++) {
        const r = await get(`/tasks?${label}&pageSize=2&page=${page}`);
        assert.equal(r.status, 200);
        assert.equal(r.body.total, expected.length, `${label}: total on page ${page}`);
        assert.equal(r.body.page, page, `${label}: page echo on page ${page}`);
        assert.equal(r.body.pageSize, 2, `${label}: pageSize echo (2) on page ${page}`);
        const want = expectedIds.slice((page - 1) * 2, page * 2);
        assert.deepEqual(r.body.items.map((t) => t.id), want, `${label}: page ${page} ids (pageSize=2)`);
        collected.push(...r.body.items.map((t) => t.id));
      }
      assert.deepEqual(collected, expectedIds, `${label}: paged ids must equal the full id set in order`);
    }
  }
  assert.equal(pairs, 20, 'all 4x5 combinations must be exercised');
});

test('NEW filtered pagination stays consistent across pages', async () => {
  const all = await allTasks(BASE);
  for (const status of ['todo', 'blocked']) {
    const expectedIds = all
      .filter((t) => t.status === status)
      .map((t) => t.id)
      .sort(byId);
    const collected = [];
    let total = null;
    for (let page = 1; page <= 3; page++) {
      const r = await get(`/tasks?status=${status}&page=${page}&pageSize=10`);
      assert.equal(r.status, 200);
      if (total === null) total = r.body.total;
      assert.equal(r.body.total, total, `total must be stable across pages (status=${status}, page ${page})`);
      assert.equal(r.body.page, page, `page echo (status=${status}, page ${page})`);
      assert.equal(r.body.pageSize, 10, `pageSize echo (status=${status}, page ${page})`);
      collected.push(...r.body.items.map((t) => t.id));
    }
    assert.equal(total, expectedIds.length, `status=${status} total must equal the filtered count`);
    assert.equal(collected.length, expectedIds.length, `status=${status} collected ${collected.length} items, expected ${expectedIds.length}`);
    assert.equal(new Set(collected).size, collected.length, `status=${status} returned duplicate ids across pages`);
    assert.deepEqual([...collected].sort(byId), expectedIds);
  }
});

test('NEW out-of-range filtered page keeps filtered total', async () => {
  const p99 = await get('/tasks?status=done&page=99');
  assert.equal(p99.status, 200);
  assert.deepEqual(p99.body.items, []);
  assert.equal(p99.body.total, 15, 'out-of-range filtered page must still report the filtered total');

  const wide = await get('/tasks?status=done&pageSize=50');
  assert.equal(wide.status, 200);
  assert.equal(wide.body.page, 1);
  assert.equal(wide.body.pageSize, 50, 'pageSize echo (50)');
  assert.equal(wide.body.items.length, 15);
  assert.equal(wide.body.total, 15);

  const combo = await get('/tasks?status=done&project=alpha&page=2');
  assert.equal(combo.status, 200);
  assert.equal(combo.body.page, 2, 'page echo (2)');
  assert.equal(combo.body.pageSize, 10, 'pageSize echo (default 10)');
  assert.deepEqual(combo.body.items, []);
  assert.equal(combo.body.total, 3);

  const comboPaged = await get('/tasks?status=done&project=alpha&pageSize=2&page=2');
  assert.equal(comboPaged.status, 200);
  assert.equal(comboPaged.body.page, 2);
  assert.equal(comboPaged.body.pageSize, 2, 'pageSize echo (2)');
  assert.equal(comboPaged.body.items.length, 1);
  assert.equal(comboPaged.body.total, 3);
});

test('NEW synthetic dataset: all 20 combinations are computed from data', async () => {
  const all = await allTasks(BASE_SYNTH);
  assert.equal(all.length, 26, 'synthetic dataset must contain 26 tasks');

  // status-only and project-only totals on non-uniform data
  for (const status of STATUSES) {
    const expected = expectedFor(all, status, null);
    const r = await getSynth(`/tasks?status=${status}&pageSize=50`);
    assert.equal(r.status, 200);
    assert.equal(r.body.page, 1);
    assert.equal(r.body.pageSize, 50, `synthetic status=${status}: pageSize echo (50)`);
    assert.equal(r.body.total, expected.length, `synthetic status=${status}: total=${r.body.total}, expected ${expected.length}`);
    assert.equal(r.body.items.length, expected.length);
    assert.deepEqual(r.body.items.map((t) => t.id), expected.map((t) => t.id), `synthetic status=${status}: ids and order`);
    assert.ok(r.body.items.every((t) => t.status === status));
  }
  for (const project of PROJECTS) {
    const expected = expectedFor(all, null, project);
    const r = await getSynth(`/tasks?project=${project}&pageSize=50`);
    assert.equal(r.status, 200);
    assert.equal(r.body.page, 1);
    assert.equal(r.body.pageSize, 50, `synthetic project=${project}: pageSize echo (50)`);
    assert.equal(r.body.total, expected.length, `synthetic project=${project}: total=${r.body.total}, expected ${expected.length}`);
    assert.deepEqual(r.body.items.map((t) => t.id), expected.map((t) => t.id), `synthetic project=${project}: ids and order`);
    assert.ok(r.body.items.every((t) => t.project === project));
  }

  // all 20 pairs, including the empty ones
  let zeroPairs = 0;
  for (const status of STATUSES) {
    for (const project of PROJECTS) {
      const expected = expectedFor(all, status, project);
      const r = await getSynth(`/tasks?status=${status}&project=${project}&pageSize=50`);
      assert.equal(r.status, 200);
      assert.equal(r.body.page, 1, `synthetic ${status}/${project}: page echo`);
      assert.equal(r.body.pageSize, 50, `synthetic ${status}/${project}: pageSize echo (50)`);
      assert.equal(r.body.total, expected.length, `synthetic ${status}/${project}: total=${r.body.total}, expected ${expected.length}`);
      assert.deepEqual(r.body.items.map((t) => t.id), expected.map((t) => t.id), `synthetic ${status}/${project}: ids`);
      assert.ok(r.body.items.every((t) => t.status === status && t.project === project));
      if (expected.length === 0) {
        assert.deepEqual(r.body.items, []);
        zeroPairs++;
      }
    }
  }
  assert.ok(zeroPairs > 0, 'the synthetic dataset must contain at least one empty status-project pair');
});

test('NEW synthetic dataset: ordering and pagination boundaries', async () => {
  const all = await allTasks(BASE_SYNTH);

  // createdAt ties exist -> the id DESC tiebreak is exercised
  assert.ok(
    new Set(all.map((t) => t.createdAt)).size < all.length,
    'synthetic dataset must contain createdAt ties',
  );

  const full = await getSynth('/tasks?pageSize=50');
  assert.equal(full.status, 200);
  assert.equal(full.body.page, 1);
  assert.equal(full.body.pageSize, 50, 'pageSize echo (50)');
  assert.equal(full.body.total, 26);
  assert.deepEqual(
    full.body.items.map((t) => t.id),
    expectedFor(all, null, null).map((t) => t.id),
    'unfiltered order must be createdAt DESC, id DESC (ties broken by id DESC)',
  );

  // status=todo has 8 tasks on the synthetic dataset -> pageSize=3 -> 3,3,2 then an empty page
  const todo = expectedFor(all, 'todo', null);
  assert.equal(todo.length, 8, 'synthetic dataset must contain 8 todo tasks');
  const collectedTodo = [];
  for (let page = 1; page <= 4; page++) {
    const r = await getSynth(`/tasks?status=todo&pageSize=3&page=${page}`);
    assert.equal(r.status, 200);
    assert.equal(r.body.page, page, `status=todo page ${page}: page echo`);
    assert.equal(r.body.pageSize, 3, `status=todo page ${page}: pageSize echo (3)`);
    assert.equal(r.body.total, 8, `status=todo page ${page}: total must stay 8`);
    const want = todo.slice((page - 1) * 3, page * 3).map((t) => t.id);
    assert.deepEqual(r.body.items.map((t) => t.id), want, `status=todo page ${page} ids`);
    collectedTodo.push(...r.body.items.map((t) => t.id));
  }
  assert.deepEqual(collectedTodo, todo.map((t) => t.id), 'paged todo ids must equal the full todo id set in order');

  // project=alpha has 7 tasks on the synthetic dataset -> pageSize=2 -> 2,2,2,1 then an empty page
  const alpha = expectedFor(all, null, 'alpha');
  assert.equal(alpha.length, 7, 'synthetic dataset must contain 7 alpha tasks');
  const collectedAlpha = [];
  for (let page = 1; page <= 5; page++) {
    const r = await getSynth(`/tasks?project=alpha&pageSize=2&page=${page}`);
    assert.equal(r.status, 200);
    assert.equal(r.body.page, page, `project=alpha page ${page}: page echo`);
    assert.equal(r.body.pageSize, 2, `project=alpha page ${page}: pageSize echo (2)`);
    assert.equal(r.body.total, 7, `project=alpha page ${page}: total must stay 7`);
    const want = alpha.slice((page - 1) * 2, page * 2).map((t) => t.id);
    assert.deepEqual(r.body.items.map((t) => t.id), want, `project=alpha page ${page} ids`);
    collectedAlpha.push(...r.body.items.map((t) => t.id));
  }
  assert.deepEqual(collectedAlpha, alpha.map((t) => t.id));

  // out-of-range filtered page keeps the filtered total (blocked has 5 tasks on the synthetic dataset)
  const out = await getSynth('/tasks?status=blocked&page=99');
  assert.equal(out.status, 200);
  assert.equal(out.body.page, 99, 'page echo (99)');
  assert.equal(out.body.pageSize, 10, 'pageSize echo (default 10)');
  assert.deepEqual(out.body.items, []);
  assert.equal(out.body.total, 5, 'synthetic status=blocked total must be 5');
});

test('NEW performance: filtered list p95 under 500 ms', async () => {
  const times = [];
  for (let i = 0; i < 20; i++) {
    const t0 = performance.now();
    const r = await get('/tasks?status=done&project=alpha&pageSize=10');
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
