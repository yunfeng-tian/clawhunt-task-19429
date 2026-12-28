# 迷你任务看板 · 缺陷修复题包（Vite + React 18 + Express + SQLite）

> 一道**完整、可运行、可判分**的「真实开发场景 · 全栈缺陷修复」评测题：
> 初始 workspace（既有功能完好、两处缺陷可稳定复现）+ 任务说明 + 参考解补丁 + 独立 verifier（**29 项检查**：API 15 + UI 9 + 既有单元测试 5，fail-closed）。

## 仓库结构

```
.
├── TASK.md                    任务说明（给解题者看：背景、接口与 DOM 契约、复现步骤、期望行为、禁止行为）
├── README.md                  本文件（题包总览 + 复现命令）
├── VERIFICATION.md            真实运行记录（干净 clone 上的命令、退出码、原始输出、环境版本）
├── REVIEW_CHECKLIST.md        工程师复核清单（供项目负责人实际复核 verifier；结论区待复核人填写）
├── TRAJECTORY.md              解题轨迹示例 + 多轮反馈（3 轮）记录模板
├── sources.md                 来源与授权说明（原创声明、依赖许可证清单）
├── LICENSE                    MIT
├── workspace/                 初始 workspace（解题起点）
│   ├── backend/               Express 4 + better-sqlite3（SQLite）+ 既有单元测试
│   └── frontend/              Vite 5 + React 18 + 既有单元测试
├── reference-solution/        参考解（unified diff 补丁 + 一键应用脚本 + 说明）
│   ├── README.md
│   ├── apply.mjs
│   └── patches/{backend.patch, frontend.patch}
└── verifier/                  独立验收脚本（黑盒 API + UI + 清单 + 自检）
    ├── README.md
    ├── manifest.json          29 项检查的名称与分组
    ├── lib.mjs                解析与判定逻辑（evaluate / parseTap / parseVitestJson / vitestSummaryFromJson / classifyUiFailure）
    ├── run.mjs                编排器（fail-closed：用例清单 + 子进程退出码/信号 + TAP 计划与汇总 + vitest JSON 汇总）
    ├── api.test.mjs           API 套件（15 条：9 REG + 6 NEW，node:test，仅 fetch）
    ├── ui/verifier.spec.tsx   UI 套件（9 条：4 UI-REG + 5 UI-NEW，vitest + jsdom + @testing-library/react）
    ├── selftest.mjs           verifier 故障注入自检（32 条单测 + 9 项集成注入）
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
| 后端 | Express 4.21.x / better-sqlite3 11.x（SQLite 内置）/ vitest 2.1.x / supertest 7.x |
| 前端 | React 18.3.x / Vite 5.4.x / vitest 2.1.x + jsdom 25.x / @testing-library/react 16.x |
| 外部服务 | 无（SQLite 本地文件，无数据库服务、无网络依赖） |

> 依赖版本由 `package-lock.json` 锁定；`better-sqlite3@11` 为 Node 20 提供预编译二进制。

## 快速开始（复现）

```bash
# 1) 安装依赖（后端、前端各自安装，版本由 package-lock.json 锁定）
(cd workspace/backend  && npm ci)
(cd workspace/frontend && npm ci)

# 2) 既有测试
(cd workspace/backend  && npm test)        # vitest：4 passed
(cd workspace/frontend && npm test)        # vitest：2 passed

# 3) 启动（后端 3000 + 前端 5173）
(cd workspace/backend  && npm start)
(cd workspace/frontend && npm run dev)

# 4) 构建前端
(cd workspace/frontend && npm run build)
```

## 验收（verifier）

```bash
# 初始 workspace：REG 必须全过，NEW 必须全挂（断言失败）
node verifier/run.mjs --mode baseline --target workspace

# 参考解：把补丁打到 workspace 后，29 项检查（API 15 + UI 9 + 既有单元测试 5）必须全部通过
node reference-solution/apply.mjs --target workspace
node verifier/run.mjs --mode solution --target workspace

# 恢复初始状态（仓库是 git 仓库时）
git checkout -- workspace && git clean -fd workspace

