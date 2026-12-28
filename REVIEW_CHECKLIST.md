# 工程师复核清单（verifier 独立设计与复核）

> 用途：供**项目负责人 / 复核工程师**实际打开仓库、运行命令后逐项核对 verifier 与题包，并把结论如实填在文末「复核结论记录」中。
>
> - 本清单只列**可复核的事实与命令**，不预设结论。文末「复核结论记录」已于 **2026-12-28** 由负责人本人实际复核后填写（结论：通过）。各分节表格的「☐ 通过 / ☐ 存疑 / ☐ 不通过」未逐项勾选，以文末结论记录为准。
> - 复核建议在一次性干净 clone 中进行（`git clone https://github.com/yunfeng-tian/clawhunt-task-19429` → `cd` → 用 **Node.js 20 LTS** 执行 `npm ci`）。
> - `verifier/selftest.mjs --integration` 会临时改动并恢复 `workspace/`，还会在临时目录新建 clone 做替代实现验收（需要 `npm ci` 可用），因此**只在可丢弃的干净 clone 中运行**。
> - 该 clone 跑的验证记录见 `VERIFICATION.md`。

## 0. 复核环境与前置

```bash
node -v            # 期望 v20.x（本次记录为 v20.20.2；engines: >=20）
npm -v             # 本次记录为 10.8.2

cd workspace/backend
npm ci
cd ../frontend
npm ci
cd ../..
```

| 编号 | 复核内容 | 如何复核 | 期望 | 结论（待填） |
|---|---|---|---|---|
| 0.1 | 依赖可从干净 clone 安装、版本锁定 | 上面两条 `npm ci` | 退出码 0；无 `EBADENGINE`；`package-lock.json` 存在且未变 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 0.2 | 初始 `workspace/` 干净、缺陷可复现 | `git status --short`；`node verifier/run.mjs --mode baseline --target workspace` | 工作区干净；baseline 退出码 0（REG 13/13 通过、NEW 0/14 断言失败、UNIT 5/5） | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 0.3 | 既有测试文件未被改动（SHA256） | `certutil -hashfile workspace\backend\test\api.test.js SHA256`（或 `sha256sum`）对照 `verifier/manifest.json` → `integrity.sha256` | 两个文件哈希与 manifest 一致 | ☐ 通过 ☐ 存疑 ☐ 不通过 |

## 1. 功能与回归测试覆盖

对照 `TASK.md` 第 3 节（缺陷 1、缺陷 2）与 `verifier/manifest.json`（**32 项** = API 17 + UI 10 + 既有单元测试 5）：

```bash
node verifier/run.mjs --mode baseline --target workspace    # 初始 workspace
node reference-solution/apply.mjs --target workspace
node verifier/run.mjs --mode solution --target workspace    # 参考解
```

