# Verifier（验收脚本）

独立编写的黑盒验收脚本，用来判「迷你任务看板：筛选+分页组合漏项与在途请求竞态」这道缺陷修复题：

- **API 套件**（`api.test.mjs`，`node:test`，仅用 `fetch`）：对两个后端实例做 HTTP 断言（17 条：9 REG + 8 NEW）——
  - **种子库**（`BASE_URL`）：workspace 的 60 条固定种子（新库自动建表播种）；
  - **合成库**（`BASE_URL_SYNTH`）：**verifier 自带的非均匀合成数据**（26 条，id 101..126；4 个状态 / 5 个项目的数量从 0 到 3 不等；`createdAt` 与 id 顺序打乱且含并列）——
    用来抓「按 60 条种子的固定统计数值硬编码」的实现，同时真正检验 `createdAt DESC, id DESC` 排序契约（种子库里 `createdAt` 与 id 单调同序，单靠种子测不出 tiebreak）。
- **UI 套件**（`ui/verifier.spec.tsx`，vitest + jsdom + `@testing-library/react`）：把 spec 复制到**每次运行独占的暂存目录** `workspace/frontend/src/__verifier_<pid>-<ts>-<rand>__/` 后运行（不覆盖、不递归删除候选工作区任何既有文件/目录；路径冲突直接报错判 NOT MET），只通过 DOM（`data-testid`）与 mock 的 `fetch` 驱动组件，不访问组件内部状态（10 条：4 UI-REG + 6 UI-NEW）；
- **既有单元测试**（`workspace/backend` 4 条 + `workspace/frontend` 2 条，聚合为 5 项检查）：独立运行、独立验收，不算作新功能用例，但必须全部通过；
  **两个既有测试文件有 SHA256 完整性校验**（`manifest.json` → `integrity.sha256`），被修改/删除直接判 NOT MET；解题者**新增**的独立测试文件不受限制（且必须通过）；
- **编排器**（`run.mjs` + `lib.mjs`）：完整性校验 → 既有单元测试 → 启动两个后端（随机端口 + 全新临时 SQLite）→ 跑 API 套件（TAP）→ 把 UI 套件复制到前端目录跑 vitest（JSON 报告）→ 按 `manifest.json` 校验用例完整性、子进程结果（退出码/信号/超时）与汇总 → 汇总判定 → 清理（停止后端、删除临时文件）；
- **清单**（`manifest.json`）：全部检查项的名称与分组：API 17（9 REG + 8 NEW）+ UI 10（4 UI-REG + 6 UI-NEW）+ 既有单元测试 5 = **32 项**；
- **自检**（`selftest.mjs`）：判定逻辑单测（**42 条**）+ 真实故障注入/变异测试与替代实现验收（**20 项**，`--integration`）。

## 前置

```bash
cd workspace/backend
npm ci
cd ../frontend
npm ci
cd ../..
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

# verifier 自检（判定逻辑单测 + 故障注入/变异 + 替代实现验收）
node verifier/selftest.mjs                 # 42 条单测（快）
node verifier/selftest.mjs --integration   # 追加 20 项（约 8–15 分钟，需在干净 clone 中运行）
```

> `run.mjs` 自己管理两个后端实例（种子库 + 合成库）：不需要手工设置 `BASE_URL` / `BASE_URL_SYNTH`。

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
| `solution` / `submission` | 全部 32 项（API 17 + UI 10 + 既有单元测试 5）**通过**；API / UI 两个子进程退出码必须为 **0** |

### 失败即否决（fail-closed）规则

`run.mjs` 只有在下列检查全部通过时才可能给出 `VERDICT: OK`：

