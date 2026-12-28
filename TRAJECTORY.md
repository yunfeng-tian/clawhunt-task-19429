# 解题轨迹与多轮反馈模板（Trajectory & Revision Log）

> 本文件是题包的第 6 件附属物：为「真实开发场景 · 全栈任务/用户轨迹（缺陷修复）」数据采集提供**可对齐的解题轨迹**与**3 轮反馈记录模板**。
> 第一段是参考解的真实解题轨迹（基于本仓库实际修复过程），第二段是真实的外部审查与整改记录（R1、R2→R3，含整改内容与验证结果）。

## 1. 参考解的解题轨迹（示例）

| 步 | 动作 | 观察 / 命令 | 结果 |
|---:|---|---|---|
| 1 | 启动后端、观察接口 | `cd workspace/backend && npm start`；`curl "http://127.0.0.1:3000/api/tasks?status=todo&page=2"` | `items` 是第 2 页的 5 条待办；`total` 却是 **60**（应为 15） |
| 2 | 打开前端、复现漏项 | `cd workspace/frontend && npm run dev`：第 1 页 → 下一页（第 2 页）→ 切「待办」 | 页面显示 `第 2 / 6 页`、`共 60 条`；待办第 1 页（最新 10 条）被跳过 —— 漏项 |
| 3 | 定位 `total` 缺陷 | 读 `workspace/backend/src/tasksRepo.js` 的 `listTasks()` | `items` 的 SQL 带 `WHERE status/project`，`total` 的 SQL 是 `SELECT COUNT(*) FROM tasks`（无 WHERE、无参数） |
| 4 | 修复 `total` | 把 `total` 改成 `SELECT COUNT(*) AS c FROM tasks ${whereSql}` 并传 `...params` | `total` 与筛选条件一致（`status=todo` → 15） |
| 5 | 定位页码未重置 | 读 `workspace/frontend/src/App.tsx` 的两个 `<select onChange={…}>` | `onChange` 只 `setStatus` / `setProject`，没有 `setPage(1)`，页码停在原页 |
| 6 | 修复页码重置 | 两个 `onChange` 里同时 `setPage(1)` | 从第 2 页切筛选后，请求变为 `page=1`，界面显示筛选结果第 1 页 |
| 7 | 定位竞态 | 读 `App.tsx` 的 `useEffect`：`fetchTasks(...).then(setData)` | 无取消、无序号校验：先发的慢请求后到会覆盖新结果 |
| 8 | 修复竞态 | `api.ts` 的 `fetchTasks(query, signal?)` 传 `signal`；`App.tsx` 的 `useEffect` 创建 `AbortController` 并在清理函数 `abort()`；`catch` 里忽略已中止的请求 | 快速切换筛选时旧响应不再覆盖新结果，也不会显示 `error-state` |
| 9 | 回归验证 | `node verifier/run.mjs --mode solution --target workspace` | 29/29 通过（`runners: api=0 ui=0`），`[PERF]` p95 ≈ 1 ms |
| 10 | 恢复初始状态 | `git checkout -- workspace && git clean -fd workspace` | 初始状态可再次用 `--mode baseline` 复现（REG 13/13，NEW 0/11 断言失败） |

> 解题轨迹字段建议（用于数据采集）：`repro_steps`（复现步骤）、`root_cause`（根因）、`files_touched`（改动文件）、`fix_summary`（修复摘要）、`verify_command` + `verify_output`（验证命令与真实输出）、`attempts`（尝试次数/失败路径）。

## 2. 外部审查与整改记录

### 第 1 轮外部审查（R1）

| 项 | 内容 |
|---|---|
| 审查基线 | `77a7ee50596197a0fa2c811d593317e1476a396f` |
| 审查结论 | 题目选型、技术架构、参考解方向**原则通过**；Verifier 存在实质性漏检问题，**暂不正式交付** |
| 审查意见（P0 业务正确性） | ① API 组合筛选测试扩充到全部 4×5=20 种组合；② 同时验证 total、items 数量、完整 ID 集合、排序、筛选条件、分页边界；③ 增加 verifier 专用非均匀合成数据场景，防止按固定统计数值硬编码通过；④ 保留初始 workspace 的 60 条固定种子与原有缺陷，不改变原题范围；⑤ 增加真实集成变异测试（硬编码 total；某一组合筛选未正确实现；仅修复后端；仅修复前端；仅修复页码重置但未处理竞态）—— 所有不完整/错误实现必须在 solution/submission 模式被拒绝 |
| 审查意见（P1 判定可靠性） | ① TAP 汇总字段缺失仍可能通过；② TypeError 等运行异常被宽泛 matcher 正则误判为 assertion；③ 严格核验 Vitest JSON 必需汇总字段；④ 既有测试文件 SHA256 完整性检查（同时允许新增合法独立测试文件）；⑤ API fetch、测试子进程、后台服务启动的合理超时与清理；⑥ 补充旧请求延迟失败、取消后不得出现 error-state 或覆盖新结果的测试；⑦ 不得通过放宽断言或降低验收标准使测试通过 |
| 其他要求 | 在独立临时 workspace 构建第二种正确实现（后端不同统计方法、前端请求序号校验）并证明两种正确实现都通过；在 Node v20.20.2 / npm 10.8.2 干净 clone 复现全部 9 步（含真实浏览器前后端联动）；修正 TASK.md/README.md 不可执行命令；更新 VERIFICATION.md / REVIEW_CHECKLIST.md / verifier/README.md / TRAJECTORY.md；准备平台第一版交付正文；检查来源、授权、隐私与匿名访问性 |

