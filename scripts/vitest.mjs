// Windows: a lower-case drive letter in cwd (e.g. VS Code's "c:\...") makes vitest load two module
// instances ("Cannot read properties of undefined (reading 'config')"). Normalize and re-run.
import { spawnSync } from 'node:child_process';
const cwd = process.cwd().replace(/^[a-z]:/, (d) => d.toUpperCase());
// --configLoader runner: load vite.config.ts in memory instead of writing a bundled copy to
// node_modules/.vite-temp, which is outside a worktree's sandbox when node_modules is a junction.
const args = process.argv.slice(2);
const loader = args.some((a) => a.startsWith('--configLoader')) ? [] : ['--configLoader', 'runner'];
const r = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', ...loader, ...args], { cwd, stdio: 'inherit' });
process.exit(r.status ?? 1);