1. **完整性**：`manifest.integrity.sha256` 里的既有测试文件（`backend/test/api.test.js`、`frontend/src/App.test.tsx`）必须存在且字节一致；
2. 后端（`workspace/backend/src/server.js`）能在 60s 内启动并在 `/api/health` 返回 200；两个后端在 API 套件结束后仍存活；
3. API 套件 TAP 结果的**用例名称/分组/数量与 `manifest.json` 完全一致**（缺一条、多一条、重复、改名、被 skip/cancel 都会判 NOT MET）；
4. API 套件 TAP 输出必须包含计划行 `1..N` 以及 **全部 6 个汇总字段** `# tests` / `# pass` / `# fail` / `# cancelled` / `# skipped` / `# todo`（**缺任何一个字段都判 NOT MET**，不会默认成 0），且与解析出的用例数、通过数、失败数一一吻合（cancelled / skipped / todo 必须为 0）；
5. **子进程结果纳入判定**：API 与 UI 两个测试进程的退出码、被信号终止、启动失败、**超时**都会进入原因列表 —— `solution/submission` 模式要求退出码 **0**，`baseline` 模式要求 **1**；
6. **UI 套件 JSON 汇总核对**：`numTotalTests` / `numPassedTests` / `numFailedTests` / `numPendingTests` / `numTodoTests`（以及 `numTotalTestSuites` / `numPassedTestSuites` / `numFailedTestSuites`）必须**存在且为数字**（缺失记入 reasons，不会默认 0），并与解析出的用例结果一致，且总数等于 manifest 的 10 条；
7. **既有单元测试独立验收（允许解题者新增）**：后端 `vitest run --reporter=json`（随附 4 条）与前端 `vitest run --reporter=json`（随附 `src/App.test.tsx` 2 条）各自运行并进入判定 ——
   - 随附/既有单元测试必须存在、通过且未被跳过；前端随附 spec 文件 `src/App.test.tsx` 必须仍有 ≥2 条通过的用例；**JSON 汇总字段缺失同样判 NOT MET**；
   - 解题者**可以新增自己的单元测试**：新增测试会被允许并同样要求通过（失败或跳过 → NOT MET）；
   - 运行器退出码非 0、JSON 报告缺失/不可解析 → 判 NOT MET；
8. **baseline 区分失败类型**：API 侧由 TAP 输出解析（`ERR_ASSERTION` / `AssertionError` → `assertion`；连接类错误 → `infra`；其它 → `other`），UI 侧由 vitest JSON 的 `failureMessages` 文本解析 ——
   - `AssertionError` 行（或没有运行时异常行时的 `expected … to …` / matcher 名）→ `assertion`；
   - **`TypeError` / `ReferenceError` / `RangeError` / `SyntaxError` / 通用 `Error`（如超时）等运行时错误行 → `other`，即使其消息里引用了 `toContain`、`expected … to …` 等 expect 字样也不会被误判为 assertion**；
   - 连接类错误 → `infra`。
   NEW / UI-NEW 必须以 `assertion` 失败；`infra` 与 `other` 都判 NOT MET；
9. 任何启动/解析失败都会进入 `infra` 原因列表并直接判定 NOT MET（不会因为「没跑到的用例都算过」而放行）；
10. `--skip-api` / `--skip-ui` 下结果恒为 PARTIAL（`verdict=false`，退出码 3）；
11. **超时与清理**：单条 API 请求 15s 超时（`AbortSignal.timeout`）；每个子进程有超时（单元测试 / UI 套件 300s、API 套件 240s）；后端启动等待 60s；结束后向后端发 SIGTERM、3s 后 SIGKILL，并删除临时数据库目录（Windows 偶发文件锁时忽略清理错误）。UI 暂存目录为本次运行独占创建（`mkdirSync(..., {recursive:false})`），结束时只删除本次复制的 `verifier.spec.tsx` 与该空目录（非递归 `rmdirSync`）；若暂存路径已存在则报 `UI suite staging path conflict` 并判 NOT MET（**不覆盖、不递归删除候选目录**）。

### 结果输出

`run.mjs` 会在标准输出打印：

```
REG: 13/13 pass | NEW: 14/14 pass | UNIT: 5/5 pass | total 32
runners: api=0 ui=0
```

`runners` 行为两个测试子进程的实际退出码（被信号终止时显示 `exit/signal`），JSON 结果里另有 `runners`、`tapSummary`、`uiSummary` 与 `results` 字段可供核对；API 性能用例还会打印 `[PERF] filtered-list p95_ms=… mean_ms=… max_ms=… n=20`。

