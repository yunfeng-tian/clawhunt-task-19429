# VERIFICATION — 真实运行记录（R3 最终收口复验）

> 说明：以下命令与输出均为**在全新干净 clone 上实际执行**的原始记录（仅去掉终端颜色码与本机路径，`<repo>` 表示干净 clone 的本地路径）。
>
> - 本轮性质：**R3 最终收口复验**（R2 审查基线 `7c6b103` → R3 整改提交 `a2ebb2e` / `e93d62d`）
> - 被验证提交：`e93d62dca0813de98a86df96bc894b81b5b70396`（main；其后仅追加文档提交：`VERIFICATION.md` / `MANUAL_REVIEW.md` / 文档数量与复核表述）
> - 干净 clone 来源：`git clone https://github.com/yunfeng-tian/clawhunt-task-19429.git <repo>`
> - 环境：Windows 11 家庭中文版（NT 10.0.26300，x64）；**Node.js v20.20.2**；**npm 10.8.2**；git 2.53.0.windows.2
> - 检查项：**32 项**（API 17 = 9 REG + 8 NEW；UI 10 = 4 UI-REG + 6 UI-NEW；既有单元测试 5）
> - verifier 自检：**42 条判定逻辑单测 + 20 项故障注入/变异/替代实现验收 = 62 项**
> - 上一轮（R1 整改轮，验证 commit `4e224d1`）的完整记录见 git 历史中的旧版 `VERIFICATION.md`；本轮为最终收口记录。

## 0. 环境版本、干净 clone 与完整性

```
$ (node -v & npm -v & git --version)
v20.20.2
10.8.2
git version 2.53.0.windows.2

$ git clone https://github.com/yunfeng-tian/clawhunt-task-19429.git <repo>
$ cd <repo> && git log --oneline -5
e93d62d fix(verifier): R3 follow-up - regression mutation targets the REG health endpoint (no unit-runner side effect); crash-injection check requires process-level reason and zero assertion failures
a2ebb2e fix(verifier): R3 - page/pageSize echo assertions, pageSize-fixed-10 mutation, per-run exclusive UI staging dir (no overwrite / no recursive delete / conflict error), assertion-level mutation judgements + todo+delta combo mutation
7c6b103 docs(verification): R1 re-verification at 4e224d1 on Node v20.20.2 - baseline/solution 32 checks, browser E2E, selftest 42 unit + 18 integration, alternative implementation 32/32
4e224d1 fix(verifier): hash LF-normalised test content for the sha256 integrity check + add .gitattributes (LF checkout)
1a66b89 fix(verifier): R1 rectification - all 20 combo checks + synthetic dataset, strict TAP/vitest summary + runtime-error classification, sha256 integrity, timeouts/cleanup, late-failure test, 6 mutation injections, alternative implementation acceptance

$ git status --short
（空：初始 workspace 干净）

$ certutil -hashfile workspace\backend\test\api.test.js SHA256
52247a66de3029e744085426727f2a876f7ff50ff2bab3ac37a67b51074a70fe   （与 verifier/manifest.json → integrity.sha256 一致）
$ certutil -hashfile workspace\frontend\src\App.test.tsx SHA256
1fb435ce2283b4f1a36b1812ddabd914390783462a5887ed6397ba1fd9715140   （与 manifest 一致）
```

## 1. 干净工作区依赖安装（`npm ci`）

```
$ cd <repo>/workspace/backend && npm ci --no-audit --no-fund      # exit 0
added 169 packages in 3s

$ cd <repo>/workspace/frontend && npm ci --no-audit --no-fund     # exit 0
added 168 packages in 4s
```

## 2. 既有单元测试（初始 workspace，手工独立执行）

```
$ cd <repo>/workspace/backend && npm test        # exit 0
 ✓ test/api.test.js (4 tests) 57ms
 Test Files  1 passed (1)
      Tests  4 passed (4)
```

