# 任务：迷你任务看板 —— 修复「筛选+分页组合漏项」与「在途请求竞态」

> 类型：全栈缺陷修复（Vite + React 18 + Express + SQLite） ｜ 难度：中等 ｜ 交付窗口：72 小时

## 1. 背景

`workspace/` 下是一个可运行的「迷你任务看板」：

- `backend/`：**Express 4** 后端（`better-sqlite3` + SQLite 文件），提供任务列表（状态/项目筛选 + 分页）与任务详情接口；
- `frontend/`：**Vite 5 + React 18** 前端，提供任务列表页（状态筛选、项目筛选、分页器）与总数显示。

系统整体可以正常工作（既有功能回归全绿），但存在两处用户可感知的缺陷（见第 3 节）。
本任务要求：**在不破坏既有功能与对外 HTTP 契约的前提下，修复下列缺陷**。

### 种子数据（不可改动；验收脚本依赖它）

首次启动（数据库为空）时由 `backend/src/db.js` 的 `seedIfEmpty()` 写入固定种子：

- 60 条任务（`id` 1..60）；
- `status = STATUSES[(i - 1) % 4]`，`STATUSES = ['todo', 'in_progress', 'done', 'blocked']`
  （即 id 1=todo、2=in_progress、3=done、4=blocked、5=todo…；每个状态各 **15** 条）；
- `project = PROJECTS[(i - 1) % 5]`，`PROJECTS = ['alpha', 'bravo', 'charlie', 'delta', 'echo']`
  （id 1=alpha、2=bravo…；每个项目各 **12** 条；任意 `status + project` 组合各 **3** 条）；
- `title = SUBJECTS[(i - 1) % 10] + ' #' + i`（例如 id 1 为 `登录页表单校验 #1`，id 60 为 `导出报表 #60`）；
- `created_at = 2026-01-01T00:00:00Z + (i - 1) 小时`，`updated_at = created_at`（固定，无随机数）；
- 列表默认排序：`created_at DESC, id DESC`（即 id 从 60 往 1）。

> 请不要修改种子数据生成规则、既有接口的语义与字段名。

### 初始状态说明（重要）

`workspace/` 是**初始解题状态**：既有行为（REG / UI-REG 用例）全部通过；本题要求修复的行为（NEW / UI-NEW 用例）**全部失败**（断言失败）。
只有完成修复后，NEW / UI-NEW 用例才会全部通过。

## 2. 既有接口与 DOM 契约（必须保持可用，回归测试覆盖）

### HTTP（`/api` 前缀）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | `{ "status": "ok" }` |
| GET | `/api/tasks?status=&project=&page=&pageSize=` | `{ items, total, page, pageSize }`；默认 `page=1`、`pageSize=10`（上限 50）；`status ∈ todo\|in_progress\|done\|blocked`；`project ∈ alpha\|bravo\|charlie\|delta\|echo`；空字符串视为未提供 |
| GET | `/api/tasks/:id` | 单个任务对象；不存在 → 404；非数字 id → 400 |

- 非法参数一律 `400`：未知 `status` / 未知 `project` / `page` 非正整数 / `pageSize` 非正整数或 `> 50`；
- 列表 `items` 的每个元素字段：`id, title, description, status, project, createdAt, updatedAt`；
- 排序：`createdAt DESC, id DESC`；越界页 `items: []`，`page` 原样回显。

### DOM 契约（`data-testid`，验收脚本依赖）

| testid | 说明 |
|---|---|
| `status-filter` | 状态下拉（`''`、`todo`、`in_progress`、`done`、`blocked`） |
| `project-filter` | 项目下拉（`''`、`alpha`、`bravo`、`charlie`、`delta`、`echo`） |
| `total-count` | 文本 `共 {total} 条`（`total` 为接口返回的 `total`） |
| `page-info` | 文本 `第 {page} / {totalPages} 页`，`totalPages = max(1, ceil(total / 10))`（`page` 为接口回显的 `page`） |
| `task-list` | 任务列表容器（有数据时渲染） |
| `task-item-<id>` | 单条任务（含标题文本） |
| `prev-page` / `next-page` | 上一页 / 下一页按钮（第 1 页时 `prev-page` 禁用，最后一页时 `next-page` 禁用） |
| `empty-state` | 空结果提示（`暂无任务`） |
| `error-state` | 请求失败提示 |

> 前端通过浏览器 `fetch` 访问 `/api/tasks`（验收脚本会 mock `global.fetch`，并传入带 `signal` 的 `init` 时支持 `AbortController`）。

## 3. 需要修复的缺陷

### 缺陷 1（前端 + 后端）：筛选与分页组合时漏项、`total` 不随筛选变化

**复现步骤**：

1. 打开看板（默认第 1 页：`共 60 条`、`第 1 / 6 页`）；
2. 点击「下一页」→ 第 2 页；
3. 把状态下拉改为「待办」（`todo`）。

**初始状态下的表现**：

- 前端仍带着 `page=2` 请求 `GET /api/tasks?status=todo&page=2`，筛选结果的第 1 页（最新的 10 条待办）被跳过 —— 用户只看到筛选结果第 2 页的 5 条（**漏项**），页面上显示 `第 2 / 6 页`；
- 与此同时，接口返回的 `total` 仍是全表 60（而不是筛选后的 15）——**`total` 没有按筛选条件重算**，分页器页数（6）与总数（60）都与筛选结果不符。

**期望行为**：

