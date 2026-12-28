# 工程师复核清单（verifier 独立设计与复核）

> 用途：供**项目负责人 / 复核工程师**实际打开仓库、运行命令后逐项核对 verifier 与题包，并把结论如实填在文末「复核结论记录」中。
>
> - 本清单只列**可复核的事实与命令**，不预设结论；文末结论区当前为**空白（待实际复核后填写）**，未填写任何人工签名或复核结论。
> - 复核建议在一次性干净 clone 中进行（`git clone https://github.com/yunfeng-tian/clawhunt-task-19429` → `cd` → 用 **Node.js 20 LTS** 执行 `npm ci`）。
> - `verifier/selftest.mjs --integration` 会临时改动并恢复 `workspace/`，因此**只在可丢弃的干净 clone 中运行**。
> - 该 clone 跑的验证记录见 `VERIFICATION.md`。

## 0. 复核环境与前置

```bash
node -v            # 期望 v20.x（本次记录为 v20.20.2；engines: >=20）
npm -v             # 本次记录为 10.8.2
(cd workspace/backend  && npm ci)
(cd workspace/frontend && npm ci)
```

| 编号 | 复核内容 | 如何复核 | 期望 | 结论（待填） |
|---|---|---|---|---|
| 0.1 | 依赖可从干净 clone 安装、版本锁定 | 上面两条 `npm ci` | 退出码 0；无 `EBADENGINE`；`package-lock.json` 存在且未变 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 0.2 | 初始 `workspace/` 干净、缺陷可复现 | `git status --short`；`node verifier/run.mjs --mode baseline --target workspace` | 工作区干净；baseline 退出码 0（REG 13/13 通过、NEW 0/11 断言失败、UNIT 5/5） | ☐ 通过 ☐ 存疑 ☐ 不通过 |

## 1. 功能与回归测试覆盖

对照 `TASK.md` 第 3 节（缺陷 1、缺陷 2）与 `verifier/manifest.json`（29 项 = API 15 + UI 9 + 既有单元测试 5）：

```bash
node verifier/run.mjs --mode baseline --target workspace    # 初始 workspace
node reference-solution/apply.mjs --target workspace
node verifier/run.mjs --mode solution --target workspace    # 参考解
```

| 编号 | 复核内容 | 看什么 | 期望 | 结论（待填） |
|---|---|---|---|---|
| 1.1 | 既有行为回归（REG / UI-REG，共 13 条 = 9 API + 4 UI） | `verifier/manifest.json` 的 `api.reg` / `ui.reg`；baseline 输出 | baseline 下 13 条全 `[PASS]` | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 1.2 | 缺陷修复覆盖（NEW / UI-NEW，共 11 条 = 6 API + 5 UI） | `verifier/README.md` 用例清单逐条对照 `TASK.md` 缺陷 1 / 缺陷 2 | `total` 随筛选重算（状态/项目/组合/跨页/越界页/性能）6 条；页码重置 ×2、筛选后第 1 页展示、竞态 ×2 共 5 条 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 1.3 | baseline / solution 期望 | 两条命令的末尾三行 | baseline：`REG 13/13`、`NEW 0/11`（全 `<assertion>`）、`UNIT 5/5`、`runners: api=1 ui=1`、退出码 0；solution：`29/29`、`runners: api=0 ui=0`、退出码 0 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 1.4 | 用例与 manifest 一一对应 | `verifier/manifest.json` | 名称、分组、数量与 `run.mjs` 打印的 `[PASS]/[FAIL]` 列表一致 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 1.5 | 既有单元测试存在且通过（5 项） | `workspace/backend/test/api.test.js`（4 条）、`workspace/frontend/src/App.test.tsx`（2 条） | baseline/solution 两种模式下 UNIT 5/5 通过 | ☐ 通过 ☐ 存疑 ☐ 不通过 |

## 2. 正确性及边界条件

