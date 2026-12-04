import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { decodePng, packAtlases } from '../../tools/garden/sprite-lab/packAtlases.mjs';

const scratch: string[] = [];

function chunk(type: string, data: Buffer) {
  const label = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  // The packer's input reader does not need to validate CRC; this is a tiny test fixture.
  return Buffer.concat([length, label, data, Buffer.alloc(4)]);
}

function solidPng(color: number[]) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(64, 0);
  header.writeUInt32BE(64, 4);
  header[8] = 8;
  header[9] = 6;
  const rows = Buffer.alloc(64 * (64 * 4 + 1));
  for (let y = 0; y < 64; y++) {
    const row = y * (64 * 4 + 1);
    for (let x = 0; x < 64; x++) {
      const pixel = row + 1 + x * 4;
      color.forEach((value, channel) => { rows[pixel + channel] = value; });
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function fixture() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'garden-atlas-'));
  scratch.push(root);
  const inputDir = path.join(root, 'map');
  const outputDir = path.join(root, 'out');
  const sources: [string, string, string, number[]][] = [
    ['meadow', 'rose', 'v2', [255, 0, 0, 255]],
    ['meadow', 'rose', 'v1', [0, 255, 0, 255]],
    ['fall', 'maple', 'v1', [255, 255, 0, 255]],
    ['natural', 'maple', 'v1', [0, 0, 255, 255]],
  ];
  for (const [axis, species, variant, color] of sources) {
    const dir = path.join(inputDir, axis, species);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, `${variant}.png`), solidPng(color));
  }
  return { inputDir, outputDir };
}

afterEach(async () => {
  await Promise.all(scratch.splice(0).map(dir => rm(dir, { recursive: true, force: true })));
});

describe('garden sprite atlas packer', () => {
  it('writes sorted Phaser frames, packs natural frames into each theme, and extrudes edges with a two-pixel gap', async () => {
    const { inputDir, outputDir } = await fixture();
    const [result] = await packAtlases({ inputDir, outputDir });
    const json = JSON.parse(await readFile(path.join(outputDir, 'meadow.json'), 'utf8'));
    const keys = Object.keys(json.frames);
    expect(result.frameCount).toBe(4);
    expect(keys).toEqual([
      'garden/plant/mature/map/fall/maple/v1',
      'garden/plant/mature/map/meadow/rose/v1',
      'garden/plant/mature/map/meadow/rose/v2',
      'garden/plant/mature/map/natural/maple/v1',
    ]);
    expect(json.meta.image).toBe('meadow.png');
    expect(json.frames[keys[1]].frame).toEqual({ x: 69, y: 1, w: 64, h: 64 });

    const atlas = decodePng(await readFile(path.join(outputDir, 'meadow.png')), 'atlas', null);
    const pixel = (x: number, y: number) => [...atlas.pixels.subarray((y * atlas.width + x) * 4, (y * atlas.width + x) * 4 + 4)];
    expect(pixel(0, 0)).toEqual([255, 255, 0, 255]); // top-left extrusion
    expect(pixel(65, 20)).toEqual([255, 255, 0, 255]); // right-edge extrusion
    expect(pixel(66, 20)[3]).toBe(0); // two pixels separate the extrusions
    expect(pixel(67, 20)[3]).toBe(0);
    expect(pixel(69, 20)).toEqual([0, 255, 0, 255]);
  });

  it('includes both growth stages and themed and yard ground in a theme sheet', async () => {
    const { inputDir, outputDir } = await fixture();
    const youngDir = path.join(inputDir, '..', 'young');
    const groundDir = path.join(inputDir, '..', 'ground');
    for (const file of ['young/meadow/rose/v1.png', 'ground/meadow/wild/v1.png', 'ground/yard/cleared/v1.png']) {
      const dest = path.join(inputDir, '..', file);
      await mkdir(path.dirname(dest), { recursive: true });
      await writeFile(dest, solidPng([7, 8, 9, 255]));
    }
    await packAtlases({ inputDir, outputDir, youngDir, groundDir });
    const json = JSON.parse(await readFile(path.join(outputDir, 'meadow.json'), 'utf8'));
    expect(json.frames).toHaveProperty('garden/plant/mature/map/meadow/rose/v1');
    expect(json.frames).toHaveProperty('garden/plant/young/map/meadow/rose/v1');
    expect(json.frames).toHaveProperty('garden/ground/meadow/wild/v1');
    expect(json.frames).toHaveProperty('garden/ground/yard/cleared/v1');
  });

  it('produces byte-identical atlas files on repeated runs', async () => {
    const { inputDir, outputDir } = await fixture();
    await packAtlases({ inputDir, outputDir });
    const firstPng = await readFile(path.join(outputDir, 'meadow.png'));
    const firstJson = await readFile(path.join(outputDir, 'meadow.json'));
    await packAtlases({ inputDir, outputDir });
    expect(await readFile(path.join(outputDir, 'meadow.png'))).toEqual(firstPng);
    expect(await readFile(path.join(outputDir, 'meadow.json'))).toEqual(firstJson);
  });
});