#### R1 整改内容 → 对应证据

| 意见 | 整改 | 证据（文件 / 验证） |
|---|---|---|
| P0-1 / P0-2 20 种组合 + 全字段断言 | `verifier/api.test.mjs` 新增 `NEW all 20 status-project combinations match on the seed dataset`（种子库）与 `NEW synthetic dataset: all 20 combinations are computed from data`（合成库）：每种组合断言 total、items 数量、完整有序 ID 集合、排序、筛选条件、`pageSize=2/3` 分页边界与越界空页 | `verifier/README.md` 用例 12/15/16；`VERIFICATION.md` 第 3/5 节（NEW 0/14 → 14/14） |
| P0-3 非均匀合成数据 | `verifier/run.mjs` 新增 `SYNTH_MATRIX` / `syntheticTasks()` / `buildSyntheticDb()`：26 条、id 101..126，状态/项目计数 0..3 不等，`createdAt` 打乱且有并列（覆盖 id DESC tiebreak）；`run.mjs` 启动第二个后端（`BASE_URL_SYNTH`），workspace 种子不动 | `verifier/run.mjs`；`verifier/README.md` §「非均匀合成数据」；`VERIFICATION.md` 第 3/5 节 |
| P0-4 保留 60 条种子与缺陷 | `workspace/` 的 `db.js` / `tasksRepo.js` / `App.tsx` / `api.ts` 基线内容零改动；`manifest.integrity.sha256` 保护两个既有测试文件 | `git diff` 基线提交 `f6b167b` 以来 `workspace/` 无改动；`REVIEW_CHECKLIST.md` 0.3 哈希核对 |
| P0-5 变异测试 | `verifier/selftest.mjs --integration` 新增：硬编码 total（精确匹配种子统计）、单个组合忽略 project、仅后端、仅前端、只修页码不修竞态 —— 均在 solution 模式判 NOT MET | `VERIFICATION.md` 第 7 节；`verifier/README.md` 第 8–14 项 |
| P1-1 TAP 汇总字段缺失 | `verifier/lib.mjs` `evaluate()` 要求 6 个字段（tests/pass/fail/cancelled/skipped/todo）全部为数字，缺一即判 NOT MET | 新增单测 `TAP summary missing a required field (todo) -> verdict false`、`TAP summary empty -> verdict false` |
| P1-2 TypeError 误判 | `classifyUiFailure()` 先识别运行时错误行（TypeError/ReferenceError/RangeError/SyntaxError/URIError/EvalError/DOMException/Error），再识别 AssertionError 与 expect 文本 | 新增单测 `TypeError quoting a matcher is NOT an assertion`、`TypeError containing "expected ... to" is NOT an assertion`、`ReferenceError is other`、`Error (timeout) is other` |
| P1-3 Vitest JSON 汇总 | `vitestSummaryFromJson()` 逐字段校验并输出 `missing`；`evaluate()` 与 `runUnitSuite` 对缺失字段判 NOT MET | 单测 `vitestSummaryFromJson: missing fields are recorded (not defaulted)`、`vitest JSON summary reports missing required fields -> verdict false` |
| P1-4 SHA256 完整性 | `verifier/manifest.json` → `integrity.sha256`（`backend/test/api.test.js`、`frontend/src/App.test.tsx`）；`run.mjs` `checkIntegrity()` 不符即 `infra` 原因；新增测试文件仍允许 | `--integration` 第 5 项 `shipped unit test file modified (sha256 integrity) -> NOT MET` |
| P1-5 超时与清理 | `run()` 默认 300s 超时（API 套件 240s、UI 套件 300s、单元测试 300s）；后端等待 60s 上限；`stopServer()` SIGTERM→3s→SIGKILL；临时目录清理；`api.test.mjs` 请求 `AbortSignal.timeout(15000)` | `verifier/run.mjs`、`verifier/api.test.mjs`；`VERIFICATION.md` 第 3/5 节输出 |
| P1-6 迟到失败 / abort 不出错 | 新增 `UI-NEW stale request failing late does not show error state`：旧请求延迟 reject 后不得出现 `error-state`、总数与列表不变；切换瞬间的 abort 也不得展示为错误 | `verifier/ui/verifier.spec.tsx` 第 10 条；`VERIFICATION.md` 第 3/5 节 |
| P1-7 不放宽断言 | 原有断言与阈值未放宽（p95 500ms、组合期望等均同前或更严格） | 见 `verifier/api.test.mjs`、`verifier/ui/verifier.spec.tsx` |
| 第二种正确实现 | `alternatives/`（`apply-alt.mjs` + `files/`）：后端窗口函数 `COUNT(*) OVER ()` 统计 total；前端 `requestSeq` 请求序号丢弃过期响应/错误（`api.ts` 不改）；不写入 workspace | `--integration` 第 18 项；`VERIFICATION.md` 第 8 节 |
| 完整环境复现 | 干净 clone 按 9 步复现（含参考解状态 `vite build` 与**真实浏览器**：Express + Vite + headless Edge/Chrome 导出渲染后 DOM） | `VERIFICATION.md` 第 1–10 节 |
| 交付证据收口 | 修正 `TASK.md`/`README.md` 中不可执行命令；更新 `verifier/README.md`、`REVIEW_CHECKLIST.md`、`VERIFICATION.md`；五项验收标准证据（`README.md`「验收标准对照」）；匿名访问性检查；平台第一版交付正文草稿（`deliveries/_platform_records_19429/delivery_text_v1_draft.md`，**未提交平台**） | `VERIFICATION.md` 第 11 节；交付正文草稿 |

