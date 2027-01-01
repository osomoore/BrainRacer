import { cp, mkdir, readFile, readdir, rename, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WS_MUSIC_NAMES, WS_SFX_NAMES, WS_STING_NAMES } from '../apps/workshop/audio/manifest';
import { workshopName, workshopNameHtml } from '../shared/brand';
import { packStoreArt, type StoreArtEntry } from './storeImagePack';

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

/** Built files whose contents are text, so string guards can read them. */
export function isTextAsset(rel: string): boolean {
  return /\.(?:html|js|css|json|txt|svg)$/i.test(rel);
}

export interface StoreArtManifestEntry extends StoreArtEntry {
  crop?: { x: number; y: number; w: number; h: number };
  compact?: { file: string; w: number; h: number };
}

/** Validate every asset reference and optional geometry carried by the Workshop art manifest. */
export function storeArtManifestFiles(entries: Record<string, StoreArtManifestEntry>): string[] {
  const files: string[] = [];
  for (const [key, entry] of Object.entries(entries)) {
    if (!entry || !Number.isInteger(entry.w) || entry.w <= 0 || !Number.isInteger(entry.h) || entry.h <= 0) {
      throw new Error(`Workshop art manifest has invalid dimensions for ${key}.`);
    }
    const addFile = (file: string, context: string) => {
      if (typeof file !== 'string' || !file || file.startsWith('/') || file.split(/[\\/]/).some((part) => part === '..' || part === '.')) {
        throw new Error(`Workshop art manifest contains an unsafe ${context} path for ${key}.`);
      }
      files.push(file);
    };
    addFile(entry.file, 'public asset');
    if (entry.crop) {
      const { x, y, w, h } = entry.crop;
      if (![x, y, w, h].every(Number.isInteger) || x < 0 || y < 0 || w <= 0 || h <= 0 || x + w > entry.w || y + h > entry.h) {
        throw new Error(`Workshop art manifest has an out-of-bounds crop for ${key}.`);
      }
    }
    if (entry.compact) {
      const { file, w, h } = entry.compact;
      addFile(file, 'compact public asset');
      if (!Number.isInteger(w) || w <= 0 || !Number.isInteger(h) || h <= 0 || w > entry.w || h > entry.h) {
        throw new Error(`Workshop art manifest has invalid compact dimensions for ${key}.`);
      }
    }
  }
  return [...new Set(files)];
}

/**
 * Returns true if the legacy profile table reached the output: a quoted id next to its quoted name,
 * which is how `LEGACY_FAMILY` compiles. A bare name is not enough, because the names are ordinary
 * words that legitimately occur in question content ("Cain and Abel", the judge Gideon).
 */