```
$ cd <repo>/workspace/frontend && npm test       # exit 0
 ✓ src/App.test.tsx (2 tests) 50ms
 Test Files  1 passed (1)
      Tests  2 passed (2)
```

## 3. verifier：初始 workspace（`--mode baseline`，完整运行）

```
$ cd <repo> && node verifier/run.mjs --mode baseline --target workspace
verifier: mode=baseline target=<repo>\workspace
== existing workspace unit tests (backend vitest + frontend vitest)
== start backends (fresh sqlite db: seed dataset + verifier synthetic dataset)
== backends up: seed http://127.0.0.1:57845/api  synthetic http://127.0.0.1:57846/api
== run API suite (node:test, black-box HTTP)
== run UI suite (vitest + jsdom, staged in src/__verifier_50540-my7aqk71-jasjb2__)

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

（UI 套件本轮起不再固定写入 `src/__verifier__/`：每次运行使用独占目录 `src/__verifier_<pid>-<ts>-<rand>__/`，运行结束后只删除本次复制的 `verifier.spec.tsx` 与该空目录，**不覆盖、不递归删除候选工作区任何既有文件/目录**；路径冲突时报 `UI suite staging path conflict` 判 NOT MET。）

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
== backends up: seed http://127.0.0.1:64636/api  synthetic http://127.0.0.1:64637/api
== run API suite (node:test, black-box HTTP)
  [PERF] filtered-list p95_ms=0.79 mean_ms=0.62 max_ms=0.98 n=20
== run UI suite (vitest + jsdom, staged in src/__verifier_66332-my7aqr3z-igyllp__)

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

（本轮新增断言见 §13：分页相关用例逐一断言 `page` / `pageSize` 回显与请求参数一致，覆盖 `pageSize=50 / 7 / 3 / 2` 与 `page=2 / 99` 等非默认/越界参数。）

## 6. 参考解状态下的前端构建

```
$ cd <repo>/workspace/frontend && npm run build   # exit 0
vite v5.4.21 building for production...
✓ 32 modules transformed.
dist/index.html                   0.39 kB │ gzip:  0.30 kB
dist/assets/index-DNKM9E0i.css    0.97 kB │ gzip:  0.49 kB
dist/assets/index-BsWSpRHz.js   145.12 kB │ gzip: 46.91 kB
✓ built in 361ms
```

## 7. verifier 自检（42 条判定逻辑单测 + 20 项集成故障注入/变异 + 替代实现验收）

```
$ node verifier/selftest.mjs            # exit 0
selftest: ALL OK (unit only; 42 checks)
（42 条判定逻辑单测同上一轮：evaluate 25 条 + 解析/分类 17 条，全部 [OK]）
```

```
$ node verifier/selftest.mjs --integration      # exit 0
（42 条判定逻辑单测同上，略）

== integration: fault injections / mutations against the workspace
  [OK]   sanity: baseline (initial workspace) passes with exit code 0
  [OK]   inject: solution mode on the unpatched workspace -> NOT MET (NEW tests fail with assertions)
  [OK]   inject: backend crashes on start -> baseline NOT MET with an infra reason (crash classified as infra, not as a test failure)
  [OK]   inject: /api/health answers status "down" (regression) -> baseline NOT MET (REG health assertion fails)
  [OK]   inject: shipped unit test file modified (sha256 integrity) -> NOT MET with an integrity infra reason
  [OK]   sanity: reference-solution/apply.mjs applies cleanly
  [OK]   sanity: reference solution -> solution mode passes with exit code 0
  [OK]   inject: hardcoded totals matching the 60-task seed -> NOT MET (synthetic-dataset test fails with an assertion)
  [OK]   inject: the todo + delta combination ignores its project filter -> NOT MET (20-combination test fails with an assertion)
  [OK]   inject: pageSize always echoes 10 -> NOT MET (non-default pageSize echo assertion fails)
  [OK]   sanity: backend.patch applies alone
  [OK]   inject: backend-only fix -> NOT MET (UI-NEW tests fail with assertions)
  [OK]   sanity: frontend.patch applies alone
  [OK]   inject: frontend-only fix -> NOT MET (API NEW tests fail with assertions)
  [OK]   inject: page reset fixed but race not handled -> NOT MET (stale-response test fails with an assertion)
  [OK]   sanity: reference solution re-applied -> solution mode passes with exit code 0
  [OK]   accept: solver-added passing unit tests -> solution still passes (exit 0)
  [OK]   inject: printed every PASS then exited abnormally -> NOT MET (process-level: runner exit code + manifest mismatch, no assertion failure)
  [OK]   sanity: UI staging leaves candidate files untouched and removes only its own directory
  [OK]   accept: alternative correct implementation (seq-based race fix + window-function total) -> solution mode passes (exit 0)

