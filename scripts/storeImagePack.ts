import { copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

export interface StoreArtEntry {
  file: string;
  w: number;
  h: number;
  [key: string]: unknown;
}

export interface StoreArtManifest {
  version: number;
  entries: Record<string, StoreArtEntry>;
  [key: string]: unknown;
}

export interface StoreImageDecision {
  sourceFile: string;
  outputFile: string;
  sourceBytes: number;
  outputBytes: number;
  width: number;
  height: number;
  converted: boolean;
}

/** True only for a byte-saving WebP candidate with the original pixel dimensions. */
export function shouldUseLosslessWebp(sourceBytes: number, webpBytes: number, sourceSize: { width: number; height: number }, webpSize: { width: number; height: number }): boolean {
  return sourceBytes > 0 && webpBytes > 0 && webpBytes < sourceBytes
    && sourceSize.width === webpSize.width && sourceSize.height === webpSize.height;
}

function safeAssetPath(file: string): string {
  const normalized = file.replaceAll('\\', '/');
  if (!normalized || normalized.startsWith('/') || normalized.split('/').some((part) => part === '..' || part === '.')) {
    throw new Error(`Unsafe Workshop art manifest path: ${file}`);
  }
  return normalized;
}

/**
 * Creates deterministic store-only lossless WebP variants. Original PNGs are kept whenever WebP is not
 * smaller or does not preserve dimensions; source public art is never changed.
 */
export async function packStoreArt(publicArtDir: string, storeArtDir: string): Promise<StoreImageDecision[]> {
  const manifestPath = path.join(publicArtDir, 'manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as StoreArtManifest;
  if (manifest.version !== 1 || !manifest.entries || typeof manifest.entries !== 'object') {
    throw new Error('Unsupported Workshop art manifest for store packaging.');
  }
  await mkdir(storeArtDir, { recursive: true });

  const decisions: StoreImageDecision[] = [];
  const copied = new Set<string>();
  const replacedFiles = new Set<string>();
  for (const [key, entry] of Object.entries(manifest.entries)) {
    const file = safeAssetPath(entry.file);
    const sourcePath = path.join(publicArtDir, file);
    const destinationPath = path.join(storeArtDir, file);
    if (!file.toLowerCase().endsWith('.png')) {
      if (!copied.has(file)) {
        await mkdir(path.dirname(destinationPath), { recursive: true });
        await copyFile(sourcePath, destinationPath);
        copied.add(file);
      }
      continue;
    }

    const input = await readFile(sourcePath);
    const sourceMeta = await sharp(input).metadata();
    if (!sourceMeta.width || !sourceMeta.height) throw new Error(`Could not read dimensions for Workshop art ${key} (${file}).`);
    const webp = await sharp(input).webp({ lossless: true, effort: 6 }).toBuffer();
    const webpMeta = await sharp(webp).metadata();
    if (!webpMeta.width || !webpMeta.height) throw new Error(`Could not validate WebP output for Workshop art ${key} (${file}).`);
    const converted = shouldUseLosslessWebp(input.byteLength, webp.byteLength, sourceMeta, webpMeta);
    let outputFile = file;
    let outputBytes = input.byteLength;
    if (converted) {
      outputFile = `${file.slice(0, -4)}.webp`;
      entry.file = outputFile;
      outputBytes = webp.byteLength;
      replacedFiles.add(file);
      const outputPath = path.join(storeArtDir, outputFile);
      await mkdir(path.dirname(outputPath), { recursive: true });
      await writeFile(outputPath, webp);
      await rm(destinationPath, { force: true });
      copied.add(outputFile);
    } else if (!copied.has(file)) {
      await mkdir(path.dirname(destinationPath), { recursive: true });
      await copyFile(sourcePath, destinationPath);
      copied.add(file);
    }
    decisions.push({ sourceFile: file, outputFile, sourceBytes: input.byteLength, outputBytes, width: sourceMeta.width, height: sourceMeta.height, converted });
  }

  // Manifest files that are not direct entry images (for example, metadata sidecars) remain available.
  const sourceFiles = await listFiles(publicArtDir);
  const referenced = new Set(Object.values(manifest.entries).map((entry) => safeAssetPath(entry.file)));
  for (const file of sourceFiles) {
    if (file === 'manifest.json' || referenced.has(file) || copied.has(file) || replacedFiles.has(file)) continue;
    const sourcePath = path.join(publicArtDir, file);
    const destinationPath = path.join(storeArtDir, file);
    await mkdir(path.dirname(destinationPath), { recursive: true });
    await copyFile(sourcePath, destinationPath);
  }
  await writeFile(path.join(storeArtDir, 'manifest.json'), `${JSON.stringify(manifest, null, 1)}\n`, 'utf8');
  return decisions;
}

async function listFiles(dir: string, relative = ''): Promise<string[]> {
  const entries = await readdir(path.join(dir, relative), { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const child = path.posix.join(relative.replaceAll('\\', '/'), entry.name);
    if (entry.isDirectory()) files.push(...await listFiles(dir, child));
    else if (entry.isFile()) files.push(child);
  }
  return files;
}