export function containsLegacyProfileName(contents: string, pairs: readonly (readonly [id: string, name: string])[]): boolean {
  return pairs.some(([id, name]) => id.length > 0 && name.length > 0
    && new RegExp(`['"\`]${escapeRegExp(id)}['"\`]\\s*,\\s*['"\`]${escapeRegExp(name)}['"\`]`).test(contents));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Find literal public asset URLs in runtime source that are outside the store asset allowlist. */
export function findMissingPublicReferences(contents: string, publicRoots: readonly string[], builtPaths: ReadonlySet<string>, fromFile = ''): string[] {
  const roots = publicRoots.map((root) => root.replaceAll('\\', '/').replace(/^\.\//, '').replace(/\/$/, ''));
  // Every directory that exists in the built output, so a runtime path prefix ("art/workshop/birthdays/")
  // counts as shipped while a prefix for a tree we do not ship still fails.
  const builtDirs = new Set<string>();
  for (const built of builtPaths) {
    const segments = built.split('/');
    for (let i = 1; i < segments.length; i += 1) builtDirs.add(segments.slice(0, i).join('/'));
  }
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
      if (normalized === '.' || normalized === first) {
        found = true;
        continue;
      }
      if (builtPaths.has(normalized)) found = true;
      else if (/\/$/.test(ref) && builtDirs.has(normalized)) found = true;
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
  const audio = JSON.parse(await readFile(audioPath, 'utf8')) as { files?: Record<string, { file?: string }> };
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
  const publicPaths = filterStoreAssetPaths(await filesBelow(publicDir));
  const publicRoots = (await readdir(publicDir, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name);
  for (const rel of publicPaths.filter((file) => !file.startsWith('art/workshop/'))) {
    const destination = path.join(output, rel);
    await mkdir(path.dirname(destination), { recursive: true });
    await cp(path.join(publicDir, rel), destination);
  }

  const imageDecisions = await packStoreArt(path.join(publicDir, 'art/workshop'), path.join(output, 'art/workshop'));
  const art = JSON.parse(await readFile(path.join(output, 'art/workshop/manifest.json'), 'utf8')) as { entries?: Record<string, StoreArtManifestEntry> };
  const artFiles = storeArtManifestFiles(art.entries ?? {});
  await requireFiles([
    'audio/workshop/manifest.json', ...audioFiles.map((p) => `audio/workshop/${p}`),
  ], 'referenced');
  const builtFiles = await filesBelow(output);
  const builtPathSet = new Set(builtFiles.map((p) => p.replaceAll('\\', '/')));
  const missingArt = ['art/workshop/manifest.json', ...artFiles.map((p) => `art/workshop/${p}`)]
    .filter((rel) => !builtPathSet.has(rel));
  if (missingArt.length) throw new Error(`Store output is missing art manifest assets: ${missingArt.join(', ')}`);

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
  const pairs = [...legacySource.matchAll(/\[['"]([^'"]+)['"],\s*['"]([^'"]+)['"]\]/g)]
    .map((m) => [m[1], m[2]] as const);
  if (!pairs.length) throw new Error('Unable to read legacy profile names for the Store build guard.');
  let totalBytes = 0;
  for (const rel of builtFiles) {
    const bytes = await readFile(path.join(output, rel));
    totalBytes += bytes.byteLength;
    if (!isTextAsset(rel)) continue;
    const text = bytes.toString('utf8');
    const missingRefs = findMissingPublicReferences(text, publicRoots, builtPathSet, rel);
    if (missingRefs.length) throw new Error(`Store output ${rel} references missing public assets: ${missingRefs.join(', ')}`);
    if (containsLegacyProfileName(text, pairs)) {
      throw new Error('Store build contains a prohibited legacy profile name.');
    }
  }
  const changedImages = imageDecisions.filter((decision) => decision.converted);
  const savedImageBytes = changedImages.reduce((saved, decision) => saved + decision.sourceBytes - decision.outputBytes, 0);
  const compactImages = imageDecisions.flatMap((decision) => decision.compact ? [decision.compact] : []);
  const quality90 = compactImages.filter((image) => image.codec === 'quality-90');
  const losslessCompact = compactImages.filter((image) => image.codec === 'lossless');
  console.log(`Store art: ${changedImages.length}/${imageDecisions.length} PNGs replaced by lossless WebP; saved ${savedImageBytes.toLocaleString()} bytes.`);
  if (compactImages.length) {
    const minimumEncoded = quality90.length ? `${Math.min(...quality90.map((image) => image.encodedPsnrDb)).toFixed(2)} dB` : 'n/a';
    const minimumResize = Math.min(...compactImages.map((image) => image.psnrDb));
    console.log(`Room compact art: ${compactImages.length} 768x432 files (${quality90.length} quality-90, ${losslessCompact.length} lossless fallback), ${compactImages.reduce((sum, image) => sum + image.bytes, 0).toLocaleString()} bytes; min encoded PSNR ${minimumEncoded}, min resize PSNR ${minimumResize.toFixed(2)} dB.`);
  }
  console.log(`Store build size: ${(totalBytes / (1024 * 1024)).toFixed(2)} MiB (${totalBytes.toLocaleString()} bytes)`);
}

