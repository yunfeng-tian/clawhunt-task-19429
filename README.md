# 迷你任务看板 · 缺陷修复题包（Vite + React 18 + Express + SQLite）

> 一道**完整、可运行、可判分**的「真实开发场景 · 全栈缺陷修复」评测题：
> 初始 workspace（既有功能完好、两处缺陷可稳定复现）+ 任务说明 + 参考解补丁 + 独立 verifier（**32 项检查**：API 17 + UI 10 + 既有单元测试 5，fail-closed）
> + 第二套正确实现（`alternatives/`，用于证明 verifier 不绑定参考解写法）。

## 仓库结构

```
.
├── TASK.md                    任务说明（给解题者看：背景、接口与 DOM 契约、复现步骤、期望行为、禁止行为）
├── README.md                  本文件（题包总览 + 复现命令）
├── VERIFICATION.md            真实运行记录（干净 clone 上的命令、退出码、原始输出、环境版本）
├── REVIEW_CHECKLIST.md        工程师复核清单（供项目负责人实际复核 verifier；结论区待复核人填写）
├── MANUAL_REVIEW.md           人工复核：最小步骤 + 复核记录（2026-12-28 负责人本人完成：通过）+ Agent 自动化浏览器记录
├── evidence/                  浏览器自动化证据（Agent 自动化）：review_browser.mjs + 脱敏结果 review_browser_result.json + README.md
├── TRAJECTORY.md              解题轨迹示例 + 多轮反馈（3 轮）模板 + 外部审查（R1/R2/R3）整改记录
├── sources.md                 来源与授权说明（原创声明、依赖许可证清单）
├── LICENSE                    MIT
├── workspace/                 初始 workspace（解题起点，含两处可稳定复现的缺陷）
│   ├── backend/               Express 4 + better-sqlite3（SQLite）+ 既有单元测试（4 条，SHA256 受保护）
│   └── frontend/              Vite 5 + React 18 + 既有单元测试（2 条，SHA256 受保护）
├── reference-solution/        参考解（unified diff 补丁 + 一键应用脚本 + 说明）
│   ├── README.md
│   ├── apply.mjs
│   └── patches/{backend.patch, frontend.patch}
├── alternatives/              第二套正确实现（仅用于验证 verifier 的兼容性，不写入 workspace）
│   ├── README.md
│   ├── apply-alt.mjs
│   └── files/{backend_tasksRepo.js, frontend_App.tsx}
└── verifier/                  独立验收脚本（黑盒 API + UI + 清单 + 自检）
    ├── README.md
    ├── manifest.json          32 项检查的名称与分组 + 既有测试文件的 SHA256
    ├── lib.mjs                解析与判定逻辑（evaluate / parseTap / parseVitestJson / vitestSummaryFromJson / classifyUiFailure）
    ├── run.mjs                编排器（fail-closed：用例清单 + 子进程退出码/信号/超时 + TAP 计划与汇总 + vitest JSON 汇总 + 完整性校验 + 双后端 + 清理）
    ├── api.test.mjs           API 套件（17 条：9 REG + 8 NEW，node:test，仅 fetch；种子库 + 合成库）
    ├── ui/verifier.spec.tsx   UI 套件（10 条：4 UI-REG + 6 UI-NEW，vitest + jsdom + @testing-library/react）
    ├── selftest.mjs           verifier 自检（42 条判定逻辑单测 + 20 项真实故障注入/变异测试 + 替代实现验收）
    └── package.json
```

## 题目一句话

为既有的「迷你任务看板」（Vite + React 18 前端 + Express 4 / SQLite 后端）修复两类可复现缺陷：
**① 筛选+分页组合时漏项且 `total` 不随筛选重算**（切换筛选后页码未重置为 1 + `GET /api/tasks` 的 `total` 仍是全表 60）；
**② 快速切换筛选时在途请求竞态**（旧响应覆盖新结果，无取消/序号校验）；**不破坏既有功能与对外契约**。

## 环境与版本（验证时使用）

| 项 | 值 |
|---|---|
| 操作系统 | Windows 11 家庭中文版（x64, NT 10.0.26300） |
| Node.js | **v20.20.2**（`package.json` 的 `engines`：`>=20`） |
| npm | 10.8.2 |
| 后端 | Express 4.22.3 / better-sqlite3 11.10.0（SQLite 内置）/ vitest 2.1.9 / supertest 7.3.2 |
| 前端 | React 18.3.1 / Vite 5.4.21 / vitest 2.1.9 + jsdom 25.0.1 / @testing-library/react 16.3.3 |
| 外部服务 | 无（SQLite 本地文件，无数据库服务、无网络依赖） |

> 依赖版本由 `package-lock.json` 锁定；`better-sqlite3@11` 为 Node 20 提供预编译二进制。

## 快速开始（在仓库根目录依次执行）

```bash
# 1) 安装依赖：后端、前端各自安装（版本由 package-lock.json 锁定）
cd workspace/backend
npm ci
cd ../frontend
npm ci
cd ../..

# 2) 既有单元测试（初始 workspace）
cd workspace/backend
npm test            # vitest：4 passed
cd ../frontend
npm test            # vitest：2 passed
npm run build       # vite build 成功
cd ../..

# 3) 启动（后端 3000 + 前端 5173 各占一个终端窗口）
cd workspace/backend  && npm start      # http://127.0.0.1:3000
cd workspace/frontend && npm run dev    # http://127.0.0.1:5173（/api 代理到 3000）
```

## 验收（verifier）

