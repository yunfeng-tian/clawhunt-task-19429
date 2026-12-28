# VERIFICATION — 真实运行记录

> 说明：以下命令与输出均为**在全新干净 clone 上实际执行**的原始记录（仅去掉终端颜色码与本机路径，`<repo>` 表示干净 clone 的本地路径）。
>
> - 被验证的提交：`aa094ff599010968519cfe4a2366e6c191d66b90`（main，见第 0 节）
> - 干净 clone 来源：`git clone https://github.com/yunfeng-tian/clawhunt-task-19429.git <repo>`
> - 环境：Windows 11 家庭中文版（NT 10.0.26300，x64）；**Node.js v20.20.2**；**npm 10.8.2**；git 2.53.0.windows.2
> - `verifier/selftest.mjs --integration` 会临时改动并恢复 `workspace/`，只在可丢弃的干净 clone 中运行

## 0. 环境版本与干净 clone

```
$ git clone https://github.com/yunfeng-tian/clawhunt-task-19429.git <repo>
$ cd <repo> && git log --oneline -3
aa094ff feat: task 19429 package - TASK.md, reference-solution patches, verifier selftest + docs
f6b167b chore: initial workspace baseline for task 19429 (mini task board, Vite+React + Express+SQLite) + verifier

$ git status --short
（空：初始 workspace 干净）

$ node -v && npm -v && git --version
v20.20.2
10.8.2
git version 2.53.0.windows.2
```

## 1. 干净工作区依赖安装（`npm ci`）

```
$ cd <repo>/workspace/backend && npm ci            # exit 0
added 169 packages in 3s

$ cd <repo>/workspace/frontend && npm ci           # exit 0
added 168 packages in 4s
```

（无 `EBADENGINE`；版本由 `package-lock.json` 锁定；better-sqlite3 11.10.0 使用 Node 20 的预编译二进制。）

## 2. 既有单元测试（初始 workspace，手工独立执行）

```
$ cd <repo>/workspace/backend && npm test        # exit 0
 RUN  v2.1.9 <repo>/workspace/backend

 ✓ test/api.test.js (4 tests) 59ms

 Test Files  1 passed (1)
      Tests  4 passed (4)
   Duration  722ms
```

```
$ cd <repo>/workspace/frontend && npm test       # exit 0
 RUN  v2.1.9 <repo>/workspace/frontend

 ✓ src/App.test.tsx (2 tests) 53ms

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Duration  1.34s
```

```
$ cd <repo>/workspace/frontend && npm run build   # exit 0
vite v5.4.21 building for production...
✓ 32 modules transformed.
dist/index.html                   0.41 kB │ gzip:  0.30 kB
dist/assets/index-DNKM9E0i.css    0.97 kB │ gzip:  0.49 kB
dist/assets/index-8F9kmt1_.js   145.00 kB │ gzip: 46.85 kB
✓ built in 379ms
```

## 3. verifier：初始 workspace（`--mode baseline`，完整运行）

```
$ node verifier/run.mjs --mode baseline --target workspace
verifier: mode=baseline target=<repo>\workspace
== existing workspace unit tests (backend vitest + frontend vitest)
== start backend (fresh sqlite db)
== start backend on 127.0.0.1:65183
== run API suite (node:test, black-box HTTP)
== run UI suite (vitest + jsdom)

== results
  [PASS] (unit) UNIT-BACKEND seeds 60 tasks deterministically
  [PASS] (unit) UNIT-BACKEND lists the first page with default paging and fields
  [PASS] (unit) UNIT-BACKEND filters items by status and project
  [PASS] (unit) UNIT-BACKEND rejects invalid query parameters and unknown task
  [PASS] (unit) UNIT-FRONTEND existing unit tests
  [PASS] (reg) REG health endpoint
  [PASS] (reg) REG list tasks default paging
  [PASS] (reg) REG pagination walks all tasks without duplicates
  [PASS] (reg) REG filter by status returns only matching items
  [PASS] (reg) REG filter by project returns only matching items
  [PASS] (reg) REG filter by status and project combined
  [PASS] (reg) REG invalid queries return 400
  [PASS] (reg) REG unknown task returns 404
  [PASS] (reg) REG out-of-range page returns empty items
  [FAIL] (new) NEW total reflects status filter  <assertion>
  [FAIL] (new) NEW total reflects project filter  <assertion>
  [FAIL] (new) NEW total reflects combined filters  <assertion>
  [FAIL] (new) NEW filtered pagination stays consistent across pages  <assertion>
  [FAIL] (new) NEW out-of-range filtered page keeps filtered total  <assertion>
  [FAIL] (new) NEW performance: filtered list p95 under 500 ms  <assertion>
  [PASS] (reg) UI-REG renders first page tasks and paginator info
  [PASS] (reg) UI-REG status filter requests filtered page 1 with status param
  [PASS] (reg) UI-REG project filter requests filtered page 1 with project param
  [PASS] (reg) UI-REG next and prev buttons move between pages
  [FAIL] (new) UI-NEW changing status filter resets page to 1  <assertion>
  [FAIL] (new) UI-NEW changing project filter resets page to 1  <assertion>
  [FAIL] (new) UI-NEW filtered first page is shown after filter change from page 2  <assertion>
  [FAIL] (new) UI-NEW stale status response does not overwrite newer result  <assertion>
  [FAIL] (new) UI-NEW stale project response does not overwrite newer result  <assertion>

REG: 13/13 pass | NEW: 0/11 pass | UNIT: 5/5 pass | total 29
runners: api=1 ui=1

VERDICT: OK — baseline expectation met (29 checks)
exit=0
```

