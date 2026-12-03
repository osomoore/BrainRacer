#!/usr/bin/env node
// Create an isolated worktree for one agent job, so two agents can never share a checkout.
//
//   node tools/newJobWorktree.mjs <job-id> [--base origin/dev] [--port 52xx]
//
// Refuses if the target already exists or is owned by another job. Always branches from a
// freshly fetched base, so a job can never be specced against a stale tree.
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const git = (...args) => execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8' }).trim();
const die = message => { console.error(`refused: ${message}`); process.exit(1); };

const [, , jobId, ...rest] = process.argv;
if (!jobId || jobId.startsWith('-')) die('usage: node tools/newJobWorktree.mjs <job-id> [--base <ref>] [--port <n>]');
const flag = name => { const i = rest.indexOf(`--${name}`); return i === -1 ? undefined : rest[i + 1]; };
const base = flag('base') ?? 'origin/dev';
const port = flag('port');

const repoRoot = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' })
  .trim().replace(/[\\/]\.git$/, '');
const worktree = resolve(repoRoot, '.worktrees', jobId);
const branch = `pkg/${jobId}`;

if (existsSync(worktree)) die(`${worktree} already exists. Pick another job id, or clean up the finished job first.`);
const branches = git('for-each-ref', '--format=%(refname:short)', 'refs/heads').split('\n');
if (branches.includes(branch)) die(`branch ${branch} already exists. Another job may still own it.`);

git('fetch', 'origin');
const baseSha = git('rev-parse', '--short', base);
git('worktree', 'add', '-b', branch, worktree, base);

// Link, never copy: the junction points at the real node_modules. Deleting a worktree while this
// junction is in place destroys the real one, so removal must always `rmdir` the junction first.
const modules = join(worktree, 'node_modules');
if (!existsSync(modules) && existsSync(join(repoRoot, 'node_modules'))) {
  execFileSync('cmd', ['/c', 'mklink', '/J', modules, join(repoRoot, 'node_modules')], { stdio: 'ignore' });
}

mkdirSync(worktree, { recursive: true });
writeFileSync(join(worktree, '.agent-owner'), JSON.stringify({
  job: jobId, branch, base, baseSha, port: port ? Number(port) : undefined, created: new Date().toISOString(),
}, null, 2) + '\n');

console.log(`worktree  ${worktree}`);
console.log(`branch    ${branch}  (from ${base} @ ${baseSha})`);
if (port) console.log(`port      ${port}`);
console.log(`
Give the agent the absolute path above and tell it: work only there, read .agent-owner first and
stop if it names a different job, commit explicit paths (never 'git add -A'), never 'git stash',
never push or switch branches.

When finished and merged:
  cmd /c rmdir "${join(worktree, 'node_modules')}"
  git worktree remove --force "${worktree}"
  git branch -D ${branch}`);
