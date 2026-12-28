# Verifier（验收脚本）

独立编写的黑盒验收脚本，用来判「迷你任务看板：筛选+分页组合漏项与在途请求竞态」这道缺陷修复题：

- **API 套件**（`api.test.mjs`，`node:test`，仅用 `fetch`）：启动被测后端后，只通过 HTTP 断言对外契约（15 条：9 REG + 6 NEW）；
- **UI 套件**（`ui/verifier.spec.tsx`，vitest + jsdom + `@testing-library/react`）：把 spec 复制到 `workspace/frontend/src/__verifier__/` 后运行，只通过 DOM（`data-testid`）与 mock 的 `fetch` 驱动组件，不访问组件内部状态（9 条：4 UI-REG + 5 UI-NEW）；
- **既有单元测试**（`workspace/backend` 4 条 + `workspace/frontend` 2 条，聚合为 5 项检查）：独立运行、独立验收，不算作新功能用例，但必须全部通过；
- **编排器**（`run.mjs` + `lib.mjs`）：跑既有单元测试 → 启动后端（随机端口 + 全新临时 SQLite 文件）→ 跑 API 套件（TAP）→ 把 UI 套件复制到前端目录跑 vitest（JSON 报告）→ 按 `manifest.json` 校验用例完整性、子进程结果与汇总 → 汇总判定；
- **清单**（`manifest.json`）：全部检查项的名称与分组：API 15（9 REG + 6 NEW）+ UI 9（4 UI-REG + 5 UI-NEW）+ 既有单元测试 5 = **29 项**；
- **自检**（`selftest.mjs`）：对 verifier 自身做判定逻辑单测（32 条）与真实故障注入（9 项，`--integration`）。

## 前置

```bash
cd workspace/backend  && npm ci
cd workspace/frontend && npm ci
```

## 用法

```bash
# 在仓库根目录执行（也支持任意目录，用 --target 指定 workspace 路径）
node verifier/run.mjs --mode baseline   --target workspace   # 初始 workspace：REG 全过、NEW 全挂
node verifier/run.mjs --mode solution   --target workspace   # 参考解：全部通过
node verifier/run.mjs --mode submission --target <workspace> # 任意候选实现：全部通过才算通过

# 可选参数
node verifier/run.mjs --mode solution --json result.json     # 额外输出机器可读结果
node verifier/run.mjs --mode baseline --skip-ui               # 只跑 API 套件（PARTIAL 运行，见下）
node verifier/run.mjs --mode baseline --skip-api              # 只跑 UI 套件（PARTIAL 运行，见下）

# verifier 自检（故障注入）
node verifier/selftest.mjs                 # 判定逻辑单测（快）
node verifier/selftest.mjs --integration   # 追加真实故障注入（约 5–10 分钟，需在干净 clone 中运行）
```

### 退出码与判定

| 退出码 | 含义 |
|---:|---|
| 0 | 完整运行且判定通过（`VERDICT: OK`） |
| 1 | 完整运行但判定不通过（`VERDICT: NOT MET`，并打印 reasons） |
| 2 | 前置条件缺失（如未 `npm ci`）或参数错误 |
| 3 | **PARTIAL**：使用了 `--skip-api` / `--skip-ui`；**不算完整验收**（输出会明确写 `PARTIAL`，JSON 中 `partial=true`、`verdict=false`） |

| mode | 期望 |
|---|---|
| `baseline` | 所有 `REG` / `UI-REG` 用例**通过**；所有 `NEW` / `UI-NEW` 用例**失败且失败类型必须是断言类**（`<assertion>`；`<infra>` 与其它非断言类错误一律拒绝）；既有单元测试 5/5 通过；API / UI 两个子进程退出码必须为 **1**（有失败用例时的正常退出码） |
| `solution` / `submission` | 全部 29 项（API 15 + UI 9 + 既有单元测试 5）**通过**；API / UI 两个子进程退出码必须为 **0** |

