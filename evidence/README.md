# 浏览器自动化证据（Agent 自动化，非人工复核）

本目录归档 `MANUAL_REVIEW.md` §3【B】实际使用的驱动脚本与脱敏后的原始结果，供匿名取回核对；对应 `VERIFICATION.md` 的最终验证 commit `e93d62d`。

| 文件 | 内容 |
|---|---|
| `review_browser.mjs` | 无头 Chrome（`puppeteer-core`）驱动脚本：按 `MANUAL_REVIEW.md` §1 的操作顺序（首页 → 下一页 → 切状态筛选 → 待办第 2 页 → 切项目（todo + Delta 组合）→ 切回全部状态 → 回到组合 → 重置 → 快速连续切换 ×2），每步读取 DOM 的 `total-count` / `page-info` / `task-item-*` / `task-item` 标题 / `error-state` / `empty-state` |
| `review_browser_result.json` | 该脚本在某次运行中输出的原始结果（10 步 + `consoleErrors: []`；已脱敏：只含 `http://127.0.0.1:5173/` 与 DOM 文本，无本机路径、无个人/凭证信息） |

## 产生方式

- 时间：2026-12-28；环境：Windows 11 x64、Node v20.20.2、Chrome（`--headless=new`）、puppeteer-core 23.11.1
- 对象：全新干净 clone（commit `e93d62dca0813de98a86df96bc894b81b5b70396`），已应用参考解（`node reference-solution/apply.mjs --target workspace`）
- 启动：后端 `PORT=3000`（临时 `DB_PATH`）→ 前端 `npx vite --host 127.0.0.1 --port 5173 --strictPort`
- 运行：`node review_browser.mjs <out.json>`（`CHROME_PATH` / `APP_URL` 可用环境变量覆盖；默认 `http://127.0.0.1:5173/`）
- 结束后：停止两个进程（监听为 0），`git checkout -- workspace` 恢复初始状态

## 结果摘要（与 `review_browser_result.json` 一致）

| 步 | total-count | page-info | 条目 id |
|---|---|---|---|
| 1-initial | 共 60 条 | 第 1 / 6 页 | 60,59,58,57,56,55,54,53,52,51 |
| 2-click-next-page | 共 60 条 | 第 2 / 6 页 | 50,49,48,47,46,45,44,43,42,41 |
| 3-status-todo-from-page2 | 共 15 条 | 第 1 / 2 页 | 57,53,49,45,41,37,33,29,25,21 |
| 4-next-page-within-todo | 共 15 条 | 第 2 / 2 页 | 17,13,9,5,1 |
| 5-combo-todo-delta-from-page2 | 共 3 条 | 第 1 / 1 页 | 49,29,9 |
| 6-project-delta-only | 共 12 条 | 第 1 / 2 页 | 59,54,49,44,39,34,29,24,19,14 |
| 7-combo-todo-delta-again | 共 3 条 | 第 1 / 1 页 | 49,29,9 |
| 8-filters-reset | 共 60 条 | 第 1 / 6 页 | 60,59,58,57,56,55,54,53,52,51 |
| 9-rapid-switch-todo-blocked-settled | 共 15 条 | 第 1 / 2 页 | 60,56,52,48,44,40,36,32,28,24 |
| 10-rapid-switch-done-todo-settled | 共 15 条 | 第 1 / 2 页 | 57,53,49,45,41,37,33,29,25,21 |

全部 10 步 `error-state` / `empty-state` 均为 `null`；`consoleErrors` 为 `[]`。

> **性质**：本目录证据由 **Agent 自动化**（脚本驱动无头浏览器）产生，与项目负责人在真实浏览器中的亲自操作相互独立，**不替代** `MANUAL_REVIEW.md` §2 的人工复核记录（该表于 2026-12-28 由负责人本人完成并确认「通过」）。
