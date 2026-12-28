#!/usr/bin/env node
/**
 * Verifier orchestrator for the task "迷你任务看板：筛选+分页组合漏项与在途请求竞态的缺陷修复".
 *
 * Usage:
 *   node verifier/run.mjs --mode baseline   [--target ../workspace]   # initial workspace: REG pass, NEW fail
 *   node verifier/run.mjs --mode solution   [--target ../workspace]   # reference solution: all tests pass
 *   node verifier/run.mjs --mode submission [--target <workspace>]    # a solver's delivery: all tests pass
 *
 * Options:
 *   --skip-api       only run the UI suite  (PARTIAL run — never counts as acceptance, exit code 3)
 *   --skip-ui        only run the API suite (PARTIAL run — never counts as acceptance, exit code 3)
 *   --json <file>    also write the machine-readable result
 *   --target <dir>   workspace directory (default: ../workspace relative to this script; relative paths are
 *                    resolved against the current working directory)
 *
 * Exit codes:
 *   0  full run, verdict OK
 *   1  full run, verdict NOT MET
 *   2  preconditions missing (node_modules etc.) or bad arguments
 *   3  partial run (--skip-api / --skip-ui): NOT a complete acceptance run
 *
 * Fail-closed guarantees (see verifier/lib.mjs evaluate()):
 *   - backend not starting / dying during the suite => infrastructure failure => verdict NOT MET;
 *   - every child process result is checked: exit code, kill signal, spawn error — in solution/submission
 *     mode all runners must exit 0, in baseline mode they must exit 1 (the normal "tests failed" code);
 *     a runner that crashes (other exit code, or killed by a signal) is NOT MET even when every test
 *     already printed PASS;
 *   - API TAP output must carry the plan line 1..N and a summary (# tests / # pass / # fail / cancelled /
 *     skipped / todo) consistent with the parsed results and with verifier/manifest.json;
 *   - the UI run's vitest JSON report must match manifest.json (names, counts) and its summary counters
 *     must agree with the parsed results;
 *   - the workspace's own unit tests are run separately (backend + frontend vitest with --reporter=json)
 *     and must pass. The shipped unit tests listed in manifest.unit.tests must exist and pass; a solver
 *     may ADD own unit tests, and those must pass too (they never cause a rejection just for existing);
 *   - baseline mode requires every REG test to pass and every NEW test to fail with an assertion-style
 *     failure (infra / other failure kinds are rejected);
 *   - partial runs are reported as PARTIAL and exit with code 3.
 */
import { spawn, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import net from 'node:net';
import {
  evaluate,
  parseTap,
  parseVitestJson,
  stripAnsi,
  vitestSummaryFromJson,
} from './lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf('--' + name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : def;
};
const flag = (name) => args.includes('--' + name);

const mode = opt('mode', 'solution');
if (!['baseline', 'solution', 'submission'].includes(mode)) {
  console.error(`unknown --mode "${mode}" (expected baseline | solution | submission)`);
  process.exit(2);
}
const target = resolve(process.cwd(), opt('target', join(here, '..', 'workspace')));
const jsonOut = opt('json', null);
const skipApi = flag('skip-api');
const skipUi = flag('skip-ui');

const backendDir = join(target, 'backend');
const frontendDir = join(target, 'frontend');

const manifest = JSON.parse(readFileSync(join(here, 'manifest.json'), 'utf8'));

function run(cmd, cmdArgs, opts = {}) {
  const res = spawnSync(cmd, cmdArgs, {
    encoding: 'utf8',
    shell: process.platform === 'win32',
    maxBuffer: 64 * 1024 * 1024,
    timeout: 300000, // every child process is bounded; a hung child becomes an infra failure
    ...opts,
  });
  return {
    status: res.status,
    signal: res.signal ?? null,
    stdout: res.stdout ?? '',
    stderr: res.stderr ?? '',
    error: res.error ? String(res.error.message ?? res.error) : null,
  };
}

/** SHA256 of the LF-normalised text content (a CRLF checkout of the same file hashes the same). */
const sha256 = (file) =>
  createHash('sha256').update(readFileSync(file, 'utf8').replace(/\r\n/g, '\n'), 'utf8').digest('hex');