## 用例清单（32 项，与 `manifest.json` 一一对应）

### API 套件（17 条）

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

**NEW —— 本题要求修复的缺陷（初始 workspace 必挂，8 条）**

10. `NEW total reflects status filter`（种子库；4 个状态：`total` 必须等于筛选后条数 15）
11. `NEW total reflects project filter`（种子库；5 个项目：`total` = 12）
12. `NEW all 20 status-project combinations match on the seed dataset`（种子库；**逐一覆盖 4×5=20 种组合**：每种组合都断言 `total`、`items` 数量、**完整 ID 集合与顺序**、每条都同时匹配 status 与 project、`pageSize=2` 的逐页边界（含越界空页）以及分页拼回的 ID 序列与完整 ID 集一致）
13. `NEW filtered pagination stays consistent across pages`（种子库；`status=todo|blocked` 逐页取：每页 `total` 恒为 15、三轮结果无重复、并集 = 期望 id 集合）
14. `NEW out-of-range filtered page keeps filtered total`（种子库；`status=done&page=99` → items `[]`、total 15；`pageSize=50` → 15 条、total 15；`status=done&project=alpha&page=2` → items `[]`、total 3；`pageSize=2&page=2` → 1 条、total 3）
15. `NEW synthetic dataset: all 20 combinations are computed from data`（**合成库**：26 条非均匀数据；4 个状态、5 个项目、**全部 20 种组合**的 `total`/`items`/ID 集合/顺序/过滤条件；含 3 个「空组合」必须返回 `total 0`、`items []`）
16. `NEW synthetic dataset: ordering and pagination boundaries`（**合成库**：`createdAt` 有并列、与 id 顺序打乱 → 校验 `createdAt DESC, id DESC` 的 tiebreak；`status=todo`（8 条）`pageSize=3` → 3/3/2/空页；`project=alpha`（7 条）`pageSize=2` → 2/2/2/1/空页；越界页 `total` 保持 5）
17. `NEW performance: filtered list p95 under 500 ms`（种子库；连发 20 次 `?status=done&project=alpha&pageSize=10`，断言 p95 < 500 ms，并打印实测 `[PERF]` 行）

> 期望值不是写死的：所有 NEW 用例先用**无筛选**的分页列表取回全部任务（它在初始状态下就是正确的），再在测试内按 `status` / `project` / `createdAt DESC, id DESC` 现算期望值。

### UI 套件（10 条）

**UI-REG —— 既有界面行为（初始 workspace 就应通过，4 条）**

1. `UI-REG renders first page tasks and paginator info`（首次请求参数、`task-item-*`、`page-info`、`total-count`、按钮禁用状态）
2. `UI-REG status filter requests filtered page 1 with status param`（第 1 页切状态 → 请求带 `status` 且 `page=1`，渲染结果与 `共 15 条` / `第 1 / 2 页` 正确）
3. `UI-REG project filter requests filtered page 1 with project param`
4. `UI-REG next and prev buttons move between pages`（next → `page=2` → `第 2 / 6 页`；prev → `page=1`）

**UI-NEW —— 本题要求修复的缺陷（初始 workspace 必挂，6 条）**

5. `UI-NEW changing status filter resets page to 1`（先翻到第 2 页，再切状态 → 最后一次请求必须 `page=1` 且带 `status`；界面为筛选后第 1 页）
6. `UI-NEW changing project filter resets page to 1`（同上，切项目）
7. `UI-NEW filtered first page is shown after filter change from page 2`（内置确定性假服务器：第 2 页切到「已阻塞」后，必须显示筛选结果第 1 页：`第 1 / 2 页`、`共 15 条`、包含 `task-item-60`、不包含属于第 2 页的 `task-item-20`）
8. `UI-NEW stale status response does not overwrite newer result`（受控 fetch：`todo` 请求挂起 → 切 `blocked` 并先返回 → 再让旧的 `todo` 响应返回；最终必须仍是 `blocked` 的结果：`共 15 条`、有 `task-item-4`、没有 `task-item-1`）
9. `UI-NEW stale project response does not overwrite newer result`（同上，项目筛选 `bravo` → `echo`）
10. `UI-NEW stale request failing late does not show error state`（`todo` 请求挂起 → 切 `blocked` 先成功 → 旧请求**延迟失败**（reject `Error`）→ 必须不显示 `error-state`、总数与列表保持不变；同时验证：切换瞬间若实现取消了旧请求（`AbortController`），`abort` 也不得被展示为错误）