| 编号 | 复核内容 | 如何复核 | 期望 | 结论（待填） |
|---|---|---|---|---|
| 2.1 | 入参校验（400 / 404） | 阅读 `verifier/api.test.mjs` 的 `REG invalid queries return 400`、`REG unknown task returns 404` | 覆盖：未知 status/project；`page=0/-1/abc/1.5`；`pageSize=0/51/abc`；`pageSize=50` 合法；`/tasks/999999` → 404；`/tasks/abc` → 400；空串筛选值视为未提供 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 2.2 | `total` 随筛选重算（缺陷 1 后端） | `NEW total reflects status filter` / `…project filter` / `…combined filters` | 4 个状态各自的 `total`=15；5 个项目各自的 `total`=12；4 个组合的 `total`=3；期望值由测试内按无筛选列表现算，不写死 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 2.3 | 筛选分页一致性与越界页 | `NEW filtered pagination stays consistent across pages`、`NEW out-of-range filtered page keeps filtered total` | 逐页 `total` 恒为 15；三轮结果无重复、并集 = 期望 id 集；越界页 `items: []` 且 `total` 仍为筛选后总数；`pageSize` 变化不影响 `total` | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 2.4 | 页码重置（缺陷 1 前端） | `UI-NEW changing status filter resets page to 1`、`UI-NEW changing project filter resets page to 1`、`UI-NEW filtered first page is shown after filter change from page 2` | 第 2 页切筛选 → 最后一次请求 `page=1`；假服务器下显示筛选结果第 1 页（`第 1 / 2 页`、`共 15 条`、含 `task-item-60`、不含 `task-item-20`） | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 2.5 | 竞态（缺陷 2 前端） | `UI-NEW stale status response does not overwrite newer result`、`UI-NEW stale project response does not overwrite newer result` | 受控 fetch 让旧请求后返回；最终 DOM 仍是新筛选结果（`共 15 条` / `共 12 条`，无旧结果条目） | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 2.6 | 防写死（受控数据） | 阅读 `verifier/ui/verifier.spec.tsx` 的 `installControlledFetch` / `installAutoFetch` 与 `verifier/api.test.mjs` 的 `allTasks()` | UI 用 mock/假服务器数据，API 用无筛选列表现算期望；写死输出无法通过 | ☐ 通过 ☐ 存疑 ☐ 不通过 |

## 3. 不完整实现的拒绝机制（fail-closed）

| 编号 | 复核内容 | 如何复核 | 期望 | 结论（待填） |
|---|---|---|---|---|
| 3.1 | 缺用例 / 多出 / 重复 / 改名 / skip | `node verifier/selftest.mjs`（判定逻辑单测） | 全部判 NOT MET，并打印具体原因 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 3.2 | 启动 / 解析失败 | 单测 `infrastructure failure …`；或 `--integration` 中的 `backend crashes on start` | 进入 `infra` 原因并判 NOT MET | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 3.3 | 部分实现 | ① 只应用 `patches/backend.patch`（`git apply`）后 `--mode solution`；② 只应用 `patches/frontend.patch` 后 `--mode solution` | ① NEW 全过但 UI-NEW 仍失败 → NOT MET；② 前端修好但 API 侧 6 条 NEW 失败 → NOT MET；复核后 `git checkout -- workspace` | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 3.4 | `--skip-api` / `--skip-ui` 的部分运行 | `node verifier/run.mjs --mode baseline --skip-ui` | 输出 `PARTIAL`，JSON `partial=true`、`verdict=false`，退出码 3 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 3.5 | 提示（不是结论） | 该节 3.1–3.4 均为 verifier 自带自检 + 交付方实测结果，需要复核人**亲自运行**后再确认 | — | — |

## 4. 测试规避和运行异常的识别

| 编号 | 复核内容 | 如何复核 | 期望 | 结论（待填） |
|---|---|---|---|---|
| 4.1 | 「全部 PASS 但进程异常退出」被拒 | `verifier/selftest.mjs --integration` 中的 `printed every PASS then exited abnormally`；或手工：参考解状态 `VERIFIER_SELFTEST_CRASH_AFTER_ALL_PASS=1 node verifier/run.mjs --mode solution --target workspace` | 判 NOT MET | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 4.2 | baseline 失败类型区分 | 阅读 `verifier/lib.mjs` 的 `classifyUiFailure()`、`parseTap()`；单测 `parseTap: failing test classified as assertion`、`baseline: UI-NEW fails with a non-assertion error (TypeError) -> verdict false` | 真实断言失败记 `assertion`；`TypeError` 等记 `other`；连接类记 `infra`；baseline 只接受 `assertion` | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 4.3 | TAP 计划行与汇总一致性 | 单测 `TAP summary pass count mismatch`、`TAP plan line mismatch` | 计划行缺失/不符、汇总与解析结果不符、cancelled/skipped/todo > 0 → NOT MET | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 4.4 | UI 汇总与结果一致 | 单测 `UI vitest summary mismatch -> verdict false`；`run.mjs` 中 `vitestSummaryFromJson()` 的核对 | `total`/`passed`/`failed` 不吻合、有 pending/todo → NOT MET | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 4.5 | 既有单测被删改 | 删除 `workspace/backend/test/api.test.js` 中一条用例，或删掉 `workspace/frontend/src/App.test.tsx` 一条 spec 后跑 baseline | 判 NOT MET（`unit: missing required test` 或前端随附 spec 数量不足 / 退出码非 0）；复核后 `git checkout -- workspace` 恢复 | ☐ 通过 ☐ 存疑 ☐ 不通过 |