selftest: ALL OK (unit + integration; 62 checks)
```

本轮（R3）集成判定的收紧：
- 功能性变异**校验目标用例实际以 `<assertion>` 失败**（解析 `[FAIL] … <kind>` 行），并要求 verdict 的 reasons 中**没有** `infra:` 原因；基础设施类注入（后端启动崩溃、SHA256 完整性）则断言 reasons 中存在对应 `infra:` 原因 —— 功能性错误与基础设施错误分开判定；
- 组合筛选变异改为 R1 实际漏检的 **`todo + delta`** 场景（`status === 'todo' && project === 'delta'` 时忽略 project 过滤）；
- 新增 **`pageSize` 固定回显 10** 变异（响应 `pageSize: 10`），由「20 种组合」用例的 `pageSize` 回显断言（`pageSize=50`/`2`）判失败；
- 新增 **UI 暂存目录安全性**检查：候选目录 `workspace/frontend/src/__verifier__/candidate_notes.txt` 在运行前后原样保留，且运行后不残留 `src/__verifier_*` 临时目录；
- 回归变异改为 `/api/health` 返回 `status: "down"`（仅打破 `REG health endpoint`，不连带既有单元测试，故不属于基础设施原因）。

## 8. 第二套正确实现（`alternatives/`，独立临时 clone）

```
$ git clone --quiet <repo> <alt>
$ cd <alt>/workspace/backend  && npm ci      # exit 0：added 169 packages
$ cd <alt>/workspace/frontend && npm ci      # exit 0：added 168 packages
$ cd <alt> && node alternatives/apply-alt.mjs --target workspace   # exit 0
alternative correct implementation applied to <alt>\workspace

$ git status --short
 M workspace/backend/src/tasksRepo.js
 M workspace/frontend/src/App.tsx            （api.ts 未改动）

$ node verifier/run.mjs --mode solution --target workspace
  [PERF] filtered-list p95_ms=0.88 mean_ms=0.62 max_ms=0.96 n=20
REG: 13/13 pass | NEW: 14/14 pass | UNIT: 5/5 pass | total 32
runners: api=0 ui=0
VERDICT: OK — solution expectation met (32 checks)
exit=0
```

## 9. 恢复初始 workspace 并确认干净

```
$ git checkout -- workspace       # exit 0
$ git status --short
（空）

