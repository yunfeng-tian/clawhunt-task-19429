#!/usr/bin/env node
/**
 * Apply the reference-solution patches to a workspace directory.
 *
 *   node reference-solution/apply.mjs [--target ../workspace]
 *
 * The patches are unified diffs rooted at "workspace/...".
 * git is used only as a patch tool. We run it from the target's parent directory and
 * prepend the target's own name with --directory, so the patch lands in
 * <target>/backend and <target>/frontend (this also works when the target is the
 * "workspace" folder of a git repository, where git otherwise resolves patch paths
 * relative to the repository root).
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const i = args.indexOf('--target');
const target = resolve(process.cwd(), i >= 0 && args[i + 1] ? args[i + 1] : join(here, '..', 'workspace'));

const patches = [join(here, 'patches', 'backend.patch'), join(here, 'patches', 'frontend.patch')];

if (!existsSync(target)) {
  console.error(`target workspace not found: ${target}`);
  process.exit(2);
}

const cwd = dirname(target);
const dirArg = `--directory=${basename(target)}`;

for (const patch of patches) {
  const gitArgs = ['apply', '-p2', dirArg, '--ignore-whitespace', patch];
  const check = spawnSync('git', [...gitArgs.slice(0, 2), '--check', ...gitArgs.slice(2)], { cwd, encoding: 'utf8' });
  if (check.status !== 0) {
    console.error(`patch does not apply cleanly: ${patch}\n${check.stderr}`);
    process.exit(1);
  }
  const apply = spawnSync('git', gitArgs, { cwd, encoding: 'utf8' });
  if (apply.status !== 0) {
    console.error(`failed to apply ${patch}\n${apply.stderr}`);
    process.exit(1);
  }
  console.log(`applied ${patch}`);
}
console.log('reference solution applied to', target);