/** The shipped (existing) test files must stay byte-identical — see manifest.integrity.sha256. */
function checkIntegrity(infra) {
  for (const [rel, expected] of Object.entries(manifest.integrity?.sha256 ?? {})) {
    const file = join(target, rel);
    if (!existsSync(file)) {
      infra.push(`integrity: required test file is missing: ${rel}`);
      continue;
    }
    const got = sha256(file);
    if (got !== expected) {
      infra.push(
        `integrity: ${rel} was modified (sha256 ${got.slice(0, 16)}… != expected ${expected.slice(0, 16)}…)`,
      );
    }
  }
}

/**
 * Verifier-owned synthetic dataset (never written into the workspace):
 * 26 tasks, ids 101..126, uneven status x project counts (0..3) and scrambled createdAt with ties.
 * Hardcoded totals that happen to match the 60-task seed fail against this dataset.
 */
const SYNTH_STATUSES = ['todo', 'in_progress', 'done', 'blocked'];
const SYNTH_PROJECTS = ['alpha', 'bravo', 'charlie', 'delta', 'echo'];
const SYNTH_MATRIX = [
  // alpha bravo charlie delta echo   (rows: todo, in_progress, done, blocked)
  [3, 2, 1, 2, 0],
  [1, 1, 2, 1, 1],
  [2, 3, 1, 1, 0],
  [1, 0, 1, 1, 2],
];

function syntheticTasks() {
  const rows = [];
  let id = 101;
  let seq = 0;
  const base = Date.UTC(2026, 1, 1);
  for (let si = 0; si < SYNTH_STATUSES.length; si++) {
    for (let pi = 0; pi < SYNTH_PROJECTS.length; pi++) {
      for (let k = 0; k < SYNTH_MATRIX[si][pi]; k++) {
        const offsetHours = (seq * 7) % 13; // scrambled relative to id, with ties
        const ts = new Date(base + offsetHours * 3600_000).toISOString();
        rows.push({
          id,
          title: `合成任务 #${id}`,
          description: `verifier synthetic task ${id}`,
          status: SYNTH_STATUSES[si],
          project: SYNTH_PROJECTS[pi],
          createdAt: ts,
          updatedAt: ts,
        });
        id++;
        seq++;
      }
    }
  }
  return rows;
}

