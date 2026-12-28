# 来源与授权说明（Sources & License）

## 1. 原创声明

本仓库中的所有内容均为本次任务**原创编写**，不存在第三方源码拷贝：

- `workspace/backend/src/**`、`workspace/frontend/src/**`：原创代码（Express + SQLite 的迷你任务看板后端；Vite + React 18 任务列表前端）；
- `workspace/backend/src/db.js` 中的种子数据：**合成数据**（固定的 60 条虚构任务，标题/描述由固定词表拼接，4 个状态、5 个项目按固定规律循环），不含任何真实生产数据、真实用户数据、个人隐私、凭证或密钥；
- `TASK.md`、`verifier/`、`reference-solution/`、`alternatives/`（第二套正确实现，仅用于验证 verifier 兼容性，不写入 `workspace/`）、`README.md`、`TRAJECTORY.md`、`sources.md`：原创文本与代码；
- `verifier/run.mjs` 生成的**合成数据**（26 条，内存/临时 SQLite 中构建，不写入 `workspace/`）：原创合成数据，无任何真实数据；
- 没有引入任何需要授权的素材（图片、音频、视频、数据集、模型权重等）；本仓库不含任何图片/二进制资源。

## 2. 授权

- 本仓库整体以 **MIT License** 授权（见 `LICENSE`，Copyright (c) 2026 ChengYoung）。
- 授权范围覆盖：**AI 模型训练与评测**，并允许改写、再加工、再分发。

## 3. 依赖（全部为公开 npm 包，版本锁定在 `package-lock.json`）

### 后端（`workspace/backend`）

| 依赖 | 锁定版本 | 许可证 |
|---|---|---|
| express | 4.22.3 | MIT |
| better-sqlite3 | 11.10.0 | MIT |
| supertest（dev） | 7.3.2 | MIT |
| vitest（dev） | 2.1.9 | MIT |

### 前端（`workspace/frontend`）

| 依赖 | 锁定版本 | 许可证 |
|---|---|---|
| react | 18.3.1 | MIT |
| react-dom | 18.3.1 | MIT |
| vite（dev） | 5.4.21 | MIT |
| @vitejs/plugin-react（dev） | 4.7.0 | MIT |
| vitest（dev） | 2.1.9 | MIT |
| jsdom（dev） | 25.0.1 | MIT |
| @testing-library/react（dev） | 16.3.3 | MIT |
| @testing-library/dom（dev） | 10.4.2 | MIT |
| typescript（dev） | 5.9.3 | Apache-2.0 |
| @types/react（dev） | 18.3.33 | MIT |
| @types/react-dom（dev） | 18.3.7 | MIT |

> 说明：上表列出的是直接依赖；传递依赖的许可证随 `package-lock.json` 锁定，均来自公开 npm 注册表（默认镜像 `https://registry.npmmirror.com`）。各包的许可证字段取自其 npm 元数据（`package-lock.json` 内 `license` 字段）。

## 4. 运行环境（验证时使用）

- 操作系统：Windows 11 家庭中文版（x64）
- Node.js：**v20.20.2**（`workspace/backend/package.json` 与 `workspace/frontend/package.json` 的 `engines` 声明为 `>=20`）
- npm：10.8.2
- 数据库：SQLite（better-sqlite3 11.10.0 内置版本），单文件，无需外部数据库服务
- DOM：前端单元测试与 UI 验收套件使用 jsdom（无真实浏览器）

## 5. 合规确认

- 无真实生产数据、无个人隐私、无有效凭证/密钥；
- 不包含任何密码、API Key、Token；仓库中未提交任何 `.env` 或凭据文件；
- 依赖均为公开可获取的开源软件，未修改其源码。
