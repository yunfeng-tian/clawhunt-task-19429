// Agent-automated browser review driver (evidence for MANUAL_REVIEW.md §3 / VERIFICATION.md).
//
// Drives a headless Chrome through the same page operations as MANUAL_REVIEW.md §1
// (next page -> status filter -> project filter -> combo -> reset -> rapid switching)
// and prints/saves the DOM state after each step.
//
// It is *automated evidence only*; it does NOT replace the project owner's own manual review.
//
// Preconditions:
//   - backend: PORT=3000, `npm start` in workspace/backend
//   - frontend: `npx vite --host 127.0.0.1 --port 5173 --strictPort` in workspace/frontend
//   - reference solution applied (`node reference-solution/apply.mjs --target workspace`)
//   - puppeteer-core installed (npm i puppeteer-core), Chrome installed
//
// Usage:
//   set CHROME_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe   (optional; default below)
//   node review_browser.mjs [outFile.json]

import puppeteer from 'puppeteer-core';
import { writeFileSync } from 'node:fs';

const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const URL = process.env.APP_URL || 'http://127.0.0.1:5173/';
const outFile = process.argv[2] ?? 'review_browser_result.json';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu'],
});
const page = await browser.newPage();

const consoleErrors = [];
page.on('pageerror', (e) => consoleErrors.push(String(e)));

await page.goto(URL, { waitUntil: 'networkidle0', timeout: 30000 });
await page.waitForSelector('[data-testid="page-info"]', { timeout: 15000 });
await sleep(300);

async function snapshot(label) {
  await sleep(350);
  const s = await page.evaluate(() => {
    const txt = (id) => document.querySelector(`[data-testid="${id}"]`)?.textContent ?? null;
    const ids = [...document.querySelectorAll('[data-testid^="task-item-"]')].map((e) =>
      e.getAttribute('data-testid').replace('task-item-', ''),
    );
    const titles = [...document.querySelectorAll('.task-title')].map((e) => e.textContent);
    return {
      total: txt('total-count'),
      page: txt('page-info'),
      ids,
      titles,
      error: document.querySelector('[data-testid="error-state"]')?.textContent ?? null,
      empty: document.querySelector('[data-testid="empty-state"]')?.textContent ?? null,
    };
  });
  const row = { step: label, ...s };
  console.log(JSON.stringify(row));
  return row;
}

async function setSelect(testId, value) {
  await page.evaluate(
    (id, val) => {
      const el = document.querySelector(`[data-testid="${id}"]`);
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
      setter.call(el, val);
      el.dispatchEvent(new Event('change', { bubbles: true }));
    },
    testId,
    value,
  );
}

const rows = [];
rows.push(await snapshot('1-initial'));

await page.click('[data-testid="next-page"]');
rows.push(await snapshot('2-click-next-page'));

// page 2 -> change status filter (must reset to page 1)
await setSelect('status-filter', 'todo');
rows.push(await snapshot('3-status-todo-from-page2'));

// page 1 of filtered -> next page -> 第 2 / 2 页
await page.click('[data-testid="next-page"]');
rows.push(await snapshot('4-next-page-within-todo'));

// page 2 of filtered -> add project filter (combo, must reset to page 1)
await setSelect('project-filter', 'delta');
rows.push(await snapshot('5-combo-todo-delta-from-page2'));

// keep project=delta, clear status -> project-only
await setSelect('status-filter', '');
rows.push(await snapshot('6-project-delta-only'));

// back to combo todo + delta
await setSelect('status-filter', 'todo');
rows.push(await snapshot('7-combo-todo-delta-again'));

// reset both filters
await setSelect('status-filter', '');
await setSelect('project-filter', '');
rows.push(await snapshot('8-filters-reset'));

// rapid switching: todo -> blocked, then wait for settle
await setSelect('status-filter', 'todo');
await setSelect('status-filter', 'blocked');
await sleep(900);
rows.push(await snapshot('9-rapid-switch-todo-blocked-settled'));

// rapid switching back: blocked -> done -> todo quickly
await setSelect('status-filter', 'done');
await setSelect('status-filter', 'todo');
await sleep(900);
rows.push(await snapshot('10-rapid-switch-done-todo-settled'));

writeFileSync(outFile, JSON.stringify({ url: URL, consoleErrors, rows }, null, 2), 'utf8');
console.log('consoleErrors=' + JSON.stringify(consoleErrors));
await browser.close();
