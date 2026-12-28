# VERIFICATION — 真实运行记录（R1 整改后复验）

> 说明：以下命令与输出均为**在全新干净 clone 上实际执行**的原始记录（仅去掉终端颜色码与本机路径，`<repo>` 表示干净 clone 的本地路径）。
>
> - 本轮性质：**R1 外部审查整改后的完整复验**（审查基线 `77a7ee5` → 整改提交 `1a66b89` / `4e224d1`）
> - 被验证提交：`4e224d1acf81a291fca3cedeb12a3c38719a639c`（main；其后仅追加本 `VERIFICATION.md` 与文档数量更新的 docs-only 提交）
> - 干净 clone 来源：`git clone https://github.com/yunfeng-tian/clawhunt-task-19429.git <repo>`
> - 环境：Windows 11 家庭中文版（NT 10.0.26300，x64）；**Node.js v20.20.2**；**npm 10.8.2**；git 2.53.0.windows.2
> - 检查项总数（本轮更新）：**32 项**（API 17 = 9 REG + 8 NEW；UI 10 = 4 UI-REG + 6 UI-NEW；既有单元测试 5）；
>   verifier 自检：**42 条判定逻辑单测 + 18 项故障注入/变异/替代实现验收 = 60 项**
> - `verifier/selftest.mjs --integration` 会临时改动并恢复 `workspace/`，并在临时目录新建 clone，只在可丢弃的干净 clone 中运行

## 0. 环境版本、干净 clone 与完整性

```
$ (node -v; npm -v; git --version)
v20.20.2
10.8.2
git version 2.53.0.windows.2

$ git clone https://github.com/yunfeng-tian/clawhunt-task-19429.git <repo>
$ cd <repo> && git log --oneline -4
4e224d1 fix(verifier): hash LF-normalised test content for the sha256 integrity check + add .gitattributes (LF checkout)
1a66b89 fix(verifier): R1 rectification - all 20 combo checks + synthetic dataset, strict TAP/vitest summary + runtime-error classification, sha256 integrity, timeouts/cleanup, late-failure test, 6 mutation injections, alternative implementation acceptance
77a7ee5 docs(verification): clean-clone run at aa094ff on Node v20.20.2 (baseline/solution 29 checks, selftest 32 unit + 9 injections)
aa094ff feat: task 19429 package - TASK.md, reference-solution patches, verifier selftest + docs

$ git status --short
（空：初始 workspace 干净）

$ certutil -hashfile workspace\backend\test\api.test.js SHA256
52247a66de3029e744085426727f2a876f7ff50ff2bab3ac37a67b51074a70fe   （与 verifier/manifest.json → integrity.sha256 一致）
$ certutil -hashfile workspace\frontend\src\App.test.tsx SHA256
1fb435ce2283b4f1a36b1812ddabd914390783462a5887ed6397ba1fd9715140   （与 manifest 一致）
```

> 注：`run.mjs` 的完整性校验对文本内容做 **LF 归一化**后再算 SHA256（CRLF 检出与 LF 检出一致），
> 仓库另附 `.gitattributes`（`* text=auto eol=lf`）使检出统一为 LF。

## 1. 干净工作区依赖安装（`npm ci`）

```
$ cd <repo>/workspace/backend && npm ci --no-audit --no-fund      # exit 0
added 169 packages in 3s

$ cd <repo>/workspace/frontend && npm ci --no-audit --no-fund     # exit 0
added 168 packages in 4s
```

（无 `EBADENGINE`；版本由 `package-lock.json` 锁定；better-sqlite3 11.10.0 使用 Node 20 预编译二进制。）

## 2. 既有单元测试（初始 workspace，手工独立执行）

```
$ cd <repo>/workspace/backend && npm test        # exit 0
 RUN  v2.1.9 <repo>/workspace/backend

 ✓ test/api.test.js (4 tests) 69ms

 Test Files  1 passed (1)
      Tests  4 passed (4)
   Duration  762ms
```

```
$ cd <repo>/workspace/frontend && npm test       # exit 0
 RUN  v2.1.9 <repo>/workspace/frontend

 ✓ src/App.test.tsx (2 tests) 54ms

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Duration  1.24s
```

## 3. verifier：初始 workspace（`--mode baseline`，完整运行）

