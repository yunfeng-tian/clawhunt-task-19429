# 人工复核（最小步骤与记录）

> 角色：**交付方项目负责人**（姓名不公开）。
>
> - 当前状态：**已完成** —— 负责人本人于 **2026-12-28** 在一次性复核工作区（`deliveries\_manual_review_19429`，clone `f37277e4e1669a06a16d6136e78616bde9423b01`、参考解已应用、后端 3000 / 前端 5173）按第 1 节表 1 完成浏览器操作并确认「通过」；记录见第 2 节。未实际执行的项目不得填通过；本表的填写以负责人本人确认为准。
> - 本文档严格区分两类活动：
>   - 【A】**负责人亲自执行**：按第 1 节最小步骤，本人在浏览器里操作并核对（第 2 节记录，2026-12-28 已执行并确认）；
>   - 【B】**Agent 自动化**（仅供参考，不等同于人工复核）：脚本驱动无头 Chrome 做同样的页面操作（第 3 节，已实际执行）。

## 1. 最小人工复核步骤（负责人亲自执行，约 5 分钟）

环境：Windows 11 x64；Node.js **v20.20.2**；npm 10.8.2（先让 PATH 指向 Node 20，例如 `D:\03-Projects\clawhunt\tools\node20\node-v20.20.2-win-x64`）。
以下在**一次性 clone 目录**执行（复核完可整个删除）。

```powershell
# 0) 干净 clone + 依赖
git clone https://github.com/yunfeng-tian/clawhunt-task-19429.git C:\temp\cl-19429
cd C:\temp\cl-19429
cd workspace\backend
npm ci
cd ..\frontend
npm ci
cd ..\..

# 1) 应用参考解（复核完可用 git checkout -- workspace 恢复初始状态）
node reference-solution\apply.mjs --target workspace

# 2) 终端 A：启动后端（保持运行）
cd workspace\backend
$env:PORT="3000"        # cmd 用户：set PORT=3000
npm start               # http://127.0.0.1:3000/api/health 应返回 {"status":"ok"}

# 3) 终端 B：启动前端（保持运行）
cd workspace\frontend
npm run dev             # 打开 http://127.0.0.1:5173/

# 4) 用浏览器打开 http://127.0.0.1:5173/ ，按表 1 逐项操作并核对
```

> 复核结束后：`git checkout -- workspace`（恢复初始状态）；关闭两个终端窗口。

### 表 1 · 浏览器操作与期望（参考解状态）

| 步 | 操作 | 应看到（`total-count` / `page-info` / 条目 id） |
|---|---|---|
| 1 | 打开首页 | `共 60 条`、`第 1 / 6 页`；首条 `导出报表 #60`，末条 `登录页表单校验 #51` |
| 2 | 点「下一页」 | `第 2 / 6 页`；条目 id 50→41（首条 `导出报表 #50`） |
| 3 | 停在第 2 页，把「状态」选为「待办」 | **页码回到第 1 页**：`共 15 条`、`第 1 / 2 页`；条目 id = 57,53,49,45,41,37,33,29,25,21 |
| 4 | 点「下一页」 | `第 2 / 2 页`；条目 id = 17,13,9,5,1（待办 15 条无漏项） |
| 5 | 停在第 2 页，把「项目」选为「Delta」 | **页码回到第 1 页**：`共 3 条`、`第 1 / 1 页`；条目 id = 49,29,9（标题均为 `任务归档 #…`） |
| 6 | 状态改回「全部状态」（项目保持 Delta） | `共 12 条`、`第 1 / 2 页`；id = 59,54,49,44,39,34,29,24,19,14 |
| 7 | 状态再选「待办」 | `共 3 条`、`第 1 / 1 页`；id = 49,29,9 |
| 8 | 两个筛选都改回「全部…」 | `共 60 条`、`第 1 / 6 页`（与第 1 步一致） |
| 9 | 快速连续切换：状态 待办 → 已阻塞，等约 1 秒 | 最终与最后一次选择一致：`共 15 条`、`第 1 / 2 页`；id = 60,56,52,48,44,40,36,32,28,24；不得出现 `加载失败` |
| 10 | 快速连续切换：已阻塞 → 已完成 → 待办，等约 1 秒 | 最终 `共 15 条`、`第 1 / 2 页`；id = 57,53,49,45,41,37,33,29,25,21；不得出现 `加载失败` |

> 全程页面不应出现 `加载失败` / `暂无任务`；浏览器控制台无报错。

## 2. 复核记录（负责人本人 2026-12-28 执行，结论：通过）