### 失败即否决（fail-closed）规则

`run.mjs` 只有在下列检查全部通过时才可能给出 `VERDICT: OK`：

1. 后端（`workspace/backend/src/server.js`）能在 60s 内启动并在 `/api/health` 返回 200；API 套件结束后后端仍存活；
2. API 套件 TAP 结果的**用例名称/分组/数量与 `manifest.json` 完全一致**（缺一条、多一条、重复、改名、被 skip/cancel 都会判 NOT MET）；
3. API 套件 TAP 输出必须包含计划行 `1..N` 以及 `# tests` / `# pass` / `# fail` / `# cancelled` / `# skipped` / `# todo` 汇总，且与解析出的用例数、通过数、失败数一一吻合（cancelled / skipped / todo 必须为 0）；
4. **子进程结果纳入判定**：API 与 UI 两个测试进程的退出码、被信号终止、启动失败都会进入原因列表 —— `solution/submission` 模式要求退出码 **0**，`baseline` 模式要求 **1**；
5. **UI 套件 JSON 汇总核对**：`numTotalTests` / `numPassedTests` / `numFailedTests` / `numPendingTests` / `numTodoTests` 必须与解析出的用例结果一致，且总数等于 manifest 的 9 条；
6. **既有单元测试独立验收（允许解题者新增）**：后端 `vitest run --reporter=json`（随附 4 条）与前端 `vitest run --reporter=json`（随附 `src/App.test.tsx` 2 条）各自运行并进入判定 ——
   - 随附/既有单元测试必须存在、通过且未被跳过；前端随附 spec 文件 `src/App.test.tsx` 必须仍有 ≥2 条通过的用例；
   - 解题者**可以新增自己的单元测试**：新增测试会被允许并同样要求通过（失败或跳过 → NOT MET）；
   - 运行器退出码非 0、JSON 报告缺失/不可解析 → 判 NOT MET；
7. **baseline 区分失败类型**：API 侧由 TAP 输出解析（`ERR_ASSERTION` / `AssertionError` → `assertion`；连接类错误 → `infra`；其它 → `other`），UI 侧由 vitest JSON 的 `failureMessages` 文本解析（`AssertionError` / `expected … to …` → `assertion`；连接类错误 → `infra`；`TypeError` 等 → `other`）。NEW / UI-NEW 必须以 `assertion` 失败；`infra` 与 `other` 都判 NOT MET；
8. 任何启动/解析失败都会进入 `infra` 原因列表并直接判定 NOT MET（不会因为「没跑到的用例都算过」而放行）；
9. `--skip-api` / `--skip-ui` 下结果恒为 PARTIAL（`verdict=false`，退出码 3）。

### 结果输出

`run.mjs` 会在标准输出打印：

```
REG: 13/13 pass | NEW: 11/11 pass | UNIT: 5/5 pass | total 29
runners: api=0 ui=0
```

`runners` 行为两个测试子进程的实际退出码（被信号终止时显示 `exit/signal`），JSON 结果里另有 `runners`、`tapSummary`、`uiSummary` 与 `results` 字段可供核对；API 性能用例还会打印 `[PERF] filtered-list p95_ms=… mean_ms=… max_ms=… n=20`。

## 用例清单（29 项，与 `manifest.json` 一一对应）

### API 套件（15 条）

**REG —— 既有行为回归（初始 workspace 就应通过，9 条）**

1. `REG health endpoint`
2. `REG list tasks default paging`（60 条、page=1、pageSize=10、字段完整、默认排序 id 60..51）
3. `REG pagination walks all tasks without duplicates`（6 页共 60 条、无重复）
4. `REG filter by status returns only matching items`（4 个状态：第 1 页 10 条、第 2 页 5 条，全部匹配；**不断言 filtered total**，因为那是本题要修的缺陷）
5. `REG filter by project returns only matching items`（5 个项目：第 1 页 10 条、第 2 页 2 条）
6. `REG filter by status and project combined`（组合筛选 items 正确；空串筛选值视为未提供）
7. `REG invalid queries return 400`（未知 status/project、page=0/-1/abc/1.5、pageSize=0/51/abc；`pageSize=50` 合法）
8. `REG unknown task returns 404`（`/tasks/999999` → 404，`/tasks/abc` → 400，`/tasks/1` → 200）
9. `REG out-of-range page returns empty items`（`page=99`、`page=7` → items `[]`、total 60）