```
$ cd <repo> && node verifier/run.mjs --mode baseline --target workspace
verifier: mode=baseline target=<repo>\workspace
== existing workspace unit tests (backend vitest + frontend vitest)
== start backends (fresh sqlite db: seed dataset + verifier synthetic dataset)
== backends up: seed http://127.0.0.1:59934/api  synthetic http://127.0.0.1:59935/api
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
  [FAIL] (new) NEW all 20 status-project combinations match on the seed dataset  <assertion>
  [FAIL] (new) NEW filtered pagination stays consistent across pages  <assertion>
  [FAIL] (new) NEW out-of-range filtered page keeps filtered total  <assertion>
  [FAIL] (new) NEW synthetic dataset: all 20 combinations are computed from data  <assertion>
  [FAIL] (new) NEW synthetic dataset: ordering and pagination boundaries  <assertion>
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
  [FAIL] (new) UI-NEW stale request failing late does not show error state  <assertion>

REG: 13/13 pass | NEW: 0/14 pass | UNIT: 5/5 pass | total 32
runners: api=1 ui=1

VERDICT: OK — baseline expectation met (32 checks)
exit=0
```

要点：baseline 下 14 条 NEW/UI-NEW **全部以 `<assertion>` 失败**（不是 `infra`、不是 `TypeError`），两个测试子进程退出码 `api=1 ui=1`，既有单元测试 5/5 通过；两个后端（60 条种子库 + 26 条合成库）均在独立随机端口启动并正常结束。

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
== start backends (fresh sqlite db: seed dataset + verifier synthetic dataset)
== backends up: seed http://127.0.0.1:52180/api  synthetic http://127.0.0.1:52181/api
== run API suite (node:test, black-box HTTP)
  [PERF] filtered-list p95_ms=0.74 mean_ms=0.57 max_ms=0.95 n=20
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
  [PASS] (new) NEW all 20 status-project combinations match on the seed dataset
  [PASS] (new) NEW filtered pagination stays consistent across pages
  [PASS] (new) NEW out-of-range filtered page keeps filtered total
  [PASS] (new) NEW synthetic dataset: all 20 combinations are computed from data
  [PASS] (new) NEW synthetic dataset: ordering and pagination boundaries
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
  [PASS] (new) UI-NEW stale request failing late does not show error state

REG: 13/13 pass | NEW: 14/14 pass | UNIT: 5/5 pass | total 32
runners: api=0 ui=0

VERDICT: OK — solution expectation met (32 checks)
exit=0
```

（本次 `[PERF]` 实测：`p95_ms=0.74 mean_ms=0.57 max_ms=0.95 n=20`，阈值 `p95 < 500 ms`。）

## 6. 参考解状态下的前端构建

```
$ cd <repo>/workspace/frontend && npm run build   # exit 0
> task-board-frontend@1.0.0 build
> vite build

vite v5.4.21 building for production...
✓ 32 modules transformed.
dist/index.html                   0.39 kB │ gzip:  0.30 kB
dist/assets/index-DNKM9E0i.css    0.97 kB │ gzip:  0.49 kB
dist/assets/index-BsWSpRHz.js   145.12 kB │ gzip: 46.91 kB
✓ built in 361ms
```

## 7. 真实浏览器 × Express × Vite 前后端联动验证（参考解状态）

在参考解已应用的 clone 中执行（后端 3000、Vite 5173，`--host 127.0.0.1`），用 **headless Chrome** 打开 Vite 页面并导出渲染后的 DOM：

```
# 终端 1：后端（PORT=3000，DB_PATH=<临时文件>）
$ cd <repo>/workspace/backend && set PORT=3000 && set DB_PATH=<tmp>\e2e.sqlite && node src/server.js
（后台启动后轮询）
GET http://127.0.0.1:3000/api/health -> HTTP 200 {"status":"ok"}

# 终端 2：前端 dev server
$ cd <repo>/workspace/frontend && npx vite --host 127.0.0.1 --port 5173 --strictPort
  VITE v5.4.21  ready in 420 ms
  ➜  Local:   http://127.0.0.1:5173/
GET http://127.0.0.1:5173/ -> HTTP 200 (563 bytes)

# Vite 代理 → 后端（真实 HTTP 经代理）
$ curl -s "http://127.0.0.1:5173/api/tasks?status=done&project=alpha"   # exit 0, 743 bytes
{"items":[{"id":51,...},{"id":31,...},{"id":11,...}],"total":3,"page":1,"pageSize":10}
  → total=3，ids=[51,31,11]，statuses={'done'}，projects={'alpha'}

# headless Chrome 渲染页面后导出 DOM
$ "C:\Program Files\Google\Chrome\Application\chrome.exe" --headless=new --disable-gpu --no-sandbox \
    --user-data-dir=<tmp>\browser-profile2 --virtual-time-budget=9000 --dump-dom http://127.0.0.1:5173/ > e2e_dom_utf8.html
browser exit=0  dom bytes=4369