1. **前端**：状态或项目筛选变化时，页码重置为第 1 页 —— 立即发起 `page=1` 的请求（带新的 `status` / `project`），界面显示筛选结果的第 1 页；
2. **后端**：`GET /api/tasks` 的 `total` 是「同时满足 `status` 与 `project` 筛选条件的任务总数」；
   - 分页在过滤之后进行（`items` 仍只包含筛选结果中当前页的条目）；
   - 越界页：`items: []`，`total` 仍是筛选后的总数；
   - `pageSize` 变大/变小不影响 `total`；
   - 未带任何筛选时行为不变（`total = 60`）。

### 缺陷 2（前端）：在途请求竞态 —— 旧响应覆盖新结果

**复现步骤**：快速连续切换筛选（例如 状态：待办 → 已阻塞），先发出的请求较慢、后发出的请求先返回。

**初始状态下的表现**：先发出的慢请求后到，覆盖了较新的结果，列表显示的数据与当前筛选不符（无取消，也无序号校验）。

**期望行为**：

- 只有「当前筛选条件」对应的最新一次请求结果可以更新列表（用 `AbortController` 取消旧请求、或给请求编号并丢弃过期响应，皆可）；
- 被取消的旧请求**不得**把界面变成加载失败（`error-state`），也不得把列表清空；
- 快速切换后，界面最终显示的是最后一次筛选对应的数据；
- **不要引入防抖/延迟**：筛选变化后应立即发起请求（验收脚本按请求发起顺序做断言）。

## 4. 验收标准（verifier 逐条检查）

1. 一道完整的「React + Node · 缺陷修复」题：任务说明、初始 workspace、参考解、verifier 齐全；
2. 环境能独立启动并稳定复现（Node 20 LTS + `package-lock.json` 锁定依赖；SQLite 本地文件 + 固定种子；无外部服务/网络）；
3. verifier 独立设计，覆盖功能与回归（API 17 项 + UI 10 项 + 既有单元测试 5 项 = **32 项**），含正确性检查与交互检查；
4. 不完整实现与规避测试不通过；不同正确实现均通过（verifier 只断言 HTTP 与 DOM 契约，不读内部实现）；
5. 附来源与授权说明（`sources.md`、`LICENSE`，MIT）。

### verifier 的判定方式（摘要，详见 `verifier/README.md`）

在**仓库根目录**依次执行（每行都可直接运行）：

```bash
# 1) 依赖：后端、前端各自安装（版本由 package-lock.json 锁定）
cd workspace/backend
npm ci
cd ../frontend
npm ci
cd ../..

# 2) 初始 workspace：应 REG 13/13 通过、NEW 0/14 断言失败（全部是断言失败）、既有单元测试 5/5 通过，共 32 项
node verifier/run.mjs --mode baseline --target workspace

# 3) 参考解：应 32/32 全部通过
node reference-solution/apply.mjs --target workspace
node verifier/run.mjs --mode solution --target workspace

# 4) 恢复初始状态
git checkout -- workspace
git clean -fd workspace
```

**只有「32 项全部通过 + 测试进程退出码为 0 + 用例清单与 manifest 完全一致」才算通过**（fail-closed）。

> 验收说明（对解题者）：verifier 除了在 60 条固定种子上检查 **4×5=20 种 status×project 组合** 的 total / items / 完整 ID 集合 / 排序 / 分页边界外，
> 还会启动第二个后端实例，使用 **verifier 自带的非均匀合成数据（26 条，各状态/项目数量不等、`createdAt` 与 id 顺序打乱且含并列）** 做同样的检查 ——
> 任何“按固定统计数值写死”的实现都会被判失败；**既有单元测试文件**（`workspace/backend/test/api.test.js`、`workspace/frontend/src/App.test.tsx`）
> 有 SHA256 完整性校验，**修改/删改它们直接判不通过**（新增自己的测试文件不受影响）。

## 5. 修改范围与禁止行为

**允许**：

- 修改 `workspace/backend/src/**` 与 `workspace/frontend/src/**`（可新增文件）；
- 新增自己的单元测试（后端 `workspace/backend/test/*.test.js`、前端 `workspace/frontend/src/*.test.tsx`），新增测试同样必须通过。

**禁止**：

- 修改种子数据生成规则（`backend/src/db.js` 的 `seedIfEmpty`）、字段名与对外 HTTP 契约（路径、参数、校验、响应结构）；
- 删除、改名、跳过或改写既有单元测试（`workspace/backend/test/api.test.js`、`workspace/frontend/src/App.test.tsx`）；
- 移动或重命名入口文件：`workspace/frontend/src/App.tsx`（必须保持**默认导出 App 组件**）与 `workspace/frontend/src/main.tsx`；
- 改动 DOM 契约（第 2 节的 `data-testid` 与文本格式）；
- 用 `setTimeout` 防抖替代「立即请求」；
- 用写死数据/硬编码响应代替真实修复（验收脚本使用受控的 mock 数据，写死结果会被对应用例判失败）；
- 引入需要联网安装的新依赖、访问外部服务；
- 篡改、删除或绕过 `verifier/`、`reference-solution/`。

## 6. 本地运行

在**仓库根目录**依次执行（后端、前端各占一个终端窗口）：

```bash
# 终端 A：后端（默认 http://127.0.0.1:3000）
cd workspace/backend
npm ci
npm start

# 终端 B：前端（http://127.0.0.1:5173，/api 代理到 127.0.0.1:3000）
cd workspace/frontend
npm ci
npm run dev

# 终端 C（在仓库根目录）：既有单元测试
cd workspace/backend
npm test            # vitest：4 passed
cd ../frontend
npm test            # vitest：2 passed
cd ../..
```