| 编号 | 复核内容 | 看什么 | 期望 | 结论（待填） |
|---|---|---|---|---|
| 1.1 | 既有行为回归（REG / UI-REG，共 13 条 = 9 API + 4 UI） | `verifier/manifest.json` 的 `api.reg` / `ui.reg`；baseline 输出 | baseline 下 13 条全 `[PASS]` | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 1.2 | 缺陷修复覆盖（NEW / UI-NEW，共 14 条 = 8 API + 6 UI） | `verifier/README.md` 用例清单逐条对照 `TASK.md` 缺陷 1 / 缺陷 2 | 缺陷 1 后端：total（状态/项目/组合/跨页/越界/性能）+ **20 种组合全量**；缺陷 1 前端：页码重置 ×2、筛选后第 1 页展示；缺陷 2：竞态 ×2 + 旧请求延迟失败不显示 error-state | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 1.3 | **全部 4×5=20 种 status×project 组合**覆盖 | 阅读 `verifier/api.test.mjs` 的 `NEW all 20 status-project combinations…` 与 `NEW synthetic dataset: all 20 combinations…`；baseline/solution 输出 | 种子库与合成库各跑一遍 20 种组合；每种组合断言 total、items 数量、**完整 ID 集合（有序）**、排序、筛选条件、分页边界（`pageSize=2`/`3` 逐页 + 越界空页） | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 1.4 | **非均匀合成数据**防「硬编码统计」 | 阅读 `verifier/run.mjs` 的 `SYNTH_MATRIX` / `syntheticTasks()` / `buildSyntheticDb()`；`NEW synthetic dataset…` 两条用例 | 26 条、id 101..126；各状态/项目数量 0..3 不等（todo 8 / in_progress 6 / done 7 / blocked 5；alpha 7 / bravo 6 / charlie 5 / delta 5 / echo 3）；`createdAt` 打乱且有并列 → 覆盖 `createdAt DESC, id DESC` tiebreak；不修改 workspace 种子 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 1.5 | baseline / solution 期望 | 两条命令的末尾三行 | baseline：`REG 13/13`、`NEW 0/14`（全 `<assertion>`）、`UNIT 5/5`、`runners: api=1 ui=1`、退出码 0；solution：`32/32`、`runners: api=0 ui=0`、退出码 0 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 1.6 | 用例与 manifest 一一对应 | `verifier/manifest.json` | 名称、分组、数量与 `run.mjs` 打印的 `[PASS]/[FAIL]` 列表一致 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 1.7 | 既有单元测试存在且通过（5 项） | `workspace/backend/test/api.test.js`（4 条）、`workspace/frontend/src/App.test.tsx`（2 条） | baseline/solution 两种模式下 UNIT 5/5 通过 | ☐ 通过 ☐ 存疑 ☐ 不通过 |

## 2. 正确性及边界条件

| 编号 | 复核内容 | 如何复核 | 期望 | 结论（待填） |
|---|---|---|---|---|
| 2.1 | 入参校验（400 / 404） | `REG invalid queries return 400`、`REG unknown task returns 404` | 覆盖：未知 status/project；`page=0/-1/abc/1.5`；`pageSize=0/51/abc`；`pageSize=50` 合法；`/tasks/999999` → 404；`/tasks/abc` → 400；空串筛选值视为未提供 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 2.2 | `total` 随筛选重算 | `NEW total reflects status filter` / `…project filter` / `…all 20 combinations` | 状态 15、项目 12、任意组合 3（种子）；期望值由测试内按无筛选列表现算，不写死 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 2.3 | 筛选分页一致性与越界页；`page`/`pageSize` 回显 | `NEW filtered pagination stays consistent across pages`、`NEW out-of-range filtered page keeps filtered total`、`NEW synthetic dataset: ordering and pagination boundaries`、`REG pagination walks all tasks without duplicates` | 逐页 `total` 恒定；ID 无重复、并集 = 期望集合；越界页 `items: []` 且 `total` 仍为筛选后总数；**`page` / `pageSize` 回显与请求参数一致**（覆盖 `pageSize=50/7/3/2`、`page=2/99` 等非默认与越界参数） | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 2.4 | 页码重置（缺陷 1 前端） | `UI-NEW changing status filter resets page to 1`、`UI-NEW changing project filter resets page to 1`、`UI-NEW filtered first page is shown after filter change from page 2` | 第 2 页切筛选 → 最后一次请求 `page=1`；假服务器下显示筛选结果第 1 页（`第 1 / 2 页`、`共 15 条`、含 `task-item-60`、不含 `task-item-20`） | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 2.5 | 竞态（缺陷 2 前端） | `UI-NEW stale status response does not overwrite newer result`、`…stale project response…`、`UI-NEW stale request failing late does not show error state` | 旧响应后到被忽略；**旧请求延迟失败也不得显示 `error-state`、不得覆盖新结果**；切换瞬间的 `abort` 也不能表现为错误 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 2.6 | 防写死（受控数据 + 合成库） | 阅读 `verifier/ui/verifier.spec.tsx` 的 `installControlledFetch` / `installAutoFetch` 与 `verifier/api.test.mjs` 的 `allTasks()`；`verifier/run.mjs` 合成库 | UI 用 mock/假服务器数据；API 用「无筛选列表现算 + 非均匀合成库」；硬编码统计无法通过 | ☐ 通过 ☐ 存疑 ☐ 不通过 |