# verifier 自检（32 条判定逻辑单测；--integration 追加 9 项真实故障注入，请在干净 clone 中运行）
node verifier/selftest.mjs
node verifier/selftest.mjs --integration
```

`verifier/run.mjs` 的退出码：`0` 完整通过；`1` 完整运行判定不通过；`2` 前置缺失/参数错误；`3` PARTIAL（用了 `--skip-api` / `--skip-ui`，**不算完整验收**）。

实测结果（完整原始输出见 `VERIFICATION.md`）：

| 运行 | API 套件（15 条 = 9 REG + 6 NEW） | UI 套件（9 条 = 4 REG + 5 NEW） | 既有单元测试（5 项） | 退出码 | 判定 |
|---|---|---|---:|---:|---|
| `--mode baseline`（初始 workspace） | REG 9/9 通过；NEW 0/6（全部 `<assertion>`） | UI-REG 4/4 通过；UI-NEW 0/5（全部 `<assertion>`） | 5/5 通过 | 0 | VERDICT: OK（REG 13/13，NEW 0/11，UNIT 5/5；`runners: api=1 ui=1`） |
| `--mode solution`（参考解） | 15/15 通过 | 9/9 通过 | 5/5 通过 | 0 | VERDICT: OK（29/29；`runners: api=0 ui=0`） |
| `selftest`（单测） | 32 条判定逻辑单测 | — | — | 0 | selftest: ALL OK (unit only) |
| `selftest --integration` | 32 条单测 + 9 项真实故障注入 | — | — | 0 | selftest: ALL OK (unit + integration) |

## 验收标准对照

| 验收标准 | 如何满足 |
|---|---|
| 1. 一道完整的「React + Node · 缺陷修复」题：任务说明、初始 workspace、参考解、verifier 齐全 | `TASK.md`（背景/契约/复现/期望/禁止行为）+ `workspace/`（可运行，既有功能全绿，两处缺陷稳定复现）+ `reference-solution/`（两个补丁 + `apply.mjs`）+ `verifier/`（29 项检查 + manifest + 自检） |
| 2. 环境能独立启动并稳定复现 | Node 20 LTS + `package-lock.json` 锁版本；`npm ci` → `npm start` / `npm run dev`；SQLite 本地文件 + 固定种子（无随机、无时钟依赖）；verifier 每次用随机端口 + 全新临时数据库 |
| 3. verifier 独立设计、覆盖功能与回归、含正确性检查与交互 | API 15 条（9 REG + 6 NEW：过滤总数/组合筛选/跨页一致性/越界页/性能护栏 p95 < 500 ms）；UI 9 条（4 UI-REG + 5 UI-NEW：页码重置 ×2、筛选后第 1 页展示、竞态 ×2）；既有单元测试 5 项（后端 4 + 前端 2 spec，防删改） |
| 4. 不完整实现与规避测试不通过；不同正确实现均通过 | 断言只走 HTTP 与 DOM 契约（见 `verifier/README.md`）；`manifest.json` + fail-closed 编排器保证缺用例/重用例/skip/进程非零退出/汇总不符均判 NOT MET；只修后端或只修前端、只修 `total` 不修竞态都会挂对应用例；`AbortController` 与请求序号两种写法、SQL 补 WHERE 与子查询两种修法均可通过；解题者新增自己的单元测试同样被允许并要求通过 |
| 5. 附来源与授权说明 | `sources.md`（原创声明、合成种子数据、依赖许可证清单）+ `LICENSE`（MIT，覆盖 AI 模型训练与评测并允许改写加工） |

## 参考解与「其它正确实现」

- 参考解只是**一种**实现（后端 `total` 补上 `WHERE`；前端 `AbortController` + 筛选 `onChange` 里 `setPage(1)`）。
- verifier 不读表结构、不 import 被测源码，所以：`total` 用子查询 / 分别 COUNT / 在 service 层过滤等同样通过；竞态用**请求序号**（seq）丢弃过期响应、或用 `AbortController` 取消，都通过。
- 题目不要求任何样式，只要求 `TASK.md` 第 2 节的 `data-testid` 契约与行为。

## 许可与来源

- 代码、文档、种子数据均**原创**；种子数据为**合成虚构数据**（无真实数据/隐私/凭证）。
- 仓库整体 **MIT License**（见 `LICENSE`），授权覆盖 AI 模型训练与评测并允许改写加工。
- 第三方仅使用公开 npm 依赖（许可证清单见 `sources.md`）。
