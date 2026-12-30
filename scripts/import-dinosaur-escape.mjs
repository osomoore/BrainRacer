// Refresh public/dinosaur-escape/ from a Dinosaur Escape checkout:
//   node scripts/import-dinosaur-escape.mjs <path to the Dinosaur Escape checkout>
import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../public/dinosaur-escape', import.meta.url));
const source = process.argv[2] ? resolve(process.argv[2]) : '';
if (!source || !existsSync(join(source, 'vite.config.ts'))) {
  console.error('Usage: node scripts/import-dinosaur-escape.mjs <path to the Dinosaur Escape checkout>');
  process.exit(1);
}

// GAME_HUB gives the title screen its More Games button, which leads back to this launcher.
execSync(`npx vite build --outDir "${out}" --emptyOutDir`, { cwd: source, stdio: 'inherit', env: { ...process.env, GAME_HUB: '../' } });

// Nothing private may be published.
const RULES = [
  ['a source map', /sourceMappingURL=/],
  ['a mail address', /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/],
  ['a path from a PC', /[A-Za-z]:(?:\\|\/)+Users(?:\\|\/)|file:\/\/|\/(?:Users|home)\/[\w.-]+\//i],
];
const problems = [];
const files = readdirSync(out, { recursive: true }).map((name) => join(out, String(name))).filter((path) => statSync(path).isFile());
for (const path of files) {
  const name = relative(out, path);
  if (path.endsWith('.map')) problems.push(`${name}: is a source map`);
  const text = readFileSync(path, 'utf8');
  for (const [what, pattern] of RULES) {
    const hit = pattern.exec(text);
    if (hit) problems.push(`${name}: contains ${what} (${hit[0].slice(0, 80)})`);
  }
}
if (!files.some((path) => relative(out, path) === 'index.html')) problems.push('index.html is missing');

if (problems.length) {
  rmSync(out, { recursive: true, force: true });
  console.error(`Refused the build and removed it:\n  ${problems.join('\n  ')}\nRestore the last good copy with: git restore public/dinosaur-escape`);
  process.exit(1);
}
console.log(`Imported ${files.length} files into public/dinosaur-escape.`);
