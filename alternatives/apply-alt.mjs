#!/usr/bin/env node
/**
 * Apply the SECOND (alternative) correct implementation to a workspace COPY.
 *
 *   node alternatives/apply-alt.mjs --target <copy-of-workspace>
 *
 * The alternative implementation differs from reference-solution/ on purpose:
 *   - backend  tasksRepo.js : `total` from a window function COUNT(*) OVER () (no second COUNT query);
 *   - frontend App.tsx      : race handled with a request sequence number (api.ts stays untouched).
 *
 * Never apply this to the initial workspace of this repository — use a disposable copy/clone:
 *
 *   git clone <repo> /tmp/alt && cd /tmp/alt
 *   (cd workspace/backend  && npm ci) ; (cd workspace/frontend && npm ci)
 *   node alternatives/apply-alt.mjs --target workspace
 *   node verifier/run.mjs --mode solution --target workspace      # expected: 32/32, VERDICT: OK
 */
import { copyFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const i = args.indexOf('--target');
const target = resolve(process.cwd(), i >= 0 && args[i + 1] ? args[i + 1] : join(here, '..', 'workspace'));

if (!existsSync(join(target, 'backend')) || !existsSync(join(target, 'frontend'))) {
  console.error(`target does not look like a workspace (no backend/ + frontend/): ${target}`);
  process.exit(2);
}

const files = [
  [join(here, 'files', 'backend_tasksRepo.js'), join(target, 'backend', 'src', 'tasksRepo.js')],
  [join(here, 'files', 'frontend_App.tsx'), join(target, 'frontend', 'src', 'App.tsx')],
];

for (const [src, dest] of files) {
  copyFileSync(src, dest);
  console.log(`copied ${src} -> ${dest}`);
}
console.log('alternative correct implementation applied to', target);
