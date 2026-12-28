# 第二套正确实现（替代实现，仅用于验证 verifier 不绑定参考解写法）

> **不会写入初始 `workspace/`**。`workspace/` 永远是初始解题状态（含两处缺陷）。
> 本目录只用于证明：**不同的正确实现同样能通过 verifier**。

## 与参考解的区别

| 位置 | 参考解（`reference-solution/patches/`） | 本替代实现（`files/`） |
|---|---|---|
| 后端 `total` | 第二条 `SELECT COUNT(*) ... WHERE ...` 查询 | 在过滤后的查询上加窗口函数 `COUNT(*) OVER ()`，空页时回退一条 `COUNT(*)` 查询 |
| 前端竞态 | `AbortController` + `fetchTasks(query, signal)`（改了 `api.ts`） | **请求序号** `requestSeq`：过期响应/过期错误一律丢弃，**`api.ts` 保持初始状态** |
| 前端页码重置 | 两个筛选 `onChange` 里 `setPage(1)` | 相同行为（也必须修复） |

## 用法（在一次性 clone 中）

```bash
git clone https://github.com/yunfeng-tian/clawhunt-task-19429.git <alt-repo>
cd <alt-repo>

# 依赖
cd workspace/backend  && npm ci && cd ../..
cd workspace/frontend && npm ci && cd ../..

# 应用替代实现（只覆盖 tasksRepo.js 与 App.tsx，api.ts 不动）
node alternatives/apply-alt.mjs --target workspace

# 完整验收：必须 32/32 通过，VERDICT: OK，退出码 0
node verifier/run.mjs --mode solution --target workspace
```

`verifier/selftest.mjs --integration` 里也包含这一项（`accept: alternative correct implementation ...`），会自动在临时 clone 中完成上述验证。