| 项 | 负责人本人操作 | 结果 |
|---|---|---|
| 表 1 步骤 1–2（初始与翻页） | 已执行（负责人本人，浏览器） | 与期望一致 |
| 表 1 步骤 3–4（翻页后切换状态筛选） | 已执行（负责人本人，浏览器） | 与期望一致 |
| 表 1 步骤 5–7（组合筛选 todo + Delta 与切换） | 已执行（负责人本人，浏览器） | 与期望一致 |
| 表 1 步骤 8（重置筛选） | 已执行（负责人本人，浏览器） | 与期望一致 |
| 表 1 步骤 9–10（快速连续切换） | 已执行（负责人本人，浏览器） | 与期望一致 |
| 复核人（角色署名） | 交付方项目负责人（姓名不公开） | — |
| 复核日期 | 2026-12-28 | — |
| 复核所用 commit | `f37277e4e1669a06a16d6136e78616bde9423b01`（实际完整验证 commit `e93d62dca0813de98a86df96bc894b81b5b70396`） | — |
| 复核结论（通过 / 不通过 / 备注） | **通过**（验收通过） | — |

> 说明：以上「负责人本人操作」为负责人本人在 `deliveries\_manual_review_19429` 工作区（clone `f37277e4e1669a06a16d6136e78616bde9423b01`、参考解已应用、后端 3000 + 前端 5173）中用浏览器完成表 1 操作后确认的结果（2026-12-28，结论：通过）。
> 第 3 节【B】是 **Agent 自动化**记录（脚本驱动无头浏览器独立产生），不替代本节的人工操作；verifier 的 baseline / solution / selftest 输出同样属于 Agent 自动化测试。

## 3. 【B】Agent 自动化参考记录（无头 Chrome + puppeteer-core，**非人工复核**）

- 时间：2026-12-28（R3 整改轮）；干净 clone（commit `e93d62d`）已应用参考解
- 环境：Node v20.20.2；Chrome（`C:\Program Files\Google\Chrome\Application\chrome.exe`，`--headless=new`）；puppeteer-core 23.11.1
- 命令：`node reference-solution\apply.mjs --target workspace` → 启动 Express（`PORT=3000`，临时 `DB_PATH`）→ 启动 Vite（`--host 127.0.0.1 --port 5173 --strictPort`）→ `node review_browser.mjs`（点击 `next-page`、对两个 `<select>` 派发 `change`，读取 DOM）→ 停进程（监听数 0）→ `git checkout -- workspace`
- 真实输出（读自 DOM；`error-state` / `empty-state` 均为 null；`consoleErrors: []`）：

| 步 | total-count | page-info | 条目 id | error-state |
|---|---|---|---|---|
| 1-initial | 共 60 条 | 第 1 / 6 页 | 60,59,58,57,56,55,54,53,52,51 | null |
| 2-click-next-page | 共 60 条 | 第 2 / 6 页 | 50,49,48,47,46,45,44,43,42,41 | null |
| 3-status-todo-from-page2 | 共 15 条 | 第 1 / 2 页 | 57,53,49,45,41,37,33,29,25,21 | null |
| 4-next-page-within-todo | 共 15 条 | 第 2 / 2 页 | 17,13,9,5,1 | null |
| 5-combo-todo-delta-from-page2 | 共 3 条 | 第 1 / 1 页 | 49,29,9 | null |
| 6-project-delta-only | 共 12 条 | 第 1 / 2 页 | 59,54,49,44,39,34,29,24,19,14 | null |
| 7-combo-todo-delta-again | 共 3 条 | 第 1 / 1 页 | 49,29,9 | null |
| 8-filters-reset | 共 60 条 | 第 1 / 6 页 | 60,59,58,57,56,55,54,53,52,51 | null |
| 9-rapid-switch-todo-blocked-settled | 共 15 条 | 第 1 / 2 页 | 60,56,52,48,44,40,36,32,28,24 | null |
| 10-rapid-switch-done-todo-settled | 共 15 条 | 第 1 / 2 页 | 57,53,49,45,41,37,33,29,25,21 | null |

> **性质说明**：上表是 **Agent 自动化**（脚本驱动无头浏览器）产生的真实结果，与负责人本人在浏览器中的操作相互独立，**不替代第 2 节的人工复核结论**。
> 同样，`verifier/run.mjs` 的 baseline / solution 输出、`verifier/selftest.mjs` 的单测与集成变异都是 Agent 自动化测试。
> 已归档（匿名可取回）：驱动脚本 `evidence/review_browser.mjs`、脱敏后的原始结果 `evidence/review_browser_result.json`、说明 `evidence/README.md`（均在公开仓库同一 commit 下）。