#### R1 整改后的验证结果（干净 clone，Node v20.20.2 / npm 10.8.2）

- baseline：`REG 13/13 | NEW 0/14（全 <assertion>）| UNIT 5/5 | total 32`，`runners: api=1 ui=1`，退出码 0；
- solution（参考解）：`32/32`，`runners: api=0 ui=0`，退出码 0；
- 第二套正确实现（`alternatives/`）：`32/32`，`runners: api=0 ui=0`，退出码 0；
- `selftest.mjs`：42 条判定逻辑单测全 OK；`selftest.mjs --integration`：42 条单测 + 18 项注入/变异/替代实现验收全 OK（含 5 项新增变异全部 NOT MET）—— 注：18 项为 **R1 轮当时**的数量，R3 起为 20 项（见下节）；
- 真实浏览器联动：headless 浏览器渲染 Vite 页面（经 `/api` 代理到 Express）输出 `共 60 条`、`第 1 / 6 页`、`task-item-60`、`导出报表 #60`（见 `VERIFICATION.md` 第 6 节）。

### 第 2 轮外部审查（R2）→ R3 最终收口

| 项 | 内容 |
|---|---|
| 审查基线 | `7c6b10322648171c59262b8842238cfc3cf4d90b` |
| 审查结论 | R1 两项核心 P0 已通过独立复测，技术**有条件通过**；本轮（R3）仅执行交付前最后一次小范围修复与证据收口 |
| R3 整改要求（代码） | ① 现有 API 分页相关测试补充 `page` / `pageSize` 回显与请求参数一致的断言，覆盖非默认分页参数；② 新增「pageSize 固定回显 10」变异测试；③ 修正 verifier UI 临时目录管理：不覆盖候选文件、不递归删除候选目录、只清理本次运行创建的文件/独占目录、路径冲突明确报错；④ 收紧关键集成变异测试判定：校验目标用例实际失败（而非仅输出包含名称）、区分功能错误与基础设施错误、组合筛选变异改用 R1 实际漏检的 `todo + delta` 场景；保持初始 workspace、参考解、第二套正确实现与业务契约不变 |
| R3 整改要求（验证 / 复核 / 交付） | 干净 clone 用 Node v20.20.2 / npm 10.8.2 完成 npm ci、baseline、solution、替代实现、完整 selftest+集成变异、前端构建、恢复与清洁核验；整理负责人最小人工复核步骤并保留真实浏览器操作记录（区分负责人亲自执行与 Agent 自动化，未执行项不得填通过）；整理平台 v1 交付正文（需求匹配 / 内容完整 / 实施可行 / 验收标准 / 验证与证据），校验所有链接匿名可访问；查询订单状态与交付权限，只准备不提交 |

#### R2/R3 整改内容 → 对应证据

