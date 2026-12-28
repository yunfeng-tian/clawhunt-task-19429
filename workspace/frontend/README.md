# 迷你任务看板 · 前端（Vite + React 18）

## 运行

```bash
npm ci            # 安装依赖（版本由 package-lock.json 锁定）
npm run dev       # 开发服务器 http://127.0.0.1:5173（/api 代理到 127.0.0.1:3000）
npm run build     # 生产构建
npm test          # 既有单元测试（vitest + jsdom + @testing-library/react）
```

## 目录

```
index.html
vite.config.ts         Vite + vitest 配置（jsdom 环境；server.proxy 把 /api 转发到后端 3000）
src/
  main.tsx             入口（挂载 <App />）
  App.tsx              任务看板：状态/项目筛选、任务列表、分页
  api.ts               buildTasksUrl / fetchTasks（调用 GET /api/tasks）
  App.test.tsx         既有单元测试（2 个用例）
  styles.css
```

## DOM 契约（data-testid，验收脚本依赖）

| testid | 说明 |
|---|---|
| `status-filter` | 状态下拉（`''`、`todo`、`in_progress`、`done`、`blocked`） |
| `project-filter` | 项目下拉（`''`、`alpha`、`bravo`、`charlie`、`delta`、`echo`） |
| `total-count` | 文本 `共 {total} 条` |
| `page-info` | 文本 `第 {page} / {totalPages} 页`，`totalPages = max(1, ceil(total / 10))` |
| `task-list` | 任务列表容器（有数据时渲染） |
| `task-item-<id>` | 单条任务 |
| `prev-page` / `next-page` | 分页按钮 |
| `empty-state` | 空结果提示（`暂无任务`） |
| `error-state` | 请求失败提示 |
