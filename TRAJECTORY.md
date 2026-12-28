# 解题轨迹与多轮反馈模板（Trajectory & Revision Log）

> 本文件是题包的第 6 件附属物：为「真实开发场景 · 全栈任务/用户轨迹（缺陷修复）」数据采集提供**可对齐的解题轨迹**与**3 轮反馈记录模板**。
> 第一段是参考解的真实解题轨迹（基于本仓库实际修复过程），第二段是 3 轮反馈/修改记录模板（留空待填）。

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

## 2. 多轮反馈模板（3 轮）

### 第 1 轮反馈（审阅意见 → 处理 → 证据）

| 项 | 内容 |
|---|---|
| 反馈编号 | R1-1 |
| 审阅意见 | （待填：审阅人对缺陷定位/修复方案的疑问或要求） |
| 处理说明 | （待填） |
| 改动文件 | （待填） |
| 验证证据 | （待填：命令 + 原始输出 / 截图说明） |

### 第 2 轮反馈

| 项 | 内容 |
|---|---|
| 反馈编号 | R2-1 |
| 审阅意见 | （待填） |
| 处理说明 | （待填） |
| 改动文件 | （待填） |
| 验证证据 | （待填） |

### 第 3 轮反馈

| 项 | 内容 |
|---|---|
| 反馈编号 | R3-1 |
| 审阅意见 | （待填） |
| 处理说明 | （待填） |
| 改动文件 | （待填） |
| 验证证据 | （待填） |

> 填写约束：每轮反馈需给出**可复现的命令与原始输出**（不要写「预期输出」），并注明环境（Node 20.20.2 / npm 10.8.2 / Windows 11 x64）。
