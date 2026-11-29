import { cp, mkdir, readFile, readdir, rename, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WS_MUSIC_NAMES, WS_SFX_NAMES, WS_STING_NAMES } from '../apps/workshop/audio/manifest';
import { workshopName, workshopNameHtml } from '../shared/brand';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'dist-store');
const publicDir = path.join(root, 'public');

/** Keep only public files reachable by Workshop's runtime manifests. */
export function filterStoreAssetPaths(paths: readonly string[]): string[] {
  return paths.map((p) => p.replaceAll('\\', '/').replace(/^\.\//, ''))
    .filter((p) => !p.startsWith('/') && !p.split('/').includes('..'))
    .filter((p) => p.startsWith('audio/workshop/') || p.startsWith('art/workshop/'))
    .sort();
}

/** Returns true if any blocked legacy profile name occurs in output text. */
export function containsLegacyProfileName(contents: string, names: readonly string[]): boolean {
  return names.some((name) => name.length > 0 && contents.includes(name));
}

/** Find literal public asset URLs in runtime source that are outside the store asset allowlist. */
export function findMissingPublicReferences(contents: string, publicRoots: readonly string[], builtPaths: ReadonlySet<string>, fromFile = ''): string[] {
  const roots = publicRoots.map((root) => root.replaceAll('\\', '/').replace(/^\.\//, '').replace(/\/$/, ''));
  const refs = [...contents.matchAll(/["'`]((?:\.\.\/|\.\/|\/)?[A-Za-z0-9_.-]+\/[^"'`$?#]*)["'`]/g)]
    .map((m) => m[1]).filter((ref) => /\.(?:png|jpe?g|webp|svg|ogg|mp3|json|webmanifest|wav|mp4)$/i.test(ref) || /\/$/.test(ref));
  const missing = new Set<string>();
  for (const ref of refs) {
    const candidates = (ref.startsWith('/')
      ? [path.posix.normalize(ref.slice(1))]
      : [path.posix.normalize(ref), path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), ref))])
      .map((candidate) => candidate.replace(/\/$/, ''));
    let matchedPublicRef = false;
    let found = false;
    for (const normalized of new Set(candidates)) {
      if (normalized === '..' || normalized.startsWith('../')) continue;
      const first = normalized.split('/')[0];
      if (!roots.includes(first)) continue;
      matchedPublicRef = true;
      if (normalized === '.' || normalized === first || normalized === 'audio/workshop' || normalized === 'art/workshop') {
        found = true;
        continue;
      }
      if (builtPaths.has(normalized)) found = true;
      else missing.add(normalized);
    }
    if (!found && !matchedPublicRef && ref.split('/').includes('..')) missing.add('[unsafe traversal]');
  }
  return [...missing].sort();
}

async function filesBelow(dir: string, relative = ''): Promise<string[]> {
  const entries = await readdir(path.join(dir, relative), { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const child = path.posix.join(relative.replaceAll('\\', '/'), entry.name);
    if (entry.isDirectory()) files.push(...await filesBelow(dir, child));
    else if (entry.isFile()) files.push(child);
  }
  return files;
}

async function requireFiles(paths: string[], context: string): Promise<void> {
  const missing: string[] = [];
  for (const rel of paths) {
    try { if (!(await stat(path.join(publicDir, rel))).isFile()) missing.push(rel); }
    catch { missing.push(rel); }
  }
  if (missing.length) throw new Error(`Store build is missing ${context} public assets: ${missing.join(', ')}`);
}

export async function runStoreBuildAudit(): Promise<void> {
  // Vite names HTML output after its source file even when the input key is `index`.
  await rename(path.join(output, 'workshop.html'), path.join(output, 'index.html'));

  const audioPath = path.join(publicDir, 'audio/workshop/manifest.json');
  const artPath = path.join(publicDir, 'art/workshop/manifest.json');
  const audio = JSON.parse(await readFile(audioPath, 'utf8')) as { files?: Record<string, { file?: string }> };
  const art = JSON.parse(await readFile(artPath, 'utf8')) as { entries?: Record<string, { file?: string }> };
  const audioKeys = [
    ...WS_MUSIC_NAMES.map((n) => `music:${n}`),
    ...WS_STING_NAMES.map((n) => `sting:${n}`),
    ...WS_SFX_NAMES.map((n) => `sfx:${n}`),
  ];
  const audioFiles = audioKeys.map((key) => {
    const [kind, name] = key.split(':');
    const expected = `${kind}/${name}.ogg`;
    if (audio.files?.[key]?.file !== expected) throw new Error(`Workshop audio manifest path mismatch at audio/workshop/${expected}`);
    return expected;
  });
  const artFiles = Object.values(art.entries ?? {}).map((entry) => entry.file).filter((p): p is string => Boolean(p));
  if (artFiles.length !== Object.keys(art.entries ?? {}).length) throw new Error('Workshop art manifest contains an empty file reference.');
  if (artFiles.some((file) => file.startsWith('/') || file.split(/[\\/]/).includes('..'))) {
    throw new Error('Workshop art manifest contains an unsafe public asset path.');
  }
  await requireFiles([
    'audio/workshop/manifest.json', ...audioFiles.map((p) => `audio/workshop/${p}`),
    'art/workshop/manifest.json', ...artFiles.map((p) => `art/workshop/${p}`),
  ], 'referenced');

  const publicPaths = filterStoreAssetPaths(await filesBelow(publicDir));
  const publicRoots = (await readdir(publicDir, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name);
  for (const rel of publicPaths) {
    const destination = path.join(output, rel);
    await mkdir(path.dirname(destination), { recursive: true });
    await cp(path.join(publicDir, rel), destination);
  }

  const builtFiles = await filesBelow(output);
  const builtPathSet = new Set(builtFiles.map((p) => p.replaceAll('\\', '/')));
  const requiredStorePaths = [
    'audio/workshop/manifest.json', ...audioFiles.map((p) => `audio/workshop/${p}`),
    'art/workshop/manifest.json', ...artFiles.map((p) => `art/workshop/${p}`),
  ];
  const missingStorePaths = requiredStorePaths.filter((p) => !builtPathSet.has(p));
  if (missingStorePaths.length) throw new Error(`Store output is missing manifest assets: ${missingStorePaths.join(', ')}`);
  if (builtFiles.length === 0 || !builtFiles.includes('index.html')) throw new Error('Store build did not produce its Workshop index.html.');
  const html = await readFile(path.join(output, 'index.html'), 'utf8');
  if (!html.includes(`<title>${workshopNameHtml}</title>`) || /<link[^>]+rel=["'](?:manifest|apple-touch-icon)/i.test(html)) {
    throw new Error(`Store HTML is missing the ${workshopName} title or contains an app manifest link.`);
  }
  if (/(?:sw\.js|sw-register|manifest\.webmanifest|apple-mobile-web-app)/i.test(html)) throw new Error('Store HTML contains a PWA or Apple app reference.');
  if (builtFiles.some((p) => /(?:^|\/)(?:sw\.js|sw-navigation\.js|manifest\.webmanifest)$/i.test(p))) {
    throw new Error('Store build contains a PWA asset.');
  }

  const legacySource = await readFile(path.join(root, 'shared/legacyProfiles.ts'), 'utf8');
  const names = [...legacySource.matchAll(/\[['"][^'"]+['"],\s*['"]([^'"]+)['"]\]/g)].map((m) => m[1]);
  if (!names.length) throw new Error('Unable to read legacy profile names for the Store build guard.');
  let totalBytes = 0;
  for (const rel of builtFiles) {
    const bytes = await readFile(path.join(output, rel));
    totalBytes += bytes.byteLength;
    const text = bytes.toString('utf8');
    const missingRefs = /\.(?:html|js|css|json|txt|svg)$/i.test(rel)
      ? findMissingPublicReferences(text, publicRoots, builtPathSet, rel)
      : [];
    if (missingRefs.length) throw new Error(`Store output ${rel} references missing public assets: ${missingRefs.join(', ')}`);
    if (containsLegacyProfileName(text, names)) {
      throw new Error('Store build contains a prohibited legacy profile name.');
    }
  }
  console.log(`Store build size: ${(totalBytes / (1024 * 1024)).toFixed(2)} MiB (${totalBytes.toLocaleString()} bytes)`);
}