| 意见 | 整改 | 证据 |
|---|---|---|
| 分页回显断言 | `verifier/api.test.mjs`：`REG pagination walks…`、`NEW all 20…`、`NEW filtered pagination…`、`NEW out-of-range…`、`NEW synthetic dataset…`（两条）补充 `page` / `pageSize` 回显断言（`pageSize=50/7/3/2`、`page=2/99` 等非默认/越界参数） | `VERIFICATION.md` §3/§5；提交 `a2ebb2e` |
| pageSize 固定回显 10 变异 | `selftest --integration` 第 10 项：`res.json({ ...listTasks(...), pageSize: 10 })` → 「20 种组合」用例的 pageSize 回显断言失败（目标用例以 `<assertion>` 失败，无 `infra:` 原因） | `VERIFICATION.md` §7 第 10 项 |
| UI 临时目录管理 | `verifier/run.mjs runUiSuite()`：每次运行用 `mkdirSync(src/__verifier_<pid>-<ts>-<rand>__, { recursive: false })` 独占创建暂存目录；已存在则报 `UI suite staging path conflict`（infra，判 NOT MET）；结束时只 `rmSync(stagedSpec)` + 非递归 `rmdirSync(stagingDir)`；新增 selftest 第 19 项验证候选 `src/__verifier__/candidate_notes.txt` 原样保留且无残留暂存目录 | `verifier/run.mjs`；`VERIFICATION.md` §3（`staged in src/__verifier_…__`）、§7 第 19 项 |
| 变异判定收紧 | `selftest.mjs` 新增 `parseVerifierRun()` / `failedWithAssertion()` / `infraReasonsOf()`：功能性变异要求**目标用例实际以 `<assertion>` 失败**且 reasons 无 `infra:`；基础设施类注入（启动崩溃、SHA256 完整性）要求对应 `infra:` 原因；异常退出注入要求「进程级 reason（runner exit code）+ 清单不符，且无任何 `<assertion>` 失败」；回归变异改为 `/api/health` 返回 `down`（只打 `REG health endpoint`，不连带既有单元测试） | `VERIFICATION.md` §7 |
| 组合筛选变异改 todo + delta | `selftest.mjs`：`if (status === 'todo' && project === 'delta') project = null;` → 「20 种组合」用例断言失败（第 9 项） | `VERIFICATION.md` §7 第 9 项 |
| 最终完整验证 | 干净 clone `e93d62d`：npm ci → 既有单测 → baseline 32 → apply → solution 32 → 前端构建 → selftest 42+20=62 → 替代实现 32 → 恢复干净 | `VERIFICATION.md` §0–§10 |
| 人工复核 | 新增 `MANUAL_REVIEW.md`：最小人工步骤（翻页 → 切状态筛选 → 切项目（todo + Delta 组合）→ 重置 → 快速连续切换）+ 复核记录表（**2026-12-28 负责人本人完成并确认「通过」**）+【B】Agent 自动化无头 Chrome（puppeteer-core）10 步 DOM 记录（明确标注非人工复核） | `MANUAL_REVIEW.md` |
| 平台 v1 交付正文 | `deliveries/_platform_records_19429/delivery_text_v1.md`：需求匹配 / 内容完整 / 实施可行 / 验收标准 / 验证与证据五段，逐条覆盖客户五项验收标准（文件 + 完整 commit + 命令 + 结果 + 授权 + 复核情况）；全部链接匿名访问校验通过 | 交付正文（仓库外，本地记录） |
| 订单状态 | 只读查询 `GET /api/v1/problems/19429`：`status=in_progress`、`assigned_to_me=true`、`latest_delivery_status=null`、`delivery_channel=platform_only`、`escrow_status=funded` → 尚未交付，**具备提交条件**；本轮**未提交**（待项目负责人确认） | 2026-12-28 查询输出 |

#### R3 最终验证结果（干净 clone，Node v20.20.2 / npm 10.8.2，commit `e93d62d`）

- baseline：`REG 13/13 | NEW 0/14（全 <assertion>）| UNIT 5/5 | total 32`，`runners: api=1 ui=1`，exit 0；
- solution（参考解）：`32/32`，`runners: api=0 ui=0`，`[PERF] p95_ms=0.79`，exit 0；
- 第二套正确实现（`alternatives/`，独立临时 clone）：`32/32`，`runners: api=0 ui=0`，`[PERF] p95_ms=0.88`，exit 0；
- `selftest.mjs`：42 条判定逻辑单测全 OK；`selftest.mjs --integration`：42 条单测 + 20 项注入/变异/替代实现验收 = **62 项**全 `[OK]`，exit 0；
- 参考解状态前端构建：`vite build` 成功（built in 361ms）；
- 恢复：`git checkout -- workspace` → `git status` 干净；HEAD `e93d62d`。

> 冻结原则（R3 指令）：以上通过后即冻结代码，停止主动增加功能和测试。后续仅做交付（需项目负责人确认）。