function buildSyntheticDb(dbFile) {
  const backendRequire = createRequire(join(backendDir, 'package.json'));
  const Database = backendRequire('better-sqlite3');
  const db = new Database(dbFile);
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL,
      project TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );`);
    const insert = db.prepare(
      'INSERT INTO tasks (id, title, description, status, project, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    const rows = syntheticTasks();
    db.transaction(() => {
      for (const r of rows) {
        insert.run(r.id, r.title, r.description, r.status, r.project, r.createdAt, r.updatedAt);
      }
    })();
    return rows.length;
  } finally {
    try {
      db.close();
    } catch {
      /* ignore */
    }
  }
}

function freePort() {
  return new Promise((resolvePort, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolvePort(port));
    });
  });
}

async function waitForHealth(url, timeoutMs = 60000, isDead = () => false) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (isDead()) return false;
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (r.ok) return true;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

function readJsonReport(file, label, exitCode, infra) {
  if (!existsSync(file)) {
    infra.push(`${label} produced no JSON report (exit code ${exitCode})`);
    return null;
  }
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    infra.push(`${label} JSON report could not be parsed (${e.message})`);
    return null;
  }
}

// ---------------------------------------------------------------- workspace unit tests
function runUnitSuite(infra) {
  console.log('== existing workspace unit tests (backend vitest + frontend vitest)');
  const results = [];
  const tmp = mkdtempSync(join(tmpdir(), 'verifier-unit-'));

  // --- backend
  const beFile = join(tmp, 'backend.json');
  const be = run('npx', ['vitest', 'run', '--reporter=json', `--outputFile=${beFile}`], {
    cwd: backendDir,
    env: { ...process.env, CI: '1' },
    timeout: 300000,
  });
  const beParsed = readJsonReport(beFile, 'backend unit tests', be.status, infra);
  if (beParsed) {
    for (const r of parseVitestJson(beParsed, 'UNIT-BACKEND')) results.push(r);
  }
  if (be.status !== 0) infra.push(`backend unit test runner exited with code ${be.status}`);
  if (be.signal) infra.push(`backend unit test runner killed by signal ${be.signal}`);

  // --- frontend: run before the verifier spec is copied in, so only the workspace's own specs run.
  const feFile = join(tmp, 'frontend.json');
  const fe = run('npx', ['vitest', 'run', '--reporter=json', `--outputFile=${feFile}`], {
    cwd: frontendDir,
    env: { ...process.env, CI: '1' },
    timeout: 300000,
  });
  const feParsed = readJsonReport(feFile, 'frontend unit tests', fe.status, infra);
  const feSummary = vitestSummaryFromJson(feParsed);
  const feMissing = feSummary ? feSummary.missing : ['(no JSON report)'];

  let shippedTests = 0;
  let shippedPassed = 0;
  for (const tr of feParsed?.testResults ?? []) {
    const file = String(tr.name ?? '').replace(/\\/g, '/');
    if (file.endsWith(manifest.unit.frontendSpec)) {
      for (const a of tr.assertionResults ?? []) {
        shippedTests++;
        if (a.status === 'passed') shippedPassed++;
      }
    }
  }

  const expectFe = manifest.unit.frontendCount;
  const feOk =
    fe.status === 0 &&
    !!feSummary &&
    feMissing.length === 0 &&
    feSummary.total >= expectFe &&
    feSummary.passed === feSummary.total &&
    feSummary.failed === 0 &&
    feSummary.pending === 0 &&
    feSummary.todo === 0 &&
    shippedTests >= expectFe &&
    shippedPassed === shippedTests;
  if (!feOk) {
    infra.push(
      `frontend unit tests: expected ${expectFe} shipped tests in ${manifest.unit.frontendSpec} to pass ` +
        `(saw ${shippedPassed}/${shippedTests} in that file), missingSummaryFields=[${feMissing.join(', ')}], ` +
        `summary=${feSummary ? JSON.stringify({ total: feSummary.total, passed: feSummary.passed, failed: feSummary.failed }) : 'null'} (exit code ${fe.status})`,
    );
  }
  results.push({
    name: 'UNIT-FRONTEND existing unit tests',
    ok: feOk,
    skipped: false,
    failureKind: feOk ? null : 'assertion',
  });

  rmSync(tmp, { recursive: true, force: true });
  return { results };
}

// ---------------------------------------------------------------- backend API suite
async function startBackend(port, dbPath, infra) {
  const serverEntry = join(backendDir, 'src', 'server.js');
  if (!existsSync(serverEntry)) {
    infra.push(`backend entry point missing: ${serverEntry}`);
    return null;
  }
  const server = spawn(process.execPath, [serverEntry], {
    cwd: backendDir,
    env: { ...process.env, PORT: String(port), DB_PATH: dbPath },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', () => {});
  server.stderr.on('data', (d) => process.stderr.write('[backend] ' + d));

  const healthy = await waitForHealth(
    `http://127.0.0.1:${port}/api/health`,
    60000,
    () => server.exitCode !== null,
  );
  if (!healthy) {
    infra.push(
      server.exitCode !== null
        ? `backend process exited during start-up (code ${server.exitCode})`
        : 'backend did not become healthy on /api/health within 60s',
    );
    await stopServer(server);
    return null;
  }
  return { server, baseUrl: `http://127.0.0.1:${port}/api` };
}

/** Ask the server to exit, wait up to 3s, then escalate to SIGKILL — no orphaned backends. */
async function stopServer(server) {
  if (!server || server.exitCode !== null) return;
  server.kill();
  await new Promise((resolveStop) => {
    const timer = setTimeout(() => {
      try {
        server.kill('SIGKILL');
      } catch {
        /* ignore */
      }
      resolveStop();
    }, 3000);
    server.once('exit', () => {
      clearTimeout(timer);
      resolveStop();
    });
  });
}

