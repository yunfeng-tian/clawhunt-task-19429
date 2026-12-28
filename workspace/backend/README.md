# 迷你任务看板 · 后端（Express + SQLite）

## 运行

```bash
npm ci            # 安装依赖（版本由 package-lock.json 锁定）
npm start         # 启动：http://127.0.0.1:3000 （PORT / DB_PATH 可覆盖）
npm test          # 既有单元测试（vitest + supertest，内存 SQLite）
```

- `PORT`：监听端口，默认 `3000`
- `DB_PATH`：SQLite 文件路径，默认 `data/tasks.db`（首次启动自动建表并写入固定种子 60 条任务）

## 目录

```
src/
  db.js          连接 + 建表 + 固定种子（seedIfEmpty）
  tasksRepo.js   任务查询（listTasks / getTask）
  app.js         Express 路由（/api/health、/api/tasks、/api/tasks/:id）
  server.js      进程入口
test/
  api.test.js    既有单元测试（4 个用例）
```

## 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | `{ "status": "ok" }` |
| GET | `/api/tasks?status=&project=&page=&pageSize=` | `{ items, total, page, pageSize }`；`page` 默认 1，`pageSize` 默认 10（上限 50）；`status` ∈ `todo\|in_progress\|done\|blocked`；`project` ∈ `alpha\|bravo\|charlie\|delta\|echo` |
| GET | `/api/tasks/:id` | 单个任务；不存在 → 404 |