```bash
# 初始 workspace：REG 必须全过，NEW 必须全挂（断言失败）
node verifier/run.mjs --mode baseline --target workspace

# 参考解：把补丁打到 workspace 后，32 项检查（API 17 + UI 10 + 既有单元测试 5）必须全部通过
node reference-solution/apply.mjs --target workspace
node verifier/run.mjs --mode solution --target workspace

# 恢复初始状态（仓库是 git 仓库时）
git checkout -- workspace
git clean -fd workspace

# verifier 自检（42 条判定逻辑单测；--integration 追加 20 项真实故障注入/变异测试 + 替代实现验收，请在干净 clone 中运行）
node verifier/selftest.mjs
node verifier/selftest.mjs --integration
```

`verifier/run.mjs` 的退出码：`0` 完整通过；`1` 完整运行判定不通过；`2` 前置缺失/参数错误；`3` PARTIAL（用了 `--skip-api` / `--skip-ui`，**不算完整验收**）。

实测结果（完整原始输出见 `VERIFICATION.md`）：

| 运行 | API 套件（17 条 = 9 REG + 8 NEW） | UI 套件（10 条 = 4 REG + 6 NEW） | 既有单元测试（5 项） | 退出码 | 判定 |
|---|---|---|---:|---:|---|
| `--mode baseline`（初始 workspace） | REG 9/9 通过；NEW 0/8（全部 `<assertion>`） | UI-REG 4/4 通过；UI-NEW 0/6（全部 `<assertion>`） | 5/5 通过 | 0 | VERDICT: OK（REG 13/13，NEW 0/14，UNIT 5/5；`runners: api=1 ui=1`） |
| `--mode solution`（参考解） | 17/17 通过 | 10/10 通过 | 5/5 通过 | 0 | VERDICT: OK（32/32；`runners: api=0 ui=0`） |
| 第二套正确实现（`alternatives/`，临时 clone） | 17/17 通过 | 10/10 通过 | 5/5 通过 | 0 | VERDICT: OK（32/32；`runners: api=0 ui=0`） |
| `selftest.mjs`（单测） | 42 条判定逻辑单测 | — | — | 0 | selftest: ALL OK (unit only) |
| `selftest.mjs --integration` | 42 条单测 + 20 项故障注入/变异 + 替代实现验收 | — | — | 0 | selftest: ALL OK (unit + integration) |

## 验收标准对照

| 验收标准 | 如何满足 |
|---|---|
| 1. 一道完整的「React + Node · 缺陷修复」题：任务说明、初始 workspace、参考解、verifier 齐全 | `TASK.md`（背景/契约/复现/期望/禁止行为）+ `workspace/`（可运行，既有功能全绿，两处缺陷稳定复现）+ `reference-solution/`（两个补丁 + `apply.mjs`）+ `verifier/`（32 项检查 + manifest + 自检） |
| 2. 环境能独立启动并稳定复现 | Node 20 LTS + `package-lock.json` 锁版本；`npm ci` → `npm start` / `npm run dev`；SQLite 本地文件 + 固定种子（无随机、无时钟依赖）；verifier 每次用随机端口 + 全新临时数据库 |
| 3. verifier 独立设计、覆盖功能与回归、含正确性检查与交互 | API 17 条（9 REG + 8 NEW：**20 种 status×project 组合的 total/items/完整 ID 集/排序/分页边界**、跨页一致性、越界页、**非均匀合成数据**、性能护栏 p95 < 500 ms）；UI 10 条（4 UI-REG + 6 UI-NEW：页码重置 ×2、筛选后第 1 页展示、竞态 ×2、**旧请求延迟失败不得显示 error-state**）；既有单元测试 5 项（后端 4 + 前端 2 spec，防删改 + SHA256） |
| 4. 不完整实现与规避测试不通过；不同正确实现均通过 | 断言只走 HTTP 与 DOM 契约（见 `verifier/README.md`）；`manifest.json` + fail-closed 编排器 + 变异测试证明：硬编码 total、单个组合筛选漏改、只修后端、只修前端、只修页码不修竞态、修改既有测试文件、打印 PASS 后异常退出 —— 全部判 NOT MET；`AbortController` 与请求序号两种写法、COUNT 与窗口函数两种统计均可通过（`alternatives/` 实测）；解题者新增自己的单元测试同样被允许并要求通过 |
| 5. 附来源与授权说明 | `sources.md`（原创声明、合成种子数据、依赖许可证清单）+ `LICENSE`（MIT，覆盖 AI 模型训练与评测并允许改写加工） |

## 参考解与「其它正确实现」

- 参考解只是**一种**实现（后端 `total` 补 `WHERE` 后再 `COUNT(*)`；前端 `AbortController` + 筛选 `onChange` 里 `setPage(1)`）。
- `alternatives/` 是**第二套正确实现**：后端 `total` 用窗口函数 `COUNT(*) OVER ()`；前端用**请求序号**丢弃过期响应（`api.ts` 不改）。
  两者都通过同一份 verifier（见 `VERIFICATION.md` 第 8 节）。
- verifier 不读表结构、不 import 被测源码，所以其它实现（子查询 COUNT、分别 COUNT 等）同样可通过。
- 题目不要求任何样式，只要求 `TASK.md` 第 2 节的 `data-testid` 契约与行为。

## 许可与来源

- 代码、文档、种子数据、合成数据均**原创**；数据均为**合成虚构数据**（无真实数据/隐私/凭证）。
- 仓库整体 **MIT License**（见 `LICENSE`），授权覆盖 AI 模型训练与评测并允许改写加工。
- 第三方仅使用公开 npm 依赖（许可证清单见 `sources.md`）。