## 3. 不完整实现 / 错误实现的拒绝（fail-closed + 变异测试）

| 编号 | 复核内容 | 如何复核 | 期望 | 结论（待填） |
|---|---|---|---|---|
| 3.1 | 缺用例 / 多出 / 重复 / 改名 / skip | `node verifier/selftest.mjs`（42 条判定逻辑单测） | 全部判 NOT MET，并打印具体原因 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 3.2 | 启动 / 解析失败 | 单测 `infrastructure failure …`；`--integration` 的 `backend crashes on start`（`/api/health` 回归改由 3.2 之外的 REG health 断言判定） | 进入 `infra` 原因并判 NOT MET | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 3.3 | **硬编码 total（精确匹配 60 条种子）** | `selftest.mjs --integration` 第 8 项 | solution NOT MET；目标用例以 `<assertion>` 失败且无 `infra:` 原因（由合成库用例抓到） | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 3.4 | **某一组合筛选未正确实现（R1 实际漏检的 todo + delta）** | `--integration` 第 9 项（`status === 'todo' && project === 'delta'` 时忽略 project） | solution NOT MET；目标用例（20 种组合）以 `<assertion>` 失败且无 `infra:` 原因 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 3.5 | **仅修复后端 / 仅修复前端** | `--integration` 第 12、14 项 | 两者均 solution NOT MET（目标用例以 `<assertion>` 失败，无 `infra:` 原因） | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 3.6 | **只修页码重置、未处理竞态** | `--integration` 第 15 项 | solution NOT MET（竞态目标用例以 `<assertion>` 失败） | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 3.7 | 既有测试文件被改动 | `--integration` 第 5 项；或手工改 `workspace/backend/test/api.test.js` 后跑 baseline | NOT MET，原因含 `integrity:`（infra 原因）；复核后 `git checkout -- workspace` | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 3.8 | **pageSize 固定回显 10** | `--integration` 第 10 项 | solution NOT MET（`pageSize=50`/`2` 等非默认回显断言失败） | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 3.9 | **UI 暂存目录不覆盖、不删除候选文件/目录** | `--integration` 第 19 项（候选 `src/__verifier__/candidate_notes.txt` 运行前后原样）；阅读 `verifier/run.mjs` 的 `runUiSuite()` | 候选文件保留、无残留 `src/__verifier_*` 暂存目录；暂存路径冲突直接报错判 NOT MET | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 3.10 | `--skip-api` / `--skip-ui` 的部分运行 | `node verifier/run.mjs --mode baseline --skip-ui` | 输出 `PARTIAL`，JSON `partial=true`、`verdict=false`，退出码 3 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 3.11 | 提示（不是结论） | 该节为 verifier 自带自检 + 交付方实测结果，需要复核人**亲自运行**后再确认 | — | — |

## 4. 测试规避和运行异常的识别