**NEW —— 本题要求修复的缺陷（初始 workspace 必挂，6 条）**

10. `NEW total reflects status filter`（4 个状态：`total` 必须等于筛选后条数 15）
11. `NEW total reflects project filter`（5 个项目：`total` = 12）
12. `NEW total reflects combined filters`（4 个组合：`total` = 3，`items.length` = 3）
13. `NEW filtered pagination stays consistent across pages`（`status=todo|blocked` 逐页取：每页 `total` 恒为 15、三轮结果无重复、并集 = 期望 id 集合）
14. `NEW out-of-range filtered page keeps filtered total`（`status=done&page=99` → items `[]`、total 15；`pageSize=50` → 15 条、total 15；`status=done&project=alpha&page=2` → items `[]`、total 3；`pageSize=2&page=2` → 1 条、total 3）
15. `NEW performance: filtered list p95 under 500 ms`（连发 20 次 `?status=done&project=alpha&pageSize=10`，断言 p95 < 500 ms，并打印实测 `[PERF]` 行）

> 期望值不是写死的：所有 NEW 用例先用**无筛选**的分页列表取回全部 60 条（它在初始状态下就是正确的），再在测试内按 `status` / `project` 计算期望值。

### UI 套件（9 条）

**UI-REG —— 既有界面行为（初始 workspace 就应通过，4 条）**

1. `UI-REG renders first page tasks and paginator info`（首次请求参数、`task-item-*`、`page-info`、`total-count`、按钮禁用状态）
2. `UI-REG status filter requests filtered page 1 with status param`（第 1 页切状态 → 请求带 `status` 且 `page=1`，渲染结果与 `共 15 条` / `第 1 / 2 页` 正确）
3. `UI-REG project filter requests filtered page 1 with project param`
4. `UI-REG next and prev buttons move between pages`（next → `page=2` → `第 2 / 6 页`；prev → `page=1`）

**UI-NEW —— 本题要求修复的缺陷（初始 workspace 必挂，5 条）**

5. `UI-NEW changing status filter resets page to 1`（先翻到第 2 页，再切状态 → 最后一次请求必须 `page=1` 且带 `status`；界面为筛选后第 1 页）
6. `UI-NEW changing project filter resets page to 1`（同上，切项目）
7. `UI-NEW filtered first page is shown after filter change from page 2`（内置确定性假服务器：第 2 页切到「已阻塞」后，必须显示筛选结果第 1 页：`第 1 / 2 页`、`共 15 条`、包含 `task-item-60`、不包含属于第 2 页的 `task-item-20`）
8. `UI-NEW stale status response does not overwrite newer result`（受控 fetch：`todo` 请求挂起 → 切 `blocked` 并先返回 → 再让旧的 `todo` 响应返回；最终必须仍是 `blocked` 的结果：`共 15 条`、有 `task-item-4`、没有 `task-item-1`）
9. `UI-NEW stale project response does not overwrite newer result`（同上，项目筛选 `bravo` → `echo`）

> UI 套件如何对待两种正确实现：若实现用 `AbortController`，mock 会响应 `signal` 的 `abort` 并 reject（`AbortError`），晚到的 `resolve` 是空操作；若实现用请求序号丢弃过期响应，晚到的响应照常 resolve 但必须被实现忽略。断言只看最终 DOM，不看用了哪种方式。

### 既有单元测试（5 项）