# 对导出的 DOM 的检查（Python 读取 UTF-8）
'共 60 条'          -> True
'第 1 / 6 页'        -> True
'task-item-60'      -> True
'task-item-59'      -> True
'导出报表 #60'       -> True
'迷你任务看板'        -> True
'error-state'       -> False
'暂无任务'            -> False
task-item ids       -> ['60','59','58','57','56','55','54','53','52','51']
title sample        -> ['导出报表 #60', '任务归档 #59', '搜索框联想 #58']

# 关闭：SIGTERM/SIGKILL 停止后端与 Vite
listeners after stop: 0
```

结论：真实浏览器经 Vite 开发服务器 + `/api` 代理访问 Express + SQLite，首屏渲染出 60 条任务、`第 1 / 6 页`、10 条任务条目（id 60..51，标题来自固定种子），与后端返回一致；无 `error-state` / `暂无任务`。

## 8. verifier 自检（判定逻辑单测 42 条 + 集成故障注入/变异 18 项）

```
$ node verifier/selftest.mjs            # exit 0  → selftest: ALL OK (unit only; 42 checks)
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
  [OK]   TAP summary missing a required field (todo) -> verdict false
  [OK]   TAP summary empty -> verdict false
  [OK]   UI vitest summary mismatch -> verdict false
  [OK]   vitest JSON summary reports missing required fields -> verdict false
  [OK]   missing required unit test -> verdict false
  [OK]   solver-added passing unit test -> still verdict true
  [OK]   solver-added failing unit test -> verdict false
  [OK]   partial run (--skip-ui) -> verdict false + partial true
  [OK]   infrastructure failure -> verdict false even if every test looks fine
  [OK]   integrity failure (modified shipped test file) -> verdict false
== unit: parsers
  [OK]   parseTap: plan/summary/results
  [OK]   parseTap: failing test classified as assertion
  [OK]   parseVitestJson: names + status
  [OK]   parseVitestJson: failure kinds
  [OK]   parseVitestJson: prefix
  [OK]   vitestSummaryFromJson: complete report
  [OK]   vitestSummaryFromJson: missing fields are recorded (not defaulted)
  [OK]   classifyUiFailure: assertion
  [OK]   classifyUiFailure: expected ... to ...
  [OK]   classifyUiFailure: other (TypeError)
  [OK]   classifyUiFailure: TypeError quoting a matcher is NOT an assertion
  [OK]   classifyUiFailure: TypeError containing "expected ... to" is NOT an assertion
  [OK]   classifyUiFailure: ReferenceError is other
  [OK]   classifyUiFailure: generic Error (timeout) is other
  [OK]   classifyUiFailure: multiline AssertionError is assertion
  [OK]   classifyUiFailure: infra (ECONNREFUSED)
  [OK]   classifyUiFailure: empty -> other

selftest: ALL OK (unit only; 42 checks)
```

```
$ node verifier/selftest.mjs --integration      # exit 0
（42 条判定逻辑单测同上，略）

== integration: fault injections / mutations against the workspace
  [OK]   sanity: baseline (initial workspace) passes with exit code 0
  [OK]   inject: solution mode on the unpatched workspace -> NOT MET (exit 1)
  [OK]   inject: backend crashes on start -> baseline NOT MET with an infra reason
  [OK]   inject: default pageSize changed 10 -> 20 (regression) -> baseline NOT MET
  [OK]   inject: shipped unit test file modified (sha256 integrity) -> NOT MET
  [OK]   sanity: reference-solution/apply.mjs applies cleanly
  [OK]   sanity: reference solution -> solution mode passes with exit code 0
  [OK]   inject: hardcoded totals matching the 60-task seed -> NOT MET (caught by the synthetic dataset)
  [OK]   inject: one status-project combination ignores its project filter -> NOT MET
  [OK]   sanity: backend.patch applies alone
  [OK]   inject: backend-only fix -> NOT MET (UI-NEW tests still fail)
  [OK]   sanity: frontend.patch applies alone
  [OK]   inject: frontend-only fix -> NOT MET (API NEW tests still fail)
  [OK]   inject: page reset fixed but race not handled -> NOT MET (stale-response tests fail)
  [OK]   sanity: reference solution re-applied -> solution mode passes with exit code 0
  [OK]   accept: solver-added passing unit tests -> solution still passes (exit 0)
  [OK]   inject: printed every PASS then exited abnormally (code 3) -> NOT MET
  [OK]   accept: alternative correct implementation (seq-based race fix + window-function total) -> solution mode passes (exit 0)

