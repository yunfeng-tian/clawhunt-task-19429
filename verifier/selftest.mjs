#!/usr/bin/env node
/**
 * Self-test for the verifier itself.
 *
 *   node verifier/selftest.mjs                 # verdict-logic unit tests (fast, no child processes)
 *   node verifier/selftest.mjs --integration   # additionally runs real fault injections / mutations against
 *                                              # the workspace + an alternative-implementation acceptance check
 *
 * The integration part temporarily modifies workspace/ (restores it through `git checkout` / saved content
 * afterwards) and creates temporary clones — run it only in a disposable clean clone.
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  classifyUiFailure,
  evaluate,
  parseTap,
  parseVitestJson,
  vitestSummaryFromJson,
} from './lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const manifest = JSON.parse(readFileSync(join(here, 'manifest.json'), 'utf8'));

const apiReg = manifest.api.reg;
const apiNew = manifest.api.new;
const uiReg = manifest.ui.reg;
const uiNew = manifest.ui.new;
const unitNames = manifest.unit.tests;

let passed = 0;
let failed = 0;

function check(name, cond, detail = '') {
  if (cond) {
    passed++;
    console.log(`  [OK]   ${name}`);
  } else {
    failed++;
    console.log(`  [FAIL] ${name}${detail ? ' — ' + detail : ''}`);
  }
}

// ------------------------------------------------------------------ synthetic suites

function tapSuite({ pass = [], fail = [], kind = 'assertion', exitCode = null, signal = null, error = null, summaryOverride = null, planOverride = undefined, dropNames = [], extraResults = [] }) {
  const results = [
    ...pass.map((n) => ({ name: n, ok: true, skipped: false, failureKind: null })),
    ...fail.map((n) => ({ name: n, ok: false, skipped: false, failureKind: kind })),
    ...extraResults,
  ].filter((r) => !dropNames.includes(r.name));
  const summary =
    summaryOverride ??
    {
      tests: results.length,
      pass: results.filter((r) => r.ok).length,
      fail: results.filter((r) => !r.ok).length,
      cancelled: 0,
      skipped: 0,
      todo: 0,
    };
  const plan = planOverride === undefined ? results.length : planOverride;
  const exitCodeResolved = exitCode ?? (fail.length > 0 || extraResults.some((r) => !r.ok) ? 1 : 0);
  return { results, summary, plan, runner: { exitCode: exitCodeResolved, signal, error } };
}

function vitestSuite({ pass = [], fail = [], kind = 'assertion', exitCode = null, signal = null, error = null, summaryOverride = null }) {
  const results = [
    ...pass.map((n) => ({ name: n, ok: true, skipped: false, failureKind: null })),
    ...fail.map((n) => ({ name: n, ok: false, skipped: false, failureKind: kind })),
  ];
  const summary = summaryOverride ?? {
    total: results.length,
    passed: pass.length,
    failed: fail.length,
    pending: 0,
    todo: 0,
    missing: [],
  };
  return { results, summary, runner: { exitCode: exitCode ?? (fail.length > 0 ? 1 : 0), signal, error } };
}

function unitSuite({ pass = unitNames, fail = [] } = {}) {
  return {
    results: [
      ...pass.map((n) => ({ name: n, ok: true, skipped: false, failureKind: null })),
      ...fail.map((n) => ({ name: n, ok: false, skipped: false, failureKind: 'assertion' })),
    ],
  };
}

const baselineSuites = () => ({
  api: tapSuite({ pass: apiReg, fail: apiNew, kind: 'assertion' }),
  ui: vitestSuite({ pass: uiReg, fail: uiNew, kind: 'assertion' }),
  unit: unitSuite(),
});

const solutionSuites = () => ({
  api: tapSuite({ pass: [...apiReg, ...apiNew] }),
  ui: vitestSuite({ pass: [...uiReg, ...uiNew] }),
  unit: unitSuite(),
});

// ------------------------------------------------------------------ unit tests of the verdict logic

console.log('== unit: verdict logic (evaluate)');

{
  const s = solutionSuites();
  const ev = evaluate({ mode: 'solution', ...s, manifest });
  check('solution: everything passes -> verdict true', ev.verdict === true, ev.reasons.join('; '));
}
{
  const s = solutionSuites();
  s.api = tapSuite({ pass: [...apiReg, apiNew[0]], fail: apiNew.slice(1) });
  const ev = evaluate({ mode: 'solution', ...s, manifest });
  check('solution: one NEW test fails -> verdict false', ev.verdict === false);
}
{
  const s = solutionSuites();
  s.api = tapSuite({ pass: [...apiReg.slice(1), ...apiNew], fail: [apiReg[0]] });
  const ev = evaluate({ mode: 'solution', ...s, manifest });
  check('solution: one REG test fails -> verdict false', ev.verdict === false);
}
{
  const ev = evaluate({ mode: 'baseline', ...baselineSuites(), manifest });
  check('baseline: REG pass & NEW fail with assertions -> verdict true', ev.verdict === true, ev.reasons.join('; '));
}
{
  const s = baselineSuites();
  s.api = tapSuite({ pass: [...apiReg, apiNew[0]], fail: apiNew.slice(1) });
  const ev = evaluate({ mode: 'baseline', ...s, manifest });
  check('baseline: a NEW test unexpectedly passes -> verdict false', ev.verdict === false);
}
{
  const s = baselineSuites();
  s.api = tapSuite({ pass: apiReg, fail: apiNew, kind: 'infra' });
  const ev = evaluate({ mode: 'baseline', ...s, manifest });
  check('baseline: NEW fails with an infrastructure error -> verdict false', ev.verdict === false);
}
{
  const s = baselineSuites();
  s.ui = vitestSuite({ pass: uiReg, fail: uiNew, kind: 'other' });
  const ev = evaluate({ mode: 'baseline', ...s, manifest });
  check('baseline: UI-NEW fails with a non-assertion error (TypeError) -> verdict false', ev.verdict === false);
}
{
  const s = baselineSuites();
  s.api = tapSuite({ pass: apiReg, fail: apiNew, kind: 'assertion', exitCode: 0 });
  const ev = evaluate({ mode: 'baseline', ...s, manifest });
  check('baseline: runner exit code 0 although tests failed -> verdict false', ev.verdict === false);
}
{
  const s = solutionSuites();
  s.ui = vitestSuite({ pass: [...uiReg, ...uiNew], exitCode: 1 });
  const ev = evaluate({ mode: 'solution', ...s, manifest });
  check('solution: all pass but UI runner exit code 1 -> verdict false', ev.verdict === false);
}
{
  const s = solutionSuites();
  s.api = tapSuite({ pass: [...apiReg, ...apiNew], signal: 'SIGTERM', exitCode: null });
  const ev = evaluate({ mode: 'solution', ...s, manifest });
  check('solution: runner killed by a signal -> verdict false', ev.verdict === false);
}
{
  const s = solutionSuites();
  s.api = tapSuite({ pass: [...apiReg, ...apiNew], dropNames: [apiNew[0]] });
  const ev = evaluate({ mode: 'solution', ...s, manifest });
  check('missing test -> verdict false', ev.verdict === false && ev.reasons.some((r) => r.includes('missing test')));
}
{
  const s = solutionSuites();
  s.api = tapSuite({
    pass: [...apiReg, ...apiNew],
    extraResults: [{ name: apiNew[0], ok: true, skipped: false, failureKind: null }],
  });
  const ev = evaluate({ mode: 'solution', ...s, manifest });
  check('duplicate test -> verdict false', ev.verdict === false && ev.reasons.some((r) => r.includes('duplicate')));
}
{
  const s = solutionSuites();
  s.api = tapSuite({
    pass: [...apiReg, ...apiNew],
    extraResults: [{ name: 'NEW unexpected extra test', ok: true, skipped: false, failureKind: null }],
  });
  const ev = evaluate({ mode: 'solution', ...s, manifest });
  check('unexpected extra test -> verdict false', ev.verdict === false && ev.reasons.some((r) => r.includes('unexpected test')));
}
{
  const s = solutionSuites();
  s.api = tapSuite({ pass: [...apiReg, ...apiNew], summaryOverride: { tests: apiReg.length + apiNew.length, pass: 1, fail: 0, cancelled: 0, skipped: 0, todo: 0 } });
  const ev = evaluate({ mode: 'solution', ...s, manifest });
  check('TAP summary pass count mismatch -> verdict false', ev.verdict === false && ev.reasons.some((r) => r.includes('TAP summary pass')));
}
{
  const s = solutionSuites();
  s.api = tapSuite({ pass: [...apiReg, ...apiNew], planOverride: 99 });
  const ev = evaluate({ mode: 'solution', ...s, manifest });
  check('TAP plan line mismatch -> verdict false', ev.verdict === false && ev.reasons.some((r) => r.includes('TAP plan')));
}
{
  // only # tests / # pass / # fail present: # cancelled, # skipped and # todo are missing and must NOT default to 0
  const s = solutionSuites();
  s.api = tapSuite({ pass: [...apiReg, ...apiNew], summaryOverride: { tests: apiReg.length + apiNew.length, pass: apiReg.length + apiNew.length, fail: 0, cancelled: 0, skipped: 0 } });
  const ev = evaluate({ mode: 'solution', ...s, manifest });
  check(
    'TAP summary missing a required field (todo) -> verdict false',
    ev.verdict === false && ev.reasons.some((r) => r.includes('missing required field') && r.includes('todo')),
    ev.reasons.join('; '),
  );
}
{
  const s = solutionSuites();
  s.api = { ...s.api, summary: {} };
  const ev = evaluate({ mode: 'solution', ...s, manifest });
  check(
    'TAP summary empty -> verdict false',
    ev.verdict === false && ev.reasons.some((r) => r.includes('missing required field')),
  );
}
{
  const s = solutionSuites();
  s.ui = vitestSuite({ pass: [...uiReg, ...uiNew], summaryOverride: { total: 99, passed: 99, failed: 0, pending: 0, todo: 0 } });
  const ev = evaluate({ mode: 'solution', ...s, manifest });
  check('UI vitest summary mismatch -> verdict false', ev.verdict === false && ev.reasons.some((r) => r.includes('vitest summary')));
}
{
  const s = solutionSuites();
  s.ui = vitestSuite({ pass: [...uiReg, ...uiNew], summaryOverride: { total: uiReg.length + uiNew.length, passed: uiReg.length + uiNew.length, failed: 0, pending: 0, todo: 0, missing: ['numPassedTestSuites'] } });
  const ev = evaluate({ mode: 'solution', ...s, manifest });
  check(
    'vitest JSON summary reports missing required fields -> verdict false',
    ev.verdict === false && ev.reasons.some((r) => r.includes('missing required field')),
  );
}
{
  const s = solutionSuites();
  s.unit = unitSuite({ pass: unitNames.slice(1) });
  const ev = evaluate({ mode: 'solution', ...s, manifest });
  check('missing required unit test -> verdict false', ev.verdict === false && ev.reasons.some((r) => r.includes('missing required test')));
}
{
  const s = solutionSuites();
  s.unit = unitSuite({ pass: [...unitNames, 'UNIT-BACKEND extra passing solver test'] });
  const ev = evaluate({ mode: 'solution', ...s, manifest });
  check('solver-added passing unit test -> still verdict true', ev.verdict === true, ev.reasons.join('; '));
}
{
  const s = solutionSuites();
  s.unit = unitSuite({ pass: unitNames, fail: ['UNIT-BACKEND extra failing solver test'] });
  const ev = evaluate({ mode: 'solution', ...s, manifest });
  check('solver-added failing unit test -> verdict false', ev.verdict === false);
}
{
  const ev = evaluate({ mode: 'baseline', api: baselineSuites().api, ui: null, unit: unitSuite(), manifest, skippedParts: ['ui'] });
  check('partial run (--skip-ui) -> verdict false + partial true', ev.verdict === false && ev.partial === true);
}
{
  const ev = evaluate({ mode: 'solution', ...solutionSuites(), manifest, infra: ['backend process exited during start-up (code 1)'] });
  check('infrastructure failure -> verdict false even if every test looks fine', ev.verdict === false);
}
{
  const ev = evaluate({ mode: 'solution', ...solutionSuites(), manifest, infra: ['integrity: backend/test/api.test.js was modified (sha256 …)'] });
  check('integrity failure (modified shipped test file) -> verdict false', ev.verdict === false);
}

console.log('== unit: parsers');

{
  const tap = [
    'TAP version 13',
    'ok 1 - REG health endpoint',
    'not ok 2 - NEW total reflects status filter',
    '  ---',
    "  failureType: 'testCodeFailure'",
    "  error: |",
    "    AssertionError [ERR_ASSERTION]: expected 60 to equal 15",
    "      code: 'ERR_ASSERTION'",
    '  ...',
    '1..2',
    '# tests 2',
    '# pass 1',
    '# fail 1',
    '# cancelled 0',
    '# skipped 0',
    '# todo 0',
  ].join('\n');
  const parsed = parseTap(tap);
  check('parseTap: plan/summary/results', parsed.plan === 2 && parsed.summary.tests === 2 && parsed.summary.pass === 1 && parsed.summary.fail === 1 && parsed.results.length === 2);
  check('parseTap: failing test classified as assertion', parsed.results[1].ok === false && parsed.results[1].failureKind === 'assertion');
}
{
  const report = {
    numTotalTestSuites: 1,
    numPassedTestSuites: 1,
    numFailedTestSuites: 0,
    numTotalTests: 3,
    numPassedTests: 1,
    numFailedTests: 2,
    numPendingTests: 0,
    numTodoTests: 0,
    testResults: [
      {
        name: 'D:/x/src/__verifier__/verifier.spec.tsx',
        assertionResults: [
          { title: 'UI-REG renders', status: 'passed', failureMessages: [] },
          { title: 'UI-NEW resets page', status: 'failed', failureMessages: ["AssertionError: expected 2 to be 1"] },
          { title: 'UI-NEW stale', status: 'failed', failureMessages: ['TypeError: cannot read x'] },
        ],
      },
    ],
  };
  const parsed = parseVitestJson(report);
  check('parseVitestJson: names + status', parsed.length === 3 && parsed[0].ok === true && parsed[1].ok === false);
  check('parseVitestJson: failure kinds', parsed[1].failureKind === 'assertion' && parsed[2].failureKind === 'other');
  const prefixed = parseVitestJson(report, 'UNIT-BACKEND');
  check('parseVitestJson: prefix', prefixed[0].name === 'UNIT-BACKEND UI-REG renders');
  const s = vitestSummaryFromJson(report);
  check('vitestSummaryFromJson: complete report', s.total === 3 && s.passed === 1 && s.failed === 2 && s.pending === 0 && s.todo === 0 && s.missing.length === 0);
  const partial = vitestSummaryFromJson({ numTotalTests: 3, numPassedTests: 1, numFailedTests: 2, numPendingTests: 0 });
  check(
    'vitestSummaryFromJson: missing fields are recorded (not defaulted)',
    partial.missing.includes('numTodoTests') && partial.missing.includes('numTotalTestSuites') && partial.missing.includes('numPassedTestSuites') && partial.missing.includes('numFailedTestSuites'),
    JSON.stringify(partial.missing),
  );
}
{
  check('classifyUiFailure: assertion', classifyUiFailure('AssertionError: expected 2 to be 1') === 'assertion');
  check('classifyUiFailure: expected ... to ...', classifyUiFailure("expected '第 2 / 6 页' to be '第 1 / 6 页'") === 'assertion');
  check('classifyUiFailure: other (TypeError)', classifyUiFailure('TypeError: Cannot read properties of undefined') === 'other');
  check(
    'classifyUiFailure: TypeError quoting a matcher is NOT an assertion',
    classifyUiFailure("TypeError: Cannot read properties of undefined (reading 'toContain')") === 'other',
  );
  check(
    'classifyUiFailure: TypeError containing "expected ... to" is NOT an assertion',
    classifyUiFailure('TypeError: expected value to be a string') === 'other',
  );
  check('classifyUiFailure: ReferenceError is other', classifyUiFailure('ReferenceError: toBe is not defined') === 'other');
  check('classifyUiFailure: generic Error (timeout) is other', classifyUiFailure('Error: Test timed out in 5000ms.') === 'other');
  check('classifyUiFailure: multiline AssertionError is assertion', classifyUiFailure('AssertionError: expected 2 to be 1\n  at Object.<anonymous> (x.test.tsx:1:1)') === 'assertion');
  check('classifyUiFailure: infra (ECONNREFUSED)', classifyUiFailure('Error: connect ECONNREFUSED 127.0.0.1:3000') === 'infra');
  check('classifyUiFailure: empty -> other', classifyUiFailure('') === 'other');
}

// ------------------------------------------------------------------ integration: real fault injections / mutations

const wantsIntegration = process.argv.includes('--integration');

/** Run one verifier invocation and return { status, out }. */
function runVerifier(cwd, mode, env = {}, target = null) {
  const args = [join(cwd, 'verifier', 'run.mjs'), '--mode', mode];
  if (target) args.push('--target', target);
  const r = spawnSync(process.execPath, args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, ...env },
    timeout: 900000,
    maxBuffer: 64 * 1024 * 1024,
  });
  return { status: r.status, out: (r.stdout ?? '') + (r.stderr ?? '') };
}

