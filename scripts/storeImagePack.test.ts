import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterEach, expect, it } from 'vitest';
import { packStoreArt, shouldUseLosslessWebp } from './storeImagePack';

const temporaryDirs: string[] = [];
afterEach(async () => {
  await Promise.all(temporaryDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

it('uses WebP only when the lossless output is smaller and dimension-compatible', () => {
  expect(shouldUseLosslessWebp(100, 80, { width: 10, height: 20 }, { width: 10, height: 20 })).toBe(true);
  expect(shouldUseLosslessWebp(100, 100, { width: 10, height: 20 }, { width: 10, height: 20 })).toBe(false);
  expect(shouldUseLosslessWebp(100, 80, { width: 10, height: 20 }, { width: 9, height: 20 })).toBe(false);
});

it('writes store-only lossless variants, updates the manifest, and keeps dimensions and decoded pixels', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'workshop-store-image-'));
  temporaryDirs.push(root);
  const sourceDir = path.join(root, 'source');
  const outputDir = path.join(root, 'output');
  await mkdir(sourceDir);
  const png = await sharp({ create: { width: 96, height: 72, channels: 4, background: { r: 240, g: 80, b: 20, alpha: 1 } } }).png().toBuffer();
  await writeFile(path.join(sourceDir, 'sprite.png'), png);
  await writeFile(path.join(sourceDir, 'manifest.json'), JSON.stringify({ version: 1, entries: {
    'ws:d:test': { file: 'sprite.png', w: 96, h: 72, specHash: 'fixture' },
  } }));

  const decisions = await packStoreArt(sourceDir, outputDir);
  const manifest = JSON.parse(await readFile(path.join(outputDir, 'manifest.json'), 'utf8')) as { entries: Record<string, { file: string; w: number; h: number }> };
  const decision = decisions[0];
  expect(decision.converted).toBe(true);
  expect(manifest.entries['ws:d:test']).toMatchObject({ file: 'sprite.webp', w: 96, h: 72 });
  expect((await stat(path.join(outputDir, 'sprite.webp'))).size).toBeLessThan(png.byteLength);
  await expect(stat(path.join(outputDir, 'sprite.png'))).rejects.toThrow();
  const [originalPixels, storePixels] = await Promise.all([
    sharp(png).ensureAlpha().raw().toBuffer(),
    sharp(await readFile(path.join(outputDir, 'sprite.webp'))).ensureAlpha().raw().toBuffer(),
  ]);
  expect(storePixels.equals(originalPixels)).toBe(true);
  expect(await stat(path.join(sourceDir, 'sprite.png'))).toBeTruthy();
});