| 编号 | 复核内容 | 如何复核 | 期望 | 结论（待填） |
|---|---|---|---|---|
| 4.1 | 「全部 PASS 但进程异常退出」被拒 | `--integration` 的 `printed every PASS then exited abnormally`；或参考解状态：`VERIFIER_SELFTEST_CRASH_AFTER_ALL_PASS=1 node verifier/run.mjs --mode solution --target workspace` | 判 NOT MET | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 4.2 | baseline 失败类型区分 | `verifier/lib.mjs` 的 `classifyUiFailure()`、`parseTap()`；单测中 `TypeError quoting a matcher is NOT an assertion`、`TypeError containing "expected ... to" is NOT an assertion`、`ReferenceError is other`、`Error (timeout) is other`、`multiline AssertionError is assertion` | 断言失败记 `assertion`；**运行时异常（TypeError/ReferenceError/…/Error）一律 `other`，即使消息引用了 `toContain` 或 `expected … to …`**；连接类 `infra`；baseline 只接受 `assertion` | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 4.3 | TAP 汇总字段缺失被拒 | 单测 `TAP summary missing a required field (todo) -> verdict false`、`TAP summary empty -> verdict false`、`TAP summary pass count mismatch`、`TAP plan line mismatch` | 六个字段（tests/pass/fail/cancelled/skipped/todo）缺一即 NOT MET，不会默认 0；数字不符/计划行缺失同样 NOT MET | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 4.4 | vitest JSON 汇总字段缺失被拒 | 单测 `vitest JSON summary reports missing required fields -> verdict false`、`vitestSummaryFromJson: missing fields are recorded (not defaulted)`、`UI vitest summary mismatch` | `numTotalTests/numPassedTests/numFailedTests/numPendingTests/numTodoTests/numTotalTestSuites/numPassedTestSuites/numFailedTestSuites` 缺一或非数字 → NOT MET；与解析结果不符 → NOT MET | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 4.5 | 超时与清理 | 阅读 `verifier/run.mjs`（`run()` 的 `timeout`、`startBackend` 的 60s 等待、`stopServer` 的 SIGTERM→3s→SIGKILL、临时目录清理）；`api.test.mjs` 的 `AbortSignal.timeout(15000)` | 请求 15s 超时；子进程 240–300s 超时并计入 `infra`；后端等待上限 60s；结束后无残留后端进程 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 4.6 | 既有单测被删改 | 3.7；或删除 `workspace/backend/test/api.test.js` 后跑 baseline | NOT MET（`integrity: required test file is missing` / `unit: missing required test`）；复核后恢复 | ☐ 通过 ☐ 存疑 ☐ 不通过 |

## 5. 合法替代实现的兼容性

| 编号 | 复核内容 | 如何复核 | 期望 | 结论（待填） |
|---|---|---|---|---|
| 5.1 | 只走 HTTP 与 DOM 契约 | 阅读 `verifier/api.test.mjs`（仅 `fetch`）与 `verifier/ui/verifier.spec.tsx`（仅 `data-testid` + mock 的 `fetch`） | 不 import 被测源码（UI 只 import `App` 入口）、不查表结构、不断言内部函数名 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 5.2 | 允许解题者新增单元测试 | `--integration` 的 `accept: solver-added passing unit tests …`；单测 `solver-added passing unit test -> still verdict true` | 新增后端/前端合法单元测试后 `--mode solution` 仍退出码 0；新增测试失败/被跳过 → NOT MET | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 5.3 | **第二套正确实现整体通过** | `--integration` 第 20 项；或按 `alternatives/README.md` 在临时 clone 里 `node alternatives/apply-alt.mjs --target workspace` 后 `--mode solution` | 32/32 通过、退出码 0（后端窗口函数 total；前端请求序号竞态处理，`api.ts` 不动） | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 5.4 | 竞态修复方式不唯一 | 阅读 `verifier/ui/verifier.spec.tsx` 的 `installControlledFetch`（响应 `AbortSignal` 与 `settle` 保护） | `AbortController` 或请求序号（丢弃过期响应/过期错误）两种写法都能通过 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 5.5 | 页码重置方式不唯一 | 阅读 `UI-NEW changing status filter resets page to 1`（取「最后一次请求」断言 page=1） | 在 `onChange` 里重置（一次请求）或在 effect 里重置（可能两次请求）都通过 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 5.6 | 后端统计实现自由 | `NEW total …` 用例；`alternatives/files/backend_tasksRepo.js` | SQL 补 `WHERE` 后 `COUNT(*)`、窗口函数 `COUNT(*) OVER ()`、子查询等只要 HTTP 契约一致都通过 | ☐ 通过 ☐ 存疑 ☐ 不通过 |

## 6. 性能和交互测试范围