要点：baseline 下 11 条 NEW/UI-NEW **全部以 `<assertion>` 失败**（不是 `infra`、不是 `TypeError`），两个测试子进程退出码 `api=1 ui=1`（有失败用例时的正常退出码），既有单元测试 5/5 通过。

## 4. 应用参考解

```
$ node reference-solution/apply.mjs --target workspace   # exit 0
applied <repo>\reference-solution\patches\backend.patch
applied <repo>\reference-solution\patches\frontend.patch
reference solution applied to <repo>\workspace

$ git status --short
 M workspace/backend/src/tasksRepo.js
 M workspace/frontend/src/App.tsx
 M workspace/frontend/src/api.ts
```

## 5. verifier：参考解（`--mode solution`，完整运行）

```
$ node verifier/run.mjs --mode solution --target workspace
verifier: mode=solution target=<repo>\workspace
== existing workspace unit tests (backend vitest + frontend vitest)
== start backend (fresh sqlite db)
== start backend on 127.0.0.1:61020
== run API suite (node:test, black-box HTTP)
  [PERF] filtered-list p95_ms=0.72 mean_ms=0.58 max_ms=0.72 n=20
== run UI suite (vitest + jsdom)

== results
  [PASS] (unit) UNIT-BACKEND seeds 60 tasks deterministically
  [PASS] (unit) UNIT-BACKEND lists the first page with default paging and fields
  [PASS] (unit) UNIT-BACKEND filters items by status and project
  [PASS] (unit) UNIT-BACKEND rejects invalid query parameters and unknown task
  [PASS] (unit) UNIT-FRONTEND existing unit tests
  [PASS] (reg) REG health endpoint
  [PASS] (reg) REG list tasks default paging
  [PASS] (reg) REG pagination walks all tasks without duplicates
  [PASS] (reg) REG filter by status returns only matching items
  [PASS] (reg) REG filter by project returns only matching items
  [PASS] (reg) REG filter by status and project combined
  [PASS] (reg) REG invalid queries return 400
  [PASS] (reg) REG unknown task returns 404
  [PASS] (reg) REG out-of-range page returns empty items
  [PASS] (new) NEW total reflects status filter
  [PASS] (new) NEW total reflects project filter
  [PASS] (new) NEW total reflects combined filters
  [PASS] (new) NEW filtered pagination stays consistent across pages
  [PASS] (new) NEW out-of-range filtered page keeps filtered total
  [PASS] (new) NEW performance: filtered list p95 under 500 ms
  [PASS] (reg) UI-REG renders first page tasks and paginator info
  [PASS] (reg) UI-REG status filter requests filtered page 1 with status param
  [PASS] (reg) UI-REG project filter requests filtered page 1 with project param
  [PASS] (reg) UI-REG next and prev buttons move between pages
  [PASS] (new) UI-NEW changing status filter resets page to 1
  [PASS] (new) UI-NEW changing project filter resets page to 1
  [PASS] (new) UI-NEW filtered first page is shown after filter change from page 2
  [PASS] (new) UI-NEW stale status response does not overwrite newer result
  [PASS] (new) UI-NEW stale project response does not overwrite newer result

REG: 13/13 pass | NEW: 11/11 pass | UNIT: 5/5 pass | total 29
runners: api=0 ui=0

VERDICT: OK — solution expectation met (29 checks)
exit=0
```

（本次 `[PERF]` 实测：`p95_ms=0.72 mean_ms=0.58 max_ms=0.72 n=20`，阈值 `p95 < 500 ms`。）

## 6. 恢复初始 workspace 并确认干净

```
$ git checkout -- workspace       # exit 0
$ git status --short
（空）
```

## 7. verifier 自检：判定逻辑单测（`node verifier/selftest.mjs`，32 条）