$ git rev-parse HEAD
e93d62dca0813de98a86df96bc894b81b5b70396
```

## 10. 汇总（R3 要求的最小验证清单）

| # | 步骤（均在干净 clone `e93d62d` 上执行） | 退出码 | 结果 |
|---:|---|---:|---|
| 1 | `npm ci`（backend / frontend） | 0 | added 169 / 168 packages |
| 2 | 既有单元测试（4/4、2/2）+ `--mode baseline` | 0 | REG 13/13、NEW 0/14（全 `<assertion>`）、UNIT 5/5、total 32、`runners: api=1 ui=1` |
| 3 | `reference-solution/apply.mjs` + `--mode solution` | 0 | 32/32、`runners: api=0 ui=0`、`[PERF] p95_ms=0.79` |
| 4 | 第二套正确实现（独立临时 clone）`--mode solution` | 0 | 32/32、`runners: api=0 ui=0`、`[PERF] p95_ms=0.88` |
| 5 | `selftest.mjs`（42 条单测）+ `selftest.mjs --integration`（20 项） | 0 / 0 | 42 checks OK；unit + integration 共 62 checks 全 OK |
| 6 | 参考解状态前端构建（`npm run build`） | 0 | `vite build` 成功（built in 361ms） |
| 7 | `git checkout -- workspace` + `git status --short` | 0 | 工作区干净；HEAD `e93d62d` |

### 检查项分布（32 项，见 `verifier/manifest.json`）

| 套件 | REG | NEW | 小计 |
|---|---:|---:|---:|
| API（`verifier/api.test.mjs`） | 9 | 8 | 17 |
| UI（`verifier/ui/verifier.spec.tsx`） | 4 | 6 | 10 |
| 既有单元测试（后端 4 + 前端 `src/App.test.tsx` 2，聚合为 1 项） | — | — | 5 |
| 合计 | 13 | 14 | **32** |

## 11. 实际性能数值（来自 solution 运行的 `[PERF]` 诊断行）

```
[PERF] filtered-list p95_ms=0.79 mean_ms=0.62 max_ms=0.98 n=20      （参考解，第 5 节）
[PERF] filtered-list p95_ms=0.88 mean_ms=0.62 max_ms=0.96 n=20      （第二套正确实现，第 8 节）
```

## 12. 人工复核（R3 第三节）

见根目录 `MANUAL_REVIEW.md`：
- §1 最小人工复核步骤（负责人亲自执行，含表 1：翻页 → 切换状态筛选 → 切换项目（todo + Delta 组合）→ 重置 → 快速连续切换）；
- §2 复核记录表（**2026-12-28 负责人本人完成浏览器操作并确认「通过」**）；
- §3【B】Agent 自动化参考记录（无头 Chrome + puppeteer-core 实际驱动同一页面得到的 10 步 DOM 结果，明确标注为 Agent 自动化、不等同于人工复核）。

## 13. 与上一轮（R1 整改轮 `4e224d1`）的差异

- **api.test.mjs**：分页相关用例（`REG pagination walks all tasks without duplicates`、`NEW all 20 status-project combinations…`、`NEW filtered pagination…`、`NEW out-of-range filtered page…`、`NEW synthetic dataset…` 两条）补充 `page` / `pageSize` 回显断言，覆盖 `pageSize=50 / 7 / 3 / 2` 与 `page=2 / 99` 等非默认与越界参数；
- **run.mjs**：UI 套件暂存目录改为每次运行独占（`src/__verifier_<pid>-<ts>-<rand>__`），冲突即报错，清理只删本次创建的文件与空目录（`rmdirSync` 非递归）；
- **selftest.mjs**：集成注入 18 → **20** 项（新增 `pageSize` 固定回显 10 变异、UI 暂存目录安全性检查；回归变异改为 `/api/health` 返回 `down`；组合筛选变异改为 `todo + delta`；所有功能性变异改为「目标用例以 `<assertion>` 失败且无 `infra:` 原因」的断言级判据；异常退出注入改为「进程级 reason 且无断言类失败」的判据）；单测 42 条不变；
- **MANUAL_REVIEW.md**：新增（人工复核步骤 + 复核记录表 + Agent 自动化浏览器记录）；2026-12-28 负责人本人完成并确认「通过」；
- 文档数量同步：32 项 / 42 条单测 / 20 项集成 / 62 项自检。

## 14. 来源 / 授权 / 隐私 / 匿名访问

- 仓库 PUBLIC；无需凭据可 `git clone` 与 raw 取回（交付正文引用的全部文件匿名访问校验见最终交付正文与提交记录）；
- 种子数据（60 条）与 verifier 合成数据（26 条）均为原创合成数据；无真实数据、无凭证、无个人信息；未提交 `.env` / 密钥 / 本地日志；
- 依赖为公开 npm 包（直接依赖：后端 4、前端 11），许可证清单见 `sources.md`；整体 MIT（`LICENSE`）。
