import { spawnSync } from 'node:child_process';
import { createServer, preview } from 'vite';

const flags = new Set(process.argv.slice(2));
if ([...flags].some(flag => !['--web', '--store', '--built', '--host'].includes(flag))
  || (flags.has('--web') && flags.has('--store'))) {
  console.error('Usage: npm run play -- [--web | --store] [--built] [--host]');
  process.exit(1);
}

const built = flags.has('--built');
const host = flags.has('--host') || 'localhost';
const targets = [
  { name: 'Web', port: 5192, mode: built ? 'production' : 'development', build: 'build' },
  { name: 'Store', port: 5193, mode: 'store', build: 'build:store' },
].filter(({ mode }) => mode === 'store' ? !flags.has('--web') : !flags.has('--store'));

function npmRun(script) {
  // Use npm's JS entry to avoid a wrapper shell on Windows.
  // Falls back to the npm command when started as `node scripts/play.mjs` (no npm_execpath).
  const result = process.env.npm_execpath
    ? spawnSync(process.execPath, [process.env.npm_execpath, 'run', script], { stdio: 'inherit' })
    : spawnSync('npm', ['run', script], { stdio: 'inherit', shell: true });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`npm run ${script} failed.`);
}

const servers = [];
async function stop(exitCode) {
  const results = await Promise.allSettled(servers.map(server => server.close()));
  for (const result of results) {
    if (result.status === 'rejected') console.error(result.reason);
  }
  process.exit(exitCode);
}

process.once('SIGINT', () => void stop(130));

try {
  if (built) {
    for (const target of targets) npmRun(target.build);
  } else if (!flags.has('--store')) {
    npmRun('assets');
  }

  for (const { name, mode, port } of targets) {
    const options = { host, port, strictPort: true };
    const config = { mode, configLoader: 'runner' };
    const server = built ? await preview({ ...config, preview: options })
      : await createServer({ ...config, server: options });
    servers.push(server);
    if (!built) await server.listen();
    console.log(`\n${name} ${built ? 'preview' : 'dev server'}`);
    server.printUrls();
  }
} catch (error) {
  console.error(`Play server: ${error.message}`);
  await stop(1);
}