> UI 套件如何对待两种正确实现：若实现用 `AbortController`，mock 会响应 `signal` 的 `abort` 并 reject（`AbortError`），晚到的 `resolve`/`reject` 是空操作；若实现用请求序号丢弃过期响应，晚到的响应/错误照常到达但必须被实现忽略。断言只看最终 DOM，不看用了哪种方式。

### 既有单元测试（5 项）

1. `UNIT-BACKEND seeds 60 tasks deterministically`
2. `UNIT-BACKEND lists the first page with default paging and fields`
3. `UNIT-BACKEND filters items by status and project`
4. `UNIT-BACKEND rejects invalid query parameters and unknown task`
5. `UNIT-FRONTEND existing unit tests`（`workspace/frontend/src/App.test.tsx`，2 个 spec）

> 这 5 项在 `baseline` / `solution` / `submission` 三种模式下都必须通过；它们防止「改坏或删掉既有测试」。
> 两个既有测试文件（`workspace/backend/test/api.test.js`、`workspace/frontend/src/App.test.tsx`）在 `manifest.integrity.sha256` 中登记了 SHA256 —— 被改动即判 NOT MET；**新增**的测试文件不受此限制。
> 注意：既有单元测试**刻意不检查**「筛选后的 total」与「筛选切页重置」，因为它们正是本题要修的缺陷（初始与修复后行为不同，写进既有测试会互相矛盾）。

## 为什么能同时做到「不完整实现不通过」与「不同正确实现均通过」

- **不绑定内部实现**：API 用例只发 HTTP、读状态码与 JSON；UI 用例只通过 `data-testid` 与 mock 的 `fetch` 驱动。不 import 被测源码、不查表结构、不断言函数名。
- **修复方式自由**：`total` 可以补 `WHERE` 后再 COUNT（参考解），也可以用窗口函数 `COUNT(*) OVER ()`（`alternatives/` 实测），或子查询/分别 COUNT 等；竞态可以用 `AbortController`，也可以用请求序号（`alternatives/` 实测）；页码重置可以写在 `onChange`，也可以写在 effect 里（只要最终请求是 `page=1`）。
- **不降低正确性**：只修 `total` 不修前端 → 6 条 UI-NEW 失败；只修前端不修 `total` → 8 条 NEW 失败；不修竞态 → 3 条竞态/迟到失败用例失败；只修状态筛选不修项目筛选 → 对应用例失败；**硬编码按 60 条种子统计的 total** → 合成库用例失败；**某一个组合筛选漏改** → 20 组合理用例失败；写死响应的实现无法通过「受控 fetch / 假服务器 / 合成库」的数据校验。
- **进程结果与清单三重校验**：打印了 PASS 但进程异常退出、超时、缺用例、多用例、用例跳过、TAP/vitest 汇总字段缺失或数字对不上，一律 NOT MET。

## verifier 自身的故障注入与变异测试（`selftest.mjs --integration`，20 项）

在干净 clone 上对真实 workspace 做注入/变异，并要求 verifier 给出正确判定（★ 为 R1 外部审查后新增）：

