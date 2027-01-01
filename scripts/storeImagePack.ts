import { copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

type SharpFactory = typeof import('sharp');
let sharpFactory: SharpFactory | undefined;
const require = createRequire(import.meta.url);
function sharp(): SharpFactory {
  sharpFactory ??= require('sharp') as SharpFactory;
  return sharpFactory;
}

export interface StoreArtEntry {
  file: string;
  w: number;
  h: number;
  crop?: { x: number; y: number; w: number; h: number };
  compact?: { file: string; w: number; h: number };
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
  cropped: boolean;
  compact?: { file: string; w: number; h: number; bytes: number; codec: 'lossless' | 'quality-90'; encodedPsnrDb: number; psnrDb: number };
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

const CROP_NAMESPACES = ['ws:d:', 'ws:r:', 'ws:faery:lineup:'] as const;
const ROOM_BACKDROP_PREFIX = 'ws:bg:faery-room:';
const COMPACT_W = 768;
const COMPACT_H = 432;
const MIN_COMPACT_PSNR_DB = 28;
const MIN_COMPACT_ENCODED_PSNR_DB = 38;

function cropAllowed(key: string): boolean {
  return CROP_NAMESPACES.some((prefix) => key.startsWith(prefix));
}

async function alphaBounds(input: Buffer, width: number, height: number): Promise<{ x: number; y: number; w: number; h: number } | null> {
  const { data, info } = await sharp()(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let left = width; let top = height; let right = -1; let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * info.channels + 3] === 0) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  return right < left || bottom < top ? null : { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
}

function peakSignalToNoiseDb(original: Buffer, decoded: Buffer): number {
  if (decoded.length !== original.length || original.length === 0) return 0;
  let squaredError = 0;
  for (let i = 0; i < original.length; i += 1) {
    const delta = original[i] - decoded[i];
    squaredError += delta * delta;
  }
  const mse = squaredError / original.length;
  return mse === 0 ? Number.POSITIVE_INFINITY : 10 * Math.log10((255 * 255) / mse);
}

async function resizePsnr(source: Buffer, compact: Buffer): Promise<number> {
  const reconstructed = await sharp()(compact).resize(1024, 576, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer();
  const original = await sharp()(source).removeAlpha().raw().toBuffer();
  return peakSignalToNoiseDb(original, reconstructed);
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
    const sourceMeta = await sharp()(input).metadata();
    if (!sourceMeta.width || !sourceMeta.height) throw new Error(`Could not read dimensions for Workshop art ${key} (${file}).`);
    if (sourceMeta.width !== entry.w || sourceMeta.height !== entry.h) {
      throw new Error(`Workshop art dimensions disagree with manifest for ${key} (${file}): ${sourceMeta.width}x${sourceMeta.height} vs ${entry.w}x${entry.h}.`);
    }
    let outputFile = file;
    let outputBytes = input.byteLength;
    let converted = false;
    let cropped = false;
    let output: Buffer | null = null;

    if (cropAllowed(key) && sourceMeta.hasAlpha) {
      const bounds = await alphaBounds(input, sourceMeta.width, sourceMeta.height);
      if (bounds && (bounds.x !== 0 || bounds.y !== 0 || bounds.w !== entry.w || bounds.h !== entry.h)) {
        const cropPng = await sharp()(input).extract({ left: bounds.x, top: bounds.y, width: bounds.w, height: bounds.h }).png().toBuffer();
        const cropWebp = await sharp()(cropPng).webp({ lossless: true, effort: 6 }).toBuffer();
        const cropOutput = cropWebp.byteLength < cropPng.byteLength ? cropWebp : cropPng;
        if (cropOutput.byteLength < input.byteLength) {
          cropped = true;
          converted = cropOutput === cropWebp;
          outputFile = `${file.slice(0, -4)}-crop.${converted ? 'webp' : 'png'}`;
          output = cropOutput;
          entry.crop = bounds;
        }
      }
    }

    if (!cropped) {
      const webp = await sharp()(input).webp({ lossless: true, effort: 6 }).toBuffer();
      const webpMeta = await sharp()(webp).metadata();
      if (!webpMeta.width || !webpMeta.height) throw new Error(`Could not validate WebP output for Workshop art ${key} (${file}).`);
      if (shouldUseLosslessWebp(input.byteLength, webp.byteLength, sourceMeta, webpMeta)) {
        outputFile = `${file.slice(0, -4)}.webp`;
        output = webp;
        outputBytes = webp.byteLength;
        converted = true;
      }
    }
    if (output) {
      entry.file = outputFile;
      outputBytes = output.byteLength;
      replacedFiles.add(file);
      const outputPath = path.join(storeArtDir, outputFile);
      await mkdir(path.dirname(outputPath), { recursive: true });
      await writeFile(outputPath, output);
      copied.add(outputFile);
    } else if (!copied.has(file)) {
      await mkdir(path.dirname(destinationPath), { recursive: true });
      await copyFile(sourcePath, destinationPath);
      copied.add(file);
    }

    let compact: StoreImageDecision['compact'];
    if (key.startsWith(ROOM_BACKDROP_PREFIX) && entry.w === 1024 && entry.h === 576) {
      const resized = sharp()(input).resize(COMPACT_W, COMPACT_H, { fit: 'fill', kernel: 'lanczos3' });
      const intendedPixels = await resized.clone().removeAlpha().raw().toBuffer();
      const quality90 = await resized.clone().webp({ quality: 90, effort: 6 }).toBuffer();
      const quality90Pixels = await sharp()(quality90).removeAlpha().raw().toBuffer();
      const encodedPsnrDb = peakSignalToNoiseDb(intendedPixels, quality90Pixels);
      const useQuality90 = encodedPsnrDb >= MIN_COMPACT_ENCODED_PSNR_DB;
      const compactBytes = useQuality90 ? quality90 : await resized.clone().webp({ lossless: true, effort: 6 }).toBuffer();
      const compactMeta = await sharp()(compactBytes).metadata();
      if (compactMeta.width !== COMPACT_W || compactMeta.height !== COMPACT_H) {
        throw new Error(`Compact room backdrop has wrong dimensions for ${key}.`);
      }
      const psnrDb = await resizePsnr(input, compactBytes);
      if (psnrDb < MIN_COMPACT_PSNR_DB) throw new Error(`Compact room backdrop visual error exceeds the ${MIN_COMPACT_PSNR_DB} dB PSNR threshold for ${key} (${psnrDb.toFixed(2)} dB).`);
      const compactFile = `${file.slice(0, -4)}-768x432.webp`;
      const compactPath = path.join(storeArtDir, compactFile);
      await mkdir(path.dirname(compactPath), { recursive: true });
      await writeFile(compactPath, compactBytes);
      compact = { file: compactFile, w: COMPACT_W, h: COMPACT_H, bytes: compactBytes.byteLength, codec: useQuality90 ? 'quality-90' : 'lossless', encodedPsnrDb, psnrDb };
      entry.compact = { file: compactFile, w: COMPACT_W, h: COMPACT_H };
    }
    decisions.push({ sourceFile: file, outputFile, sourceBytes: input.byteLength, outputBytes, width: sourceMeta.width, height: sourceMeta.height, converted, cropped, compact });
  }

  // Manifest files that are not direct entry images (for example, metadata sidecars) remain available.
  const sourceFiles = await listFiles(publicArtDir);
  const referenced = new Set(Object.values(manifest.entries).flatMap((entry) => [safeAssetPath(entry.file), ...(entry.compact ? [safeAssetPath(entry.compact.file)] : [])]));
  for (const file of sourceFiles) {
    if (file === 'manifest.json' || referenced.has(file) || copied.has(file) || replacedFiles.has(file)) continue;
    const sourcePath = path.join(publicArtDir, file);
    const destinationPath = path.join(storeArtDir, file);
    await mkdir(path.dirname(destinationPath), { recursive: true });
    await copyFile(sourcePath, destinationPath);
  }
  for (const file of replacedFiles) if (!referenced.has(file)) await rm(path.join(storeArtDir, file), { force: true });
  await writeFile(path.join(storeArtDir, 'manifest.json'), `${JSON.stringify(manifest, null, 1)}\n`, 'utf8');
  await validateStoreArtOutput(storeArtDir, manifest.entries);
  return decisions;
}

/** Confirm packaged dimensions and the fixed 768x432 room-backdrop contract. */
export async function validateStoreArtOutput(storeArtDir: string, entries: Record<string, StoreArtEntry>): Promise<void> {
  for (const [key, entry] of Object.entries(entries)) {
    const image = await sharp()(await readFile(path.join(storeArtDir, safeAssetPath(entry.file)))).metadata();
    const expected = entry.crop ? { width: entry.crop.w, height: entry.crop.h } : { width: entry.w, height: entry.h };
    if (image.width !== expected.width || image.height !== expected.height) {
      throw new Error(`Packaged Workshop image dimensions mismatch for ${key}: expected ${expected.width}x${expected.height}, found ${image.width}x${image.height}.`);
    }
    if (entry.compact) {
      const compact = await sharp()(await readFile(path.join(storeArtDir, safeAssetPath(entry.compact.file)))).metadata();
      if (compact.width !== entry.compact.w || compact.height !== entry.compact.h) throw new Error(`Packaged compact dimensions mismatch for ${key}.`);
      if (key.startsWith(ROOM_BACKDROP_PREFIX) && (compact.width !== COMPACT_W || compact.height !== COMPACT_H)) {
        throw new Error(`Room backdrop ${key} does not have a 768x432 compact variant.`);
      }
    } else if (key.startsWith(ROOM_BACKDROP_PREFIX) && entry.w === 1024 && entry.h === 576) {
      throw new Error(`Full-frame room backdrop ${key} is missing its compact variant.`);
    }
  }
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

