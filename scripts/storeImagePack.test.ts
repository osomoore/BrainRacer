import { mkdtemp, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { packStoreArt, shouldUseLosslessWebp } from './storeImagePack';

it('uses WebP only when the lossless output is smaller and dimension-compatible', () => {
  expect(shouldUseLosslessWebp(100, 80, { width: 10, height: 20 }, { width: 10, height: 20 })).toBe(true);
  expect(shouldUseLosslessWebp(100, 100, { width: 10, height: 20 }, { width: 10, height: 20 })).toBe(false);
  expect(shouldUseLosslessWebp(100, 80, { width: 10, height: 20 }, { width: 9, height: 20 })).toBe(false);
});

it('writes store-only lossless variants, updates the manifest, and keeps dimensions and decoded pixels', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'workshop-store-image-'));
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

it('crops only approved baked namespaces and reconstructs the exact original pixels at the declared offset', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'workshop-store-crop-'));
  const sourceDir = path.join(root, 'source');
  const outputDir = path.join(root, 'output');
  await mkdir(sourceDir);
  const width = 160; const height = 120;
  const tile = await sharp({ create: { width: 40, height: 30, channels: 4, background: { r: 40, g: 180, b: 220, alpha: 1 } } }).png().toBuffer();
  const png = await sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: tile, left: 37, top: 26 }]).png().toBuffer();
  await writeFile(path.join(sourceDir, 'sprite.png'), png);
  await writeFile(path.join(sourceDir, 'manifest.json'), JSON.stringify({ version: 1, entries: {
    'ws:d:test': { file: 'sprite.png', w: width, h: height, specHash: 'fixture' },
    'wsr:faery:test': { file: 'direct.png', w: width, h: height, specHash: 'fixture' },
  } }));
  await writeFile(path.join(sourceDir, 'direct.png'), png);

  const decisions = await packStoreArt(sourceDir, outputDir);
  const manifest = JSON.parse(await readFile(path.join(outputDir, 'manifest.json'), 'utf8')) as { entries: Record<string, { file: string; w: number; h: number; crop?: { x: number; y: number; w: number; h: number } }> };
  const baked = manifest.entries['ws:d:test'];
  expect(baked).toMatchObject({ w: width, h: height, crop: { x: 37, y: 26, w: 40, h: 30 } });
  expect(decisions.find((decision) => decision.sourceFile === 'sprite.png')).toMatchObject({ cropped: true });
  expect(manifest.entries['wsr:faery:test']).not.toHaveProperty('crop');
  const cropPixels = await sharp(await readFile(path.join(outputDir, baked.file))).ensureAlpha().raw().toBuffer();
  const reconstructed = await sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: cropPixels, raw: { width: baked.crop!.w, height: baked.crop!.h, channels: 4 }, left: baked.crop!.x, top: baked.crop!.y }])
    .ensureAlpha().raw().toBuffer();
  const original = await sharp(png).ensureAlpha().raw().toBuffer();
  expect(reconstructed.equals(original)).toBe(true);
});

it('adds a 768x432 compact room image and retains the full-resolution manifest asset', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'workshop-store-compact-'));
  const sourceDir = path.join(root, 'source');
  const outputDir = path.join(root, 'output');
  await mkdir(sourceDir);
  const png = await sharp({ create: { width: 1024, height: 576, channels: 3, background: { r: 90, g: 150, b: 210 } } })
    .composite([{ input: Buffer.from([120, 180, 120]), raw: { width: 1, height: 1, channels: 3 }, tile: true }]).png().toBuffer();
  await writeFile(path.join(sourceDir, 'room.png'), png);
  await writeFile(path.join(sourceDir, 'manifest.json'), JSON.stringify({ version: 1, entries: {
    'ws:bg:faery-room:test': { file: 'room.png', w: 1024, h: 576, specHash: 'fixture' },
  } }));

  const decisions = await packStoreArt(sourceDir, outputDir);
  const manifest = JSON.parse(await readFile(path.join(outputDir, 'manifest.json'), 'utf8')) as { entries: Record<string, { file: string; w: number; h: number; compact?: { file: string; w: number; h: number } }> };
  const room = manifest.entries['ws:bg:faery-room:test'];
  expect(room).toMatchObject({ w: 1024, h: 576, compact: { w: 768, h: 432 } });
  expect((await sharp(await readFile(path.join(outputDir, room.file))).metadata()).width).toBe(1024);
  expect(await sharp(await readFile(path.join(outputDir, room.compact!.file))).metadata()).toMatchObject({ width: 768, height: 432 });
  expect(decisions[0].compact?.psnrDb).toBeGreaterThanOrEqual(28);
  expect(decisions[0].compact?.encodedPsnrDb).toBeGreaterThanOrEqual(38);
});