## 5. 合法替代实现的兼容性

| 编号 | 复核内容 | 如何复核 | 期望 | 结论（待填） |
|---|---|---|---|---|
| 5.1 | 只走 HTTP 与 DOM 契约 | 阅读 `verifier/api.test.mjs`（仅 `fetch`）与 `verifier/ui/verifier.spec.tsx`（仅 `data-testid` + mock 的 `fetch`） | 不 import 被测源码（UI 只 import `App` 入口）、不查表结构、不断言内部函数名 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 5.2 | 允许解题者新增单元测试 | `selftest.mjs --integration` 的 `accept: solver-added passing unit tests …`；单测 `solver-added passing unit test -> still verdict true` | 新增后端/前端合法单元测试后 `--mode solution` 仍退出码 0；新增测试失败/被跳过 → NOT MET | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 5.3 | 竞态修复方式不唯一 | 阅读 `verifier/ui/verifier.spec.tsx` 的 `installControlledFetch`（响应 `AbortSignal` 与 `settle` 保护） | `AbortController` 或请求序号（丢弃过期响应）两种写法都能通过 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 5.4 | 页码重置方式不唯一 | 阅读 `UI-NEW changing status filter resets page to 1`（取「最后一次请求」断言 page=1） | 在 `onChange` 里重置（一次请求）或在 effect 里重置（可能两次请求）都通过 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 5.5 | 后端实现自由 | 阅读 `NEW total …` 用例 | SQL 补 `WHERE`、子查询、分别 COUNT 等只要 HTTP 契约一致都通过 | ☐ 通过 ☐ 存疑 ☐ 不通过 |

## 6. 性能和交互测试范围

| 编号 | 复核内容 | 如何复核 | 期望 | 结论（待填） |
|---|---|---|---|---|
| 6.1 | 性能护栏 | solution 运行输出中的 `[PERF]` 行；阅读 `verifier/api.test.mjs` 的 `NEW performance: filtered list p95 under 500 ms` | 连发 20 次 `?status=done&project=alpha&pageSize=10`；断言 `p95 < 500ms`；记录实测值 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 6.2 | 交互覆盖 | 阅读 `verifier/ui/verifier.spec.tsx` 9 条用例 | 首次渲染与分页器、状态下拉、项目下拉、翻页按钮、页码重置 ×2、筛选后第 1 页展示、竞态 ×2 | ☐ 通过 ☐ 存疑 ☐ 不通过 |
| 6.3 | 交互判定不依赖内部状态 | 同上 | 断言只读 DOM（`data-testid` / 文本）与 mock 到的 `fetch` 请求 URL | ☐ 通过 ☐ 存疑 ☐ 不通过 |

---

## 复核结论记录（当前：待负责人实际复核后填写）

> 以下字段**尚未填写**；任何人工签名、复核日期与结论都必须在复核人实际完成复核后由其本人填写。

| 字段 | 内容 |
|---|---|
| 复核人（项目负责人 / 工程师） | 【待填】 |
| 复核日期 | 【待填】 |
| 复核所用 commit SHA | 【待填】 |
| 运行的命令与退出码（可附） | 【待填】 |
| 结论（通过 / 有条件通过 / 不通过） | 【待填】 |
| 备注 / 需要修复的问题 | 【待填】 |
| 签名（如平台要求） | 【待填】 |

## 参考：本次交付方实测记录（非人工复核结论）

- `VERIFICATION.md`：在一次性干净 clone（Node v20.20.2 / npm 10.8.2）中执行的完整命令、原始输出与退出码：`npm ci` → 既有单测 4/4、2/2 → `--mode baseline` 退出码 0（REG 13/13、NEW 0/11 全 `<assertion>`、UNIT 5/5，`runners: api=1 ui=1`）→ `apply.mjs` → `--mode solution` 退出码 0（29/29，`runners: api=0 ui=0`，`[PERF]` 行）→ `selftest.mjs`（32 条判定逻辑单测）→ `selftest.mjs --integration`（32 条单测 + 9 项故障注入全 `[OK]`）。
- 这些是**交付方的自动化实测**，不等于人工复核结论；人工复核结论请填写在上方表格。
