# 参考解（最小修复补丁）

> `patches/backend.patch` + `patches/frontend.patch`：相对初始 `workspace/` 的最小 unified diff。
> 参考解只是**一种**正确实现；verifier 只断言 HTTP / DOM 契约，其它正确实现（例如用请求序号而不是 AbortController、用 SQL 重写而不是补 WHERE）同样可以通过。

## 应用

```bash
# 在仓库根目录执行（默认目标 ../workspace）
node reference-solution/apply.mjs

# 或者指定目标目录
node reference-solution/apply.mjs --target workspace

# 恢复初始状态（仓库是 git 仓库时）
git checkout -- workspace && git clean -fd workspace
```

应用后：

```bash
node verifier/run.mjs --mode solution --target workspace   # 期望：29/29 通过，VERDICT: OK
```

## 修复内容

### 缺陷 ①（前端）筛选变化后未重置页码 → 从第 2 页起漏掉匹配项

`workspace/frontend/src/App.tsx`：状态筛选、项目筛选的 `onChange` 只更新筛选值，没有把 `page` 归 1。
当用户停在第 2 页再切换筛选时，请求仍是 `page=2&status=…`，所以筛选结果的第 1 页（前 10 条）被跳过。

**修复**：两个筛选的 `onChange` 里同时 `setPage(1)`。

### 缺陷 ②（后端）`total` 未按筛选条件重算 → 分页器页数与真实结果不符

`workspace/backend/src/tasksRepo.js`：`listTasks()` 里 `items` 用了 `WHERE`（status / project），但 `total` 用的是
`SELECT COUNT(*) FROM tasks`（全表 60 条），没有带上同样的 `whereSql` / 参数。

**修复**：

```js
const total = db
  .prepare(`SELECT COUNT(*) AS c FROM tasks ${whereSql}`)
  .get(...params).c;
```

### 缺陷 ③（前端）在途请求竞态 → 旧响应覆盖新结果

`workspace/frontend/src/App.tsx`：`useEffect` 里 `fetchTasks(...).then(setData)` 没有取消机制，也没有序号校验。
快速切换筛选（或翻页）时，先发出的慢请求如果后返回，会把较新的结果覆盖掉。

**修复**：
- `workspace/frontend/src/api.ts`：`fetchTasks(query, signal?)` 把 `AbortSignal` 传给 `fetch`；
- `workspace/frontend/src/App.tsx`：`useEffect` 创建 `AbortController`，在清理函数里 `abort()` 上一次请求；
  `.catch` 里当信号已中止时不把 `AbortError` 当错误展示。

> 另一种同样正确的修复：给每次请求编号（`const seq = ++seqRef.current`），响应回来时若 `seq !== seqRef.current` 则丢弃。verifier 对两种写法都接受。