async function integration() {
  console.log('== integration: fault injections / mutations against the workspace');

  const ws = join(root, 'workspace');
  const p = {
    server: join(ws, 'backend', 'src', 'server.js'),
    app: join(ws, 'backend', 'src', 'app.js'),
    repo: join(ws, 'backend', 'src', 'tasksRepo.js'),
    appTsx: join(ws, 'frontend', 'src', 'App.tsx'),
    shippedBackendTest: join(ws, 'backend', 'test', 'api.test.js'),
  };
  const orig = {};
  for (const [k, file] of Object.entries(p)) orig[k] = readFileSync(file, 'utf8');

  const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  const resetWorkspace = () => {
    const r = git('checkout', '--', 'workspace');
    if (r.status !== 0) throw new Error(`git checkout -- workspace failed: ${(r.stderr ?? '').slice(0, 200)}`);
  };
  const applySolution = () =>
    spawnSync(process.execPath, [join(root, 'reference-solution', 'apply.mjs'), '--target', ws], {
      cwd: root,
      encoding: 'utf8',
    }).status === 0;
  const applyPatch = (name) =>
    git('apply', '-p2', '--directory=workspace', '--ignore-whitespace', join(root, 'reference-solution', 'patches', name))
      .status === 0;

  const verify = (mode, env = {}) => runVerifier(root, mode, env);

  const solverExtraFiles = [
    join(ws, 'backend', 'test', 'solver_extra.test.js'),
    join(ws, 'frontend', 'src', 'solver_extra.test.tsx'),
  ];
  const removeExtra = () => {
    for (const f of solverExtraFiles) {
      try {
        if (existsSync(f)) unlinkSync(f);
      } catch {
        /* ignore */
      }
    }
  };

  try {
    resetWorkspace();

    // ---- baseline sanity + baseline-side injections -------------------------------
    let r = verify('baseline');
    check('sanity: baseline (initial workspace) passes with exit code 0', r.status === 0, `exit=${r.status}`);

    r = verify('solution');
    check('inject: solution mode on the unpatched workspace -> NOT MET (exit 1)', r.status === 1, `exit=${r.status}`);

    writeFileSync(p.server, "throw new Error('selftest: backend crash');\n" + orig.server, 'utf8');
    r = verify('baseline');
    check(
      'inject: backend crashes on start -> baseline NOT MET with an infra reason',
      r.status === 1 && /exited during start-up|did not become healthy/.test(r.out),
      `exit=${r.status}`,
    );
    resetWorkspace();

    writeFileSync(p.app, orig.app.replace('DEFAULT_PAGE_SIZE = 10', 'DEFAULT_PAGE_SIZE = 20'), 'utf8');
    r = verify('baseline');
    check('inject: default pageSize changed 10 -> 20 (regression) -> baseline NOT MET', r.status === 1, `exit=${r.status}`);
    resetWorkspace();

    writeFileSync(p.shippedBackendTest, orig.shippedBackendTest + '\n// selftest: tampered shipped test\n', 'utf8');
    r = verify('baseline');
    check(
      'inject: shipped unit test file modified (sha256 integrity) -> NOT MET',
      r.status === 1 && r.out.includes('integrity:'),
      `exit=${r.status}`,
    );
    resetWorkspace();

    // ---- reference solution state -------------------------------------------------
    check('sanity: reference-solution/apply.mjs applies cleanly', applySolution());

    r = verify('solution');
    check('sanity: reference solution -> solution mode passes with exit code 0', r.status === 0, `exit=${r.status}`);

    const solvedRepo = readFileSync(p.repo, 'utf8');
    const solvedTotalBlock = [
      '  const total = db',
      '    .prepare(`SELECT COUNT(*) AS c FROM tasks ${whereSql}`)',
      '    .get(...params).c;',
    ].join('\n');

    // mutation: hardcoded totals that match the 60-task seed statistics exactly
    const hardcodedRepo = solvedRepo.replace(
      solvedTotalBlock,
      '  const total = !status && !project ? 60 : !project ? 15 : !status ? 12 : 3; // selftest: hardcoded seed statistics',
    );
    writeFileSync(p.repo, hardcodedRepo, 'utf8');
    r = verify('solution');
    check(
      'inject: hardcoded totals matching the 60-task seed -> NOT MET (caught by the synthetic dataset)',
      r.status === 1 && r.out.includes('NEW synthetic dataset: all 20 combinations are computed from data'),
      `exit=${r.status}`,
    );
    resetWorkspace();
    applySolution();

    // mutation: one status-project combination ignores its project filter
    const brokenComboRepo = solvedRepo.replace(
      'export function listTasks(db, { status, project, page, pageSize }) {\n',
      "export function listTasks(db, { status, project, page, pageSize }) {\n  if (status === 'done' && project === 'alpha') project = null; // selftest: one combination ignores the project filter\n",
    );
    writeFileSync(p.repo, brokenComboRepo, 'utf8');
    r = verify('solution');
    check(
      'inject: one status-project combination ignores its project filter -> NOT MET',
      r.status === 1 && r.out.includes('NEW all 20 status-project combinations match on the seed dataset'),
      `exit=${r.status}`,
    );
    resetWorkspace();

    // mutation: backend-only fix
    check('sanity: backend.patch applies alone', applyPatch('backend.patch'));
    r = verify('solution');
    check(
      'inject: backend-only fix -> NOT MET (UI-NEW tests still fail)',
      r.status === 1 && r.out.includes('ui: runner exit code 1'),
      `exit=${r.status}`,
    );
    resetWorkspace();

    // mutation: frontend-only fix
    check('sanity: frontend.patch applies alone', applyPatch('frontend.patch'));
    r = verify('solution');
    check(
      'inject: frontend-only fix -> NOT MET (API NEW tests still fail)',
      r.status === 1 && r.out.includes('api: runner exit code 1'),
      `exit=${r.status}`,
    );
    resetWorkspace();

    // mutation: page reset only (backend fixed + setPage(1) added, no race handling)
    applyPatch('backend.patch');
    const pageResetOnly = orig.appTsx
      .replace(
        'onChange={(e) => setStatus(e.target.value)}',
        'onChange={(e) => {\n              setStatus(e.target.value);\n              setPage(1);\n            }}',
      )
      .replace(
        'onChange={(e) => setProject(e.target.value)}',
        'onChange={(e) => {\n              setProject(e.target.value);\n              setPage(1);\n            }}',
      );
    writeFileSync(p.appTsx, pageResetOnly, 'utf8');
    r = verify('solution');
    check(
      'inject: page reset fixed but race not handled -> NOT MET (stale-response tests fail)',
      r.status === 1 && r.out.includes('UI-NEW stale status response does not overwrite newer result'),
      `exit=${r.status}`,
    );
    resetWorkspace();

    // ---- solution state again: accept checks + abnormal-exit injection ---------------
    applySolution();
    r = verify('solution');
    check('sanity: reference solution re-applied -> solution mode passes with exit code 0', r.status === 0, `exit=${r.status}`);

    writeFileSync(
      solverExtraFiles[0],
      "import { it, expect } from 'vitest';\nit('solver extra backend test', () => { expect(1 + 1).toBe(2); });\n",
      'utf8',
    );
    writeFileSync(
      solverExtraFiles[1],
      "import { it, expect } from 'vitest';\nit('solver extra frontend test', () => { expect(1 + 1).toBe(2); });\n",
      'utf8',
    );
    r = verify('solution');
    check('accept: solver-added passing unit tests -> solution still passes (exit 0)', r.status === 0, `exit=${r.status}`);
    removeExtra();

    r = verify('solution', { VERIFIER_SELFTEST_CRASH_AFTER_ALL_PASS: '1' });
    check('inject: printed every PASS then exited abnormally (code 3) -> NOT MET', r.status === 1, `exit=${r.status}`);
    resetWorkspace();

    // ---- accept: the second (alternative) correct implementation in a separate clone ----
    const tmpAlt = mkdtempSync(join(tmpdir(), 'verifier-alt-'));
    try {
      const clone = spawnSync('git', ['clone', '--quiet', root, tmpAlt], { encoding: 'utf8', timeout: 120000 });
      if (clone.status !== 0) {
        check('accept: alternative correct implementation -> solution mode passes (exit 0)', false, `git clone failed: ${(clone.stderr ?? '').slice(0, 160)}`);
      } else {
        const npmCi = (cwd) =>
          spawnSync('npm', ['ci', '--no-audit', '--no-fund'], {
            cwd,
            encoding: 'utf8',
            shell: process.platform === 'win32',
            timeout: 600000,
          }).status === 0;
        const depsOk = npmCi(join(tmpAlt, 'workspace', 'backend')) && npmCi(join(tmpAlt, 'workspace', 'frontend'));
        const altApplied =
          depsOk &&
          spawnSync(process.execPath, [join(tmpAlt, 'alternatives', 'apply-alt.mjs'), '--target', join(tmpAlt, 'workspace')], {
            cwd: tmpAlt,
            encoding: 'utf8',
          }).status === 0;
        const altRun = altApplied
          ? runVerifier(tmpAlt, 'solution', {}, join(tmpAlt, 'workspace'))
          : { status: -1, out: 'dependency install or alternative apply failed' };
        check(
          'accept: alternative correct implementation (seq-based race fix + window-function total) -> solution mode passes (exit 0)',
          altApplied && altRun.status === 0,
          `exit=${altRun.status}`,
        );
      }
    } finally {
      try {
        rmSync(tmpAlt, { recursive: true, force: true });
      } catch {
        /* Windows may hold locks on a freshly used node_modules; the temp dir is disposable */
      }
    }
  } finally {
    // restore the workspace and drop any injected files, whatever happened above
    removeExtra();
    try {
      resetWorkspace();
    } catch {
      for (const [k, file] of Object.entries(p)) writeFileSync(file, orig[k], 'utf8');
    }
    try {
      const st = git('status', '--short');
      if (st.status === 0 && (st.stdout ?? '').trim() !== '') {
        console.log('  [note] workspace not clean after integration, files:');
        console.log((st.stdout ?? '').trim());
      }
    } catch {
      /* ignore */
    }
  }
}

if (wantsIntegration) {
  await integration();
}

console.log('');
if (failed === 0) {
  console.log(`selftest: ALL OK (${wantsIntegration ? 'unit + integration' : 'unit only'}; ${passed} checks)`);
  process.exit(0);
} else {
  console.log(`selftest: FAILED (${failed} failed / ${passed} ok)`);
  process.exit(1);
}