1. `UNIT-BACKEND seeds 60 tasks deterministically`
2. `UNIT-BACKEND lists the first page with default paging and fields`
3. `UNIT-BACKEND filters items by status and project`
4. `UNIT-BACKEND rejects invalid query parameters and unknown task`
5. `UNIT-FRONTEND existing unit tests`（`workspace/frontend/src/App.test.tsx`，2 个 spec）

> 这 5 项在 `baseline` / `solution` / `submission` 三种模式下都必须通过；它们防止「改坏或删掉既有测试」。
> 注意：既有单元测试**刻意不检查**「筛选后的 total」与「筛选切页重置」，因为它们正是本题要修的缺陷（初始与修复后行为不同，写进既有测试会互相矛盾）。

## 为什么能同时做到「不完整实现不通过」与「不同正确实现均通过」

- **不绑定内部实现**：API 用例只发 HTTP、读状态码与 JSON；UI 用例只通过 `data-testid` 与 mock 的 `fetch` 驱动。不 import 被测源码、不查表结构、不断言函数名。
- **修复方式自由**：`total` 可以补 `WHERE`、可以在 SQL 里重算、可以用子查询；竞态可以用 `AbortController`，也可以用请求序号/时间戳校验；页码重置可以写在 `onChange`，也可以写在 effect 里（只要最终请求是 `page=1`）。
- **不降低正确性**：只修 `total` 不修前端 → 5 条 UI-NEW 失败；只修前端不修 `total` → 6 条 NEW 失败；不修竞态 → 2 条竞态用例失败；只修状态筛选不修项目筛选 → 对应用例失败；写死响应的实现无法通过「受控 fetch / 假服务器」的数据校验。
- **进程结果与清单三重校验**：打印了 PASS 但进程异常退出、缺用例、多用例、用例跳过，一律 NOT MET。

## verifier 自身的故障注入测试（`selftest.mjs`）

- **单测（无外部进程，32 条）**：对 `evaluate()` / `parseTap()` / `parseVitestJson()` / `vitestSummaryFromJson()` / `classifyUiFailure()` 用构造结果验证
  - 缺用例 / 重复 / 多出未知用例 / TAP 汇总不符 / 计划行不符 / UI 汇总不符 → NOT MET；
  - 全 PASS 但 UI 退出码 1、被信号终止、runner 结果缺失 → NOT MET；
  - 既有单元测试缺失 / 解题者新增测试失败 → NOT MET；新增测试通过 → 仍然 verdict true；
  - baseline：NEW 意外通过 / NEW 以 infra 或 other 失败 / runner 退出码 0 → NOT MET；
  - `--skip-*` 的 partial 结果 → `verdict=false` 且 `partial=true`；infra 原因存在 → NOT MET。
- **集成注入（`--integration`，9 项）**：在可丢弃的干净 clone 中对真实 workspace 注入故障并要求 verifier 判 NOT MET（或验证合法情况仍然通过）：
  1. `sanity`：初始 workspace baseline → 退出码 0；
  2. `inject`：初始 workspace 上跑 `--mode solution` → 退出码 1；
  3. `inject`：后端启动即崩溃（`server.js` 注入 `throw`）→ baseline NOT MET，原因属基础设施异常；
  4. `inject`：默认 `pageSize` 由 10 改成 20（破坏回归）→ baseline NOT MET；
  5. `inject`：初始 workspace 仍不是解 → NOT MET；
  6. `sanity`：`reference-solution/apply.mjs` 干净应用 → 成功；
  7. `sanity`：参考解 → solution 退出码 0；
  8. `accept`：解题者新增通过的单元测试（后端 + 前端）→ solution 仍退出码 0；
  9. `inject`：用例全部 PASS 后测试进程异常退出（`VERIFIER_SELFTEST_CRASH_AFTER_ALL_PASS=1`，退出码 3）→ NOT MET。
  注入后脚本在 `finally` 中恢复原文件并删除新增的临时 spec。
  > `--integration` 会临时修改并恢复 `workspace/`，因此**只在干净 clone 中运行**。