| 编号 | 复核内容 | 如何复核 | 期望 | 结论（待填） |
|---|---|---|---|---|
| 6.1 | 性能护栏 | solution 运行输出中的 `[PERF]` 行；`NEW performance: filtered list p95 under 500 ms` | 连发 20 次 `?status=done&project=alpha&pageSize=10`；断言 `p95 < 500ms`；记录实测值 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 6.2 | 交互覆盖 | 阅读 `verifier/ui/verifier.spec.tsx` 10 条用例 | 首次渲染与分页器、状态下拉、项目下拉、翻页按钮、页码重置 ×2、筛选后第 1 页展示、竞态 ×2、旧请求延迟失败不显示错误 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 6.3 | 交互判定不依赖内部状态 | 同上 | 断言只读 DOM（`data-testid` / 文本）与 mock 到的 `fetch` 请求 URL | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 6.4 | 真实浏览器前后端联动 | `VERIFICATION.md` 第 6 节的命令（启动 Express + Vite，headless Edge/Chrome 导出渲染后的 DOM） | 页面由真实浏览器渲染出 `共 60 条`、`第 1 / 6 页`、`task-item-60`、`导出报表 #60`；Vite 代理 `/api/tasks` 返回后端 JSON | ☐ 通过 ☐ 存疑 ☐ 不通过 |

---

## 人工复核步骤与记录

最小人工复核步骤（负责人亲自执行）、复核记录表与【B】Agent 自动化浏览器记录见根目录 **`MANUAL_REVIEW.md`**。
负责人本人已于 2026-12-28 按该文档完成浏览器操作并确认「通过」（详见 MANUAL_REVIEW.md §2）。

## 复核结论记录（2026-12-28 负责人本人复核：**通过**）

> 以下字段由复核人（角色署名，不公开个人姓名）本人在实际完成复核后填写（2026-12-28）。

| 字段 | 内容 |
|---|---|
| 复核人（项目负责人 / 工程师） | 交付方项目负责人（角色署名，姓名不公开） |
| 复核日期 | 2026-12-28 |
| 复核所用 commit SHA | `f37277e4e1669a06a16d6136e78616bde9423b01`（实际完整验证 commit `e93d62dca0813de98a86df96bc894b81b5b70396`） |
| 运行的命令与退出码（可附） | 负责人本人在一次性复核工作区（clone `f37277e4e1669a06a16d6136e78616bde9423b01`、参考解已应用、后端 3000 + 前端 5173）用浏览器执行 MANUAL_REVIEW.md 表 1 的 10 步操作（翻页 → 切状态筛选 → 切项目（todo + Delta 组合）→ 重置 → 快速连续切换），逐项与期望一致。Agent 自动化补充验证（非负责人本人执行）：32/32、42+20=62 项、替代实现 32/32 等见 VERIFICATION.md 与 TRAJECTORY.md（R1–R3） |
| 结论（通过 / 有条件通过 / 不通过） | **通过** |
| 备注 / 需要修复的问题 | 无。人工复核范围：TASK.md 两处缺陷修复的浏览器验收（MANUAL_REVIEW.md 表 1）；verifier 判定机制由交付方外部技术审查 R1→R2→R3 复核（TRAJECTORY.md）。 |
| 签名（如平台要求） | 交付方项目负责人（角色署名，姓名不公开） |

## 参考：本次交付方实测记录（非人工复核结论）

- `VERIFICATION.md`：在一次性干净 clone（Node v20.20.2 / npm 10.8.2）中执行的完整命令、原始输出与退出码：`npm ci` → 既有单测 4/4、2/2 → `--mode baseline` 退出码 0（REG 13/13、NEW 0/14 全 `<assertion>`、UNIT 5/5，`runners: api=1 ui=1`）→ `apply.mjs` → `--mode solution` 退出码 0（32/32，`runners: api=0 ui=0`，`[PERF]` 行）→ 参考解状态下前端构建 → 真实浏览器（Express + Vite + headless 浏览器）联动验证 → `selftest.mjs`（42 条判定逻辑单测）→ `selftest.mjs --integration`（42 条单测 + 20 项故障注入/变异测试 + 替代实现验收全 `[OK]`）→ 第二套正确实现（`alternatives/`）32/32 通过 → 恢复初始 workspace，`git status` 干净。
- 这些是**交付方的自动化实测**，不等于人工复核结论；人工复核结论请填写在上方表格。