async function runApiSuite(infra) {
  console.log('== start backends (fresh sqlite db: seed dataset + verifier synthetic dataset)');
  const tmpDir = mkdtempSync(join(tmpdir(), 'taskboard-verifier-'));
  const seedDb = join(tmpDir, 'seed.sqlite');
  const synthDb = join(tmpDir, 'synthetic.sqlite');
  try {
    buildSyntheticDb(synthDb);
  } catch (e) {
    infra.push(`could not build the verifier synthetic dataset (${e.message ?? e})`);
    return null;
  }

  const portSeed = await freePort();
  const portSynth = await freePort();
  const seed = await startBackend(portSeed, seedDb, infra);
  if (!seed) return null;
  const synth = await startBackend(portSynth, synthDb, infra);
  if (!synth) {
    await stopServer(seed.server);
    return null;
  }

  try {
    console.log(
      `== backends up: seed http://127.0.0.1:${portSeed}/api  synthetic http://127.0.0.1:${portSynth}/api`,
    );
    console.log('== run API suite (node:test, black-box HTTP)');
    const t = run(
      process.execPath,
      ['--test', '--test-reporter=tap', join(here, 'api.test.mjs')],
      {
        env: { ...process.env, BASE_URL: seed.baseUrl, BASE_URL_SYNTH: synth.baseUrl },
        cwd: here,
        shell: false,
        timeout: 240000,
      },
    );
    if (seed.server.exitCode !== null) {
      infra.push(`backend (seed) exited during the API suite (code ${seed.server.exitCode})`);
    }
    if (synth.server.exitCode !== null) {
      infra.push(`backend (synthetic) exited during the API suite (code ${synth.server.exitCode})`);
    }
    for (const [label, url] of [
      ['seed', `http://127.0.0.1:${portSeed}`],
      ['synthetic', `http://127.0.0.1:${portSynth}`],
    ]) {
      try {
        const stillUp = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(5000) });
        if (!stillUp.ok) infra.push(`backend (${label}) /api/health returned ${stillUp.status} after the API suite`);
      } catch {
        infra.push(`backend (${label}) is not reachable after the API suite`);
      }
    }
    const raw = stripAnsi(t.stdout) + '\n' + stripAnsi(t.stderr);
    const parsed = parseTap(raw);
    const runner = { exitCode: t.status, signal: t.signal, error: t.error };
    if (t.error) infra.push(`API suite runner failed to start or timed out (${t.error})`);
    if (parsed.results.length === 0) {
      console.error(raw.slice(-3000));
      infra.push(`API suite produced no TAP results (exit code ${t.status})`);
      return null;
    }
    const diagnostics = raw
      .split(/\r?\n/)
      .filter((l) => l.includes('[PERF]'))
      .map((l) => l.replace(/^#\s*/, '').trim());
    for (const line of diagnostics) console.log('  ' + line);
    return { results: parsed.results, summary: parsed.summary, plan: parsed.plan, runner, diagnostics };
  } finally {
    await stopServer(seed.server);
    await stopServer(synth.server);
    try {
      rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      /* Windows may keep the sqlite files locked for a moment after the servers exit; the temp dir is disposable */
    }
  }
}