| # | 项 | 期望（判据） |
|---:|---|---|
| 1 | `sanity` 初始 workspace `--mode baseline` | 退出码 0 |
| 2 | `inject` 初始 workspace 上跑 `--mode solution` | NOT MET；目标用例 `NEW total reflects status filter` 以 `<assertion>` 失败，无 `infra:` 原因 |
| 3 | `inject` 后端启动即崩溃（`server.js` 注入 `throw`） | NOT MET；reasons 含 `infra:` 启动失败原因（基础设施类） |
| 4 | `inject` `/api/health` 返回 `status: "down"`（回归） | NOT MET；目标用例 `REG health endpoint` 以 `<assertion>` 失败，无 `infra:` 原因 |
| 5 ★ | `inject` 修改既有测试文件（追加一行注释 → SHA256 不符） | NOT MET；reasons 含 `infra: integrity:` 原因 |
| 6 | `sanity` `reference-solution/apply.mjs` 干净应用 | 成功 |
| 7 | `sanity` 参考解 → `--mode solution` | 退出码 0 |
| 8 ★ | `inject` **硬编码 total**（精确匹配 60 条种子的 60/15/12/3 统计，只在合成库上暴露） | NOT MET；目标用例 `NEW synthetic dataset: all 20 combinations…` 以 `<assertion>` 失败 |
| 9 ★ | `inject` **`todo + delta` 组合忽略 project**（R1 实际漏检场景） | NOT MET；目标用例 `NEW all 20 status-project combinations…` 以 `<assertion>` 失败 |
| 10 ★ | `inject` **pageSize 固定回显 10**（响应 `pageSize: 10`） | NOT MET；目标用例 `NEW all 20 status-project combinations…` 以 `<assertion>` 失败（`pageSize=50`/`2` 回显断言） |
| 11 | `sanity` `backend.patch` 单独可应用 | `git apply` 成功 |
| 12 ★ | `inject` **仅修复后端**（只打 `backend.patch`） | NOT MET；目标用例 `UI-NEW changing status filter resets page to 1` 以 `<assertion>` 失败 |
| 13 | `sanity` `frontend.patch` 单独可应用 | `git apply` 成功 |
| 14 ★ | `inject` **仅修复前端**（只打 `frontend.patch`） | NOT MET；目标用例 `NEW total reflects status filter` 以 `<assertion>` 失败 |
| 15 ★ | `inject` **只修页码重置、未处理竞态**（后端补丁 + 两个 `onChange` 加 `setPage(1)`） | NOT MET；目标用例 `UI-NEW stale status response does not overwrite newer result` 以 `<assertion>` 失败 |
| 16 | `sanity` 重新应用参考解 | 退出码 0 |
| 17 | `accept` 解题者新增通过的单元测试（后端 + 前端） | solution 仍退出码 0 |
| 18 | `inject` 全部 PASS 后测试进程异常退出（`VERIFIER_SELFTEST_CRASH_AFTER_ALL_PASS=1`） | NOT MET；**进程级**原因（runner exit code + 清单不符），且没有任何 `<assertion>` 失败 |
| 19 ★ | `sanity` **UI 暂存目录安全性**：候选 `src/__verifier__/candidate_notes.txt` 运行前后原样，无残留 `src/__verifier_*` 暂存目录 | baseline 仍退出码 0，候选文件保留，前后目录一致 |
| 20 ★ | `accept` **第二套正确实现**（临时 clone 中：窗口函数 total + 请求序号竞态处理） | solution 退出码 0 |

> 判据实现（`selftest.mjs`）：`parseVerifierRun()` 解析 `[PASS]/[FAIL] (group) name <kind>` 与 `reasons:` 列表；功能性变异用 `failedWithAssertion(run, name)` 要求**目标用例实际以 `<assertion>` 失败**且 `infra:` 原因为空；基础设施类注入反过来要求 `infra:` 原因存在 —— 功能性错误与基础设施错误分开判定。

另有 **42 条判定逻辑单测**（无外部进程）：缺用例 / 重复 / 多出未知用例 / TAP 汇总数字不符 / **TAP 汇总字段缺失** / 计划行不符 / **vitest JSON 汇总字段缺失** / 全 PASS 但 UI 退出码 1 / 被信号终止 / UI 汇总不符 / 既有单测缺失 / 解题者新增单测通过或失败 / baseline 的 NEW 意外通过或以 `infra`、`other` 失败 / runner 退出码 0 / `--skip-*` 的 partial / infra 原因 / **完整性原因** / **`TypeError` 引用 matcher 名或含 `expected … to …` 不被误判为 assertion** 等。

> `--integration` 会临时修改并恢复 `workspace/` 并在临时目录里新建 clone（`npm ci`），因此**只在干净 clone 中运行**。