```
$ node verifier/selftest.mjs            # exit 0
== unit: verdict logic (evaluate)
  [OK]   solution: everything passes -> verdict true
  [OK]   solution: one NEW test fails -> verdict false
  [OK]   solution: one REG test fails -> verdict false
  [OK]   baseline: REG pass & NEW fail with assertions -> verdict true
  [OK]   baseline: a NEW test unexpectedly passes -> verdict false
  [OK]   baseline: NEW fails with an infrastructure error -> verdict false
  [OK]   baseline: UI-NEW fails with a non-assertion error (TypeError) -> verdict false
  [OK]   baseline: runner exit code 0 although tests failed -> verdict false
  [OK]   solution: all pass but UI runner exit code 1 -> verdict false
  [OK]   solution: runner killed by a signal -> verdict false
  [OK]   missing test -> verdict false
  [OK]   duplicate test -> verdict false
  [OK]   unexpected extra test -> verdict false
  [OK]   TAP summary pass count mismatch -> verdict false
  [OK]   TAP plan line mismatch -> verdict false
  [OK]   UI vitest summary mismatch -> verdict false
  [OK]   missing required unit test -> verdict false
  [OK]   solver-added passing unit test -> still verdict true
  [OK]   solver-added failing unit test -> verdict false
  [OK]   partial run (--skip-ui) -> verdict false + partial true
  [OK]   infrastructure failure -> verdict false even if every test looks fine
== unit: parsers
  [OK]   parseTap: plan/summary/results
  [OK]   parseTap: failing test classified as assertion
  [OK]   parseVitestJson: names + status
  [OK]   parseVitestJson: failure kinds
  [OK]   parseVitestJson: prefix
  [OK]   vitestSummaryFromJson
  [OK]   classifyUiFailure: assertion
  [OK]   classifyUiFailure: expected ... to ...
  [OK]   classifyUiFailure: other (TypeError)
  [OK]   classifyUiFailure: infra (ECONNREFUSED)
  [OK]   classifyUiFailure: empty -> other

selftest: ALL OK (unit only; 32 checks)
```

## 8. verifier 自检：真实故障注入（`node verifier/selftest.mjs --integration`，9 项）

```
$ node verifier/selftest.mjs --integration      # exit 0
（32 条判定逻辑单测同上，略）

== integration: fault injections against the workspace
  [OK]   sanity: baseline (initial workspace) passes with exit code 0
  [OK]   inject: solution mode on the unpatched workspace -> NOT MET (exit 1)
  [OK]   inject: backend crashes on start -> baseline NOT MET with an infra reason
  [OK]   inject: default pageSize changed 10 -> 20 (regression) -> baseline NOT MET
  [OK]   inject: initial workspace is not a solution -> still NOT MET
  [OK]   sanity: reference-solution/apply.mjs applies cleanly
  [OK]   sanity: reference solution -> solution mode passes with exit code 0
  [OK]   accept: solver-added passing unit tests -> solution still passes (exit 0)
  [OK]   inject: printed every PASS then exited abnormally (code 3) -> NOT MET

selftest: ALL OK (unit + integration; 41 checks)
```

## 9. 汇总（命令 / 退出码 / 检查项数量 / 判定）

| 步骤（均在干净 clone `aa094ff` 上执行） | 退出码 | 检查项（通过/总数） | 判定 |
|---|---:|---:|---|
| `npm ci`（backend） | 0 | — | added 169 packages |
| `npm ci`（frontend） | 0 | — | added 168 packages |
| `backend: npm test` | 0 | 4/4 | pass |
| `frontend: npm test` | 0 | 2/2 | pass |
| `frontend: npm run build` | 0 | — | built in 379ms |
| `verifier --mode baseline` | 0 | REG 13/13、NEW 0/11、UNIT 5/5（共 29） | VERDICT: OK（`runners: api=1 ui=1`） |
| `reference-solution/apply.mjs` | 0 | — | 两个补丁应用成功（3 files） |
| `verifier --mode solution` | 0 | REG 13/13、NEW 11/11、UNIT 5/5（共 29） | VERDICT: OK（`runners: api=0 ui=0`） |
| `git checkout -- workspace` | 0 | — | 回到初始 workspace，`git status` 干净 |
| `verifier/selftest.mjs` | 0 | 32 条判定逻辑单测 | selftest: ALL OK (unit only) |
| `verifier/selftest.mjs --integration` | 0 | 32 条单测 + 9 项集成注入 | selftest: ALL OK (unit + integration) |
| `git rev-parse HEAD` / `git status --short` | 0 | — | `aa094ff599010968519cfe4a2366e6c191d66b90`，工作区干净 |

### 检查项分布（29 项，见 `verifier/manifest.json`）

| 套件 | REG | NEW | 小计 |
|---|---:|---:|---:|
| API（`verifier/api.test.mjs`） | 9 | 6 | 15 |
| UI（`verifier/ui/verifier.spec.tsx`） | 4 | 5 | 9 |
| 既有单元测试（后端 4 + 前端 `src/App.test.tsx` 2，聚合为 1 项） | — | — | 5 |
| 合计 | 13 | 11 | **29** |

（解题者额外新增的单元测试不属于这 29 项，会被允许并要求通过。）

## 10. 实际性能数值（来自 solution 运行中的 `[PERF]` 诊断行）

```
[PERF] filtered-list p95_ms=0.72 mean_ms=0.58 max_ms=0.72 n=20
```

场景：连续 20 次 `GET /api/tasks?status=done&project=alpha&pageSize=10`（本机 `127.0.0.1`）；阈值 `p95 < 500 ms`。

## 11. 部分实现（交付前本地复核）

```
# 只应用 backend.patch
node verifier/run.mjs --mode solution  -> exit 1：NEW 6/11 通过（UI-NEW 5 条失败）-> VERDICT: NOT MET
# 只应用 frontend.patch
node verifier/run.mjs --mode solution  -> exit 1：NEW 5/11 通过（API 侧 NEW 6 条失败）-> VERDICT: NOT MET
```