// ---------------------------------------------------------------- UI suite (vitest + jsdom)
function runUiSuite(infra) {
  const specSrc = join(here, 'ui', 'verifier.spec.tsx');

  // A per-run, exclusive staging directory under the candidate's src/.
  //   - never overwrites an existing candidate file/directory (a path conflict is reported);
  //   - never removes a candidate directory recursively: only the one file this run copied
  //     and the (now empty) staging directory this run created are cleaned up.
  const runId = `${process.pid}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const stagingName = `__verifier_${runId}__`;
  const stagingDir = join(frontendDir, 'src', stagingName);
  const stagedSpec = join(stagingDir, 'verifier.spec.tsx');

  if (existsSync(stagingDir)) {
    infra.push(`UI suite staging path conflict: ${stagingDir} already exists — refusing to overwrite it`);
    return null;
  }
  try {
    mkdirSync(stagingDir, { recursive: false }); // exclusive create; throws if the path appeared meanwhile
  } catch (e) {
    infra.push(`could not create the UI suite staging directory ${stagingDir} (${e.code ?? e.message})`);
    return null;
  }
  try {
    copyFileSync(specSrc, stagedSpec);
  } catch (e) {
    try {
      rmdirSync(stagingDir);
    } catch {
      /* ignore */
    }
    infra.push(`could not copy the UI suite spec into ${stagingDir} (${e.code ?? e.message})`);
    return null;
  }

  const tmp = mkdtempSync(join(tmpdir(), 'verifier-ui-'));
  const jsonFile = join(tmp, 'ui.json');
  try {
    console.log(`== run UI suite (vitest + jsdom, staged in src/${stagingName})`);
    const r = run(
      'npx',
      ['vitest', 'run', stagingName, '--reporter=json', `--outputFile=${jsonFile}`],
      { cwd: frontendDir, env: { ...process.env, CI: '1' }, timeout: 300000 },
    );
    const parsed = readJsonReport(jsonFile, 'UI suite', r.status, infra);
    const results = parsed ? parseVitestJson(parsed) : [];
    const summary = vitestSummaryFromJson(parsed);
    const runner = { exitCode: r.status, signal: r.signal, error: r.error };
    if (r.error) infra.push(`UI suite runner failed to start or timed out (${r.error})`);
    if (!parsed) console.error((stripAnsi(r.stdout) + '\n' + stripAnsi(r.stderr)).slice(-3000));
    return { results, summary, runner };
  } finally {
    // clean up only what this run created: the staged spec file, then the (empty) directory
    // with a non-recursive rmdir (anything else left inside by someone else is never deleted).
    try {
      rmSync(stagedSpec, { force: true });
    } catch {
      /* ignore */
    }
    try {
      rmdirSync(stagingDir);
    } catch (e) {
      console.error(`[verifier] could not remove the UI staging directory ${stagingDir}: ${e.code ?? e.message}`);
    }
    rmSync(tmp, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------- main
const skippedParts = [];
if (skipApi) skippedParts.push('api');
if (skipUi) skippedParts.push('ui');

console.log(
  `verifier: mode=${mode} target=${target}${skippedParts.length ? ` (PARTIAL: skip ${skippedParts.join('+')})` : ''}`,
);

if (!existsSync(join(backendDir, 'node_modules'))) {
  console.error(`missing ${join(backendDir, 'node_modules')} — run "npm ci" in ${backendDir} first`);
  process.exit(2);
}
if (!existsSync(join(frontendDir, 'node_modules'))) {
  console.error(`missing ${join(frontendDir, 'node_modules')} — run "npm ci" in ${frontendDir} first`);
  process.exit(2);
}

const infra = [];
checkIntegrity(infra);
const unit = runUnitSuite(infra);
let api = null;
let ui = null;
if (!skipApi) api = await runApiSuite(infra);
if (!skipUi) ui = runUiSuite(infra);

const allResults = [...unit.results, ...(api?.results ?? []), ...(ui?.results ?? [])];

console.log('\n== results');
for (const r of allResults) {
  const group = r.name.startsWith('UNIT-')
    ? 'unit'
    : r.name.startsWith('REG ') || r.name.startsWith('UI-REG')
      ? 'reg'
      : 'new';
  console.log(
    `  [${r.ok ? 'PASS' : 'FAIL'}] (${group}) ${r.name}${r.failureKind && !r.ok ? `  <${r.failureKind}>` : ''}`,
  );
}

const ev = evaluate({ mode, api, ui, unit, manifest, infra, skippedParts });

console.log(
  `\nREG: ${ev.counts.regPass}/${ev.counts.regTotal} pass | NEW: ${ev.counts.newPass}/${ev.counts.newTotal} pass | ` +
    `UNIT: ${ev.counts.unitPass}/${ev.counts.unitTotal} pass | total ${ev.counts.total + ev.counts.unitTotal}`,
);
console.log(
  `runners: api=${api?.runner ? `${api.runner.exitCode}${api.runner.signal ? '/' + api.runner.signal : ''}` : 'skipped'} ` +
    `ui=${ui?.runner ? `${ui.runner.exitCode}${ui.runner.signal ? '/' + ui.runner.signal : ''}` : 'skipped'}`,
);
if (ev.reasons.length > 0) {
  console.log('\nreasons:');
  for (const reason of ev.reasons) console.log('  - ' + reason);
}

if (ev.partial) {
  console.log(`\nVERDICT: PARTIAL — skipped suite(s) [${skippedParts.join(', ')}]; this is NOT a complete acceptance run.`);
} else if (ev.verdict) {
  console.log(`\nVERDICT: OK — ${mode} expectation met (${ev.counts.total + ev.counts.unitTotal} checks)`);
} else {
  console.log(`\nVERDICT: NOT MET — ${mode} expectation failed`);
}

if (jsonOut) {
  writeFileSync(
    jsonOut,
    JSON.stringify(
      {
        mode,
        target,
        verdict: ev.verdict,
        partial: ev.partial,
        reasons: ev.reasons,
        counts: ev.counts,
        diagnostics: api?.diagnostics ?? [],
        runners: { api: api?.runner ?? null, ui: ui?.runner ?? null },
        tapSummary: api?.summary ?? null,
        uiSummary: ui?.summary ?? null,
        results: allResults,
      },
      null,
      2,
    ),
    'utf8',
  );
}

if (ev.partial) process.exit(3);
process.exit(ev.verdict ? 0 : 1);