selftest: ALL OK (unit + integration; 60 checks)
```

要点（对应 R1 审查意见）：
- **硬编码 total**（精确匹配 60 条种子的 60/15/12/3）→ 被**合成库**用例抓到，solution NOT MET（selftest 第 8 项）；
- **某一组合筛选漏改**（`status=done&project=alpha` 忽略 project）→ 被「20 种组合」用例抓到（第 9 项）；
- **仅修复后端** / **仅修复前端** / **只修页码重置未处理竞态** → 均 solution NOT MET（第 11、13、14 项）；
- **修改既有测试文件**（SHA256 不符）→ NOT MET（第 5 项）；
- **TAP 汇总缺字段 / vitest 汇总缺字段 / TypeError 引用 matcher 名** → 单测确认判 NOT MET / 归为 `other`（第 16–19、36–39 条单测）；
- **第二套正确实现**（请求序号 + 窗口函数 total）→ solution 通过（第 18 项）。

## 9. 第二套正确实现（`alternatives/`，独立临时 clone）

```
$ git clone --quiet <repo> <alt>          # 独立临时 clone
$ cd <alt>/workspace/backend  && npm ci  # exit 0：added 169 packages
$ cd <alt>/workspace/frontend && npm ci  # exit 0：added 168 packages
$ cd <alt> && node alternatives/apply-alt.mjs --target workspace   # exit 0
copied <alt>\alternatives\files\backend_tasksRepo.js -> <alt>\workspace\backend\src\tasksRepo.js
copied <alt>\alternatives\files\frontend_App.tsx -> <alt>\workspace\frontend\src\App.tsx
alternative correct implementation applied to <alt>\workspace

$ git status --short
 M workspace/backend/src/tasksRepo.js
 M workspace/frontend/src/App.tsx          （api.ts 未改动）

$ node verifier/run.mjs --mode solution --target workspace
verifier: mode=solution target=<alt>\workspace
== existing workspace unit tests (backend vitest + frontend vitest)
== start backends (fresh sqlite db: seed dataset + verifier synthetic dataset)
== backends up: seed http://127.0.0.1:56119/api  synthetic http://127.0.0.1:56120/api
== run API suite (node:test, black-box HTTP)
  [PERF] filtered-list p95_ms=0.89 mean_ms=0.75 max_ms=2.55 n=20
== run UI suite (vitest + jsdom)

== results
  （32 项全 [PASS]，与第 5 节同名单）

REG: 13/13 pass | NEW: 14/14 pass | UNIT: 5/5 pass | total 32
runners: api=0 ui=0

VERDICT: OK — solution expectation met (32 checks)
exit=0
```

区别说明（见 `alternatives/README.md`）：后端 `total` 用窗口函数 `COUNT(*) OVER ()`（空页回退一条 COUNT 查询）；前端用 `requestSeq` 请求序号丢弃过期响应/过期错误，`api.ts` 保持初始状态不改。

## 10. 恢复初始 workspace 并确认干净

```
$ git checkout -- workspace       # exit 0
$ git status --short
（空）

$ git rev-parse HEAD
4e224d1acf81a291fca3cedeb12a3c38719a639c
```

## 11. 汇总（按 R1 审查要求的 9 步）

| # | 步骤（均在干净 clone `4e224d1` 上执行） | 退出码 | 结果 |
|---:|---|---:|---|
| 1 | `npm ci`（backend / frontend） | 0 | added 169 / 168 packages |
| 2 | 既有单元测试（backend 4/4、frontend 2/2） + `--mode baseline` | 0 | REG 13/13、NEW 0/14（全 `<assertion>`）、UNIT 5/5、`runners: api=1 ui=1`，total 32 |
| 3 | `reference-solution/apply.mjs` | 0 | 两个补丁应用成功（3 files） |
| 4 | `--mode solution`（参考解） | 0 | 32/32、`runners: api=0 ui=0`、`[PERF] p95_ms=0.74` |
| 5 | 参考解状态下前端构建（`npm run build`） | 0 | `vite build` 成功（built in 361ms） |
| 6 | 真实浏览器 × Express × Vite 联动（第 7 节） | 0 | DOM 渲染出 `共 60 条`、`第 1 / 6 页`、`task-item-60..51`、`导出报表 #60`；代理 `/api/tasks?status=done&project=alpha` → total 3；无残留监听 |
| 7 | `selftest.mjs`（42 条单测）+ `selftest.mjs --integration`（18 项） | 0 / 0 | 42 checks OK；unit + integration 共 60 checks 全 OK（含 5 项新增变异全部 NOT MET、替代实现验收通过） |
| 8 | 第二套正确实现（独立临时 clone，`alternatives/`） | 0 | 32/32、`runners: api=0 ui=0`、`[PERF] p95_ms=0.89` |
| 9 | `git checkout -- workspace` + `git status --short` | 0 | 工作区干净（无输出）；HEAD `4e224d1` |

### 检查项分布（32 项，见 `verifier/manifest.json`）

| 套件 | REG | NEW | 小计 |
|---|---:|---:|---:|
| API（`verifier/api.test.mjs`） | 9 | 8 | 17 |
| UI（`verifier/ui/verifier.spec.tsx`） | 4 | 6 | 10 |
| 既有单元测试（后端 4 + 前端 `src/App.test.tsx` 2，聚合为 1 项） | — | — | 5 |
| 合计 | 13 | 14 | **32** |

（解题者额外新增的单元测试不属于这 32 项，会被允许并要求通过；两个既有测试文件受 SHA256 完整性保护。）

## 12. 实际性能数值（来自 solution 运行的 `[PERF]` 诊断行）

```
[PERF] filtered-list p95_ms=0.74 mean_ms=0.57 max_ms=0.95 n=20      （参考解，第 5 节）
[PERF] filtered-list p95_ms=0.89 mean_ms=0.75 max_ms=2.55 n=20      （第二套正确实现，第 9 节）
```

场景：连续 20 次 `GET /api/tasks?status=done&project=alpha&pageSize=10`（本机 `127.0.0.1`）；阈值 `p95 < 500 ms`。

## 13. 来源 / 授权 / 隐私 / 公开仓库匿名访问性（R1 第五节 6）

```
# 匿名（无凭据）HTTP 取回（raw.githubusercontent.com，commit 4e224d1）
TASK.md                                 -> HTTP 200 bytes=10218
README.md                               -> HTTP 200 bytes=9718
LICENSE                                 -> HTTP 200 bytes=1067
verifier/manifest.json                  -> HTTP 200 bytes=2374
verifier/api.test.mjs                   -> HTTP 200 bytes=19109
verifier/ui/verifier.spec.tsx           -> HTTP 200 bytes=16225
reference-solution/patches/backend.patch -> HTTP 200 bytes=559
alternatives/apply-alt.mjs              -> HTTP 200 bytes=1807
workspace/backend/package-lock.json     -> HTTP 200 bytes=101387

$ git ls-remote https://github.com/yunfeng-tian/clawhunt-task-19429.git HEAD
4e224d1acf81a291fca3cedeb12a3c38719a639c	HEAD
```

- 仓库为 PUBLIC；无需登录即可 clone / 取 raw 文件；
- 仓库内无真实数据、无凭证、无个人信息：种子与合成数据均为原创虚构数据（见 `sources.md`）；未提交任何 `.env` / 密钥 / 日志；
- 依赖均为公开 npm 包，许可证清单见 `sources.md`；整体 MIT（`LICENSE`）。

## 14. 与上一轮（`77a7ee5` / 29 项）的差异（R1 整改摘要）

- 检查项 **29 → 32**：API NEW 6 → 8（新增「20 种组合」与「合成库 ordering/pagination」用例，其中原有 `NEW total reflects combined filters` 被 20 种组合用例取代并扩充）；UI NEW 5 → 6（新增「旧请求延迟失败不显示 error-state」）；REG 不变（13）；UNIT 不变（5）。
- 新增 **合成库**（26 条非均匀、`createdAt` 打乱且有并列）与第二个后端实例（`BASE_URL_SYNTH`）；
- 新增 **既有测试文件 SHA256 完整性校验**（LF 归一化）与 `.gitattributes`；
- `lib.mjs`：TAP 六字段严格校验；`vitestSummaryFromJson` 缺失字段不再默认 0；`classifyUiFailure` 先识别运行时错误行（`TypeError` 等不再被宽泛 matcher 正则误判为 assertion）；
- `run.mjs`：子进程超时（240–300s）、后端等待 60s、`stopServer` SIGTERM→3s→SIGKILL、临时目录清理；`api.test.mjs` 请求 `AbortSignal.timeout(15000)`；
- `selftest.mjs`：单测 32 → **42**；集成注入 9 → **18**（新增：硬编码 total、单组合漏改、仅后端、仅前端、只修页码不修竞态、SHA256 篡改、替代实现验收、两个补丁单独可应用 sanity）；
- 新增 `alternatives/`（第二套正确实现）；
- 文档：`TASK.md` / `README.md` 命令修正（可顺序执行）；`verifier/README.md`、`REVIEW_CHECKLIST.md`、`TRAJECTORY.md`（R1 记录）、`sources.md` 同步更新；平台第一版交付正文草稿见 `deliveries/_platform_records_19429/delivery_text_v1_draft.md`（**未提交平台**）。
