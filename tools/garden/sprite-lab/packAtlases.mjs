#!/usr/bin/env node
import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';

export const MASTER_SIZE = 64;
export const EXTRUSION = 1;
export const CELL_PADDING = 2;
const CELL_SIZE = MASTER_SIZE + EXTRUSION * 2 + CELL_PADDING;
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const THEMES = ['meadow', 'wetland', 'hills', 'woodland', 'rocky', 'sandy'];
const TREE_AXES = ['natural', 'fall', 'snow'];

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const name = Buffer.from(type, 'ascii');
  const body = Buffer.concat([name, data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}

export function decodePng(buffer, source = 'PNG', expectedSize = MASTER_SIZE) {
  if (!buffer.subarray(0, 8).equals(PNG_SIGNATURE)) throw new Error(`${source}: not a PNG`);
  let width, height, bitDepth, colorType, interlace;
  const compressed = [];
  for (let offset = 8; offset < buffer.length;) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') compressed.push(data);
    else if (type === 'IEND') break;
    offset += length + 12;
  }
  if (expectedSize && (width !== expectedSize || height !== expectedSize)) {
    throw new Error(`${source}: expected a ${expectedSize}x${expectedSize} image, got ${width}x${height}`);
  }
  if (bitDepth !== 8 || colorType !== 6 || interlace !== 0) {
    throw new Error(`${source}: expected non-interlaced 8-bit RGBA PNG`);
  }

  const stride = width * 4;
  const raw = inflateSync(Buffer.concat(compressed));
  const pixels = Buffer.alloc(height * stride);
  let input = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[input++];
    const rowStart = y * stride;
    for (let x = 0; x < stride; x++) {
      const value = raw[input++];
      const left = x >= 4 ? pixels[rowStart + x - 4] : 0;
      const above = y > 0 ? pixels[rowStart - stride + x] : 0;
      const upperLeft = y > 0 && x >= 4 ? pixels[rowStart - stride + x - 4] : 0;
      let predictor = 0;
      if (filter === 1) predictor = left;
      else if (filter === 2) predictor = above;
      else if (filter === 3) predictor = Math.floor((left + above) / 2);
      else if (filter === 4) {
        const p = left + above - upperLeft;
        const a = Math.abs(p - left), b = Math.abs(p - above), c = Math.abs(p - upperLeft);
        predictor = a <= b && a <= c ? left : b <= c ? above : upperLeft;
      } else if (filter !== 0) throw new Error(`${source}: unsupported PNG filter ${filter}`);
      pixels[rowStart + x] = (value + predictor) & 0xff;
    }
  }
  return { width, height, pixels };
}

function encodePng(width, height, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // RGBA
  const rows = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) {
    const target = y * (width * 4 + 1);
    rows[target] = 0;
    pixels.copy(rows, target + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(rows)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function compareNames(a, b) {
  return a.localeCompare(b, 'en', { numeric: true, sensitivity: 'variant' });
}

async function imageFiles(dir) {
  let entries;
  try { entries = await readdir(dir, { withFileTypes: true }); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  const found = [];
  for (const entry of entries.sort((a, b) => compareNames(a.name, b.name))) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...await imageFiles(fullPath));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.png')) found.push(fullPath);
  }
  return found;
}

function frameInfo(file, mapRoot) {
  const relative = path.relative(mapRoot, file).split(path.sep);
  const axis = relative[0];
  if (relative.length === 2) {
    const species = path.basename(relative[1], '.png');
    return { axis, species, variant: 'v1', source: file };
  }
  if (relative.length === 3) {
    const species = relative[1];
    const basename = path.basename(relative[2], '.png');
    const variant = /^v\d+$/i.test(basename) ? basename.toLowerCase() : 'v1';
    return { axis, species, variant, source: file };
  }
  throw new Error(`${file}: expected <axis>/<species>.png or <axis>/<species>/vN.png`);
}

function frameKey(map, axis, species, variant, stage = 'mature') {
  return `garden/plant/${stage}/${map}/${axis}/${species}/${variant}`;
}

function placeExtruded(target, atlasWidth, x, y, pixels) {
  const stride = MASTER_SIZE * 4;
  for (let py = -EXTRUSION; py < MASTER_SIZE + EXTRUSION; py++) {
    const sourceY = Math.max(0, Math.min(MASTER_SIZE - 1, py));
    for (let px = -EXTRUSION; px < MASTER_SIZE + EXTRUSION; px++) {
      const sourceX = Math.max(0, Math.min(MASTER_SIZE - 1, px));
      const sourceOffset = sourceY * stride + sourceX * 4;
      const targetOffset = (y + py) * atlasWidth * 4 + (x + px) * 4;
      pixels.copy(target, targetOffset, sourceOffset, sourceOffset + 4);
    }
  }
}

/**
 * Packs each map theme into one Phaser JSON-hash atlas. Natural and seasonal
 * tree axes are included in every theme atlas.
 */
export async function packAtlases({ inputDir, outputDir, map = 'map', stage = 'mature', youngDir, groundDir }) {
  if (!inputDir || !outputDir) throw new Error('inputDir and outputDir are required');
  const mapRoot = path.resolve(inputDir);
  const entries = await readdir(mapRoot, { withFileTypes: true });
  const themes = THEMES.filter(theme => entries.some(entry => entry.isDirectory() && entry.name === theme));
  if (themes.length === 0) throw new Error(`No theme directories found under ${mapRoot}`);

  const treeFiles = (await Promise.all(TREE_AXES.map(axis => imageFiles(path.join(mapRoot, axis)))))
    .flat()
    .map(file => frameInfo(file, mapRoot));
  const outputRoot = path.resolve(outputDir);
  await mkdir(outputRoot, { recursive: true });
  const results = [];

  for (const theme of themes) {
    const themeFiles = (await imageFiles(path.join(mapRoot, theme))).map(file => frameInfo(file, mapRoot));
    const frames = [...themeFiles, ...treeFiles].map(frame => ({ ...frame, stage }));
    if (youngDir) {
      const root = path.resolve(youngDir);
      const files = (await Promise.all([theme, ...TREE_AXES].map(axis => imageFiles(path.join(root, axis))))).flat();
      frames.push(...files.map(file => ({ ...frameInfo(file, root), stage: 'young' })));
    }
    if (groundDir) {
      for (const groundTheme of [theme, 'yard']) {
        for (const file of await imageFiles(path.join(groundDir, groundTheme))) {
          const [state, filename] = path.relative(path.join(groundDir, groundTheme), file).split(path.sep);
          frames.push({ axis: groundTheme, species: state, variant: path.basename(filename, '.png'), source: file,
            key: `garden/ground/${groundTheme}/${state}/${path.basename(filename, '.png')}` });
        }
      }
    }
    frames.sort((a, b) =>
      compareNames(`${a.axis}/${a.species}/${a.variant}`, `${b.axis}/${b.species}/${b.variant}`));
    if (frames.length === 0) throw new Error(`No PNG masters found for theme ${theme} under ${mapRoot}`);
    const seen = new Set();
    for (const frame of frames) {
      const key = frame.key ?? frameKey(map, frame.axis, frame.species, frame.variant, frame.stage);
      if (seen.has(key)) throw new Error(`Duplicate atlas frame: ${key}`);
      seen.add(key);
      frame.key = key;
      frame.image = decodePng(await readFile(frame.source), frame.source);
    }

    const columns = Math.ceil(Math.sqrt(frames.length));
    const rows = Math.ceil(frames.length / columns);
    const width = Math.max(1, columns) * CELL_SIZE;
    const height = Math.max(1, rows) * CELL_SIZE;
    const atlasPixels = Buffer.alloc(width * height * 4);
    const frameJson = {};
    frames.forEach((frame, index) => {
      const cellX = (index % columns) * CELL_SIZE;
      const cellY = Math.floor(index / columns) * CELL_SIZE;
      const x = cellX + EXTRUSION;
      const y = cellY + EXTRUSION;
      placeExtruded(atlasPixels, width, x, y, frame.image.pixels);
      frameJson[frame.key] = {
        frame: { x, y, w: MASTER_SIZE, h: MASTER_SIZE },
        rotated: false,
        trimmed: false,
        spriteSourceSize: { x: 0, y: 0, w: MASTER_SIZE, h: MASTER_SIZE },
        sourceSize: { w: MASTER_SIZE, h: MASTER_SIZE },
      };
    });

    const basename = `${theme}.png`;
    const metadata = {
      app: 'BrainRacer garden sprite lab',
      version: '1.0',
      image: basename,
      format: 'RGBA8888',
      size: { w: width, h: height },
      scale: '1',
    };
    const json = { frames: frameJson, meta: metadata };
    await writeFile(path.join(outputRoot, `${theme}.json`), `${JSON.stringify(json, null, 2)}\n`);
    await writeFile(path.join(outputRoot, basename), encodePng(width, height, atlasPixels));
    results.push({ theme, frameCount: frames.length, width, height, json: `${theme}.json`, png: basename });
  }
  return results;
}

function parseArgs(args) {
  const options = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--input') options.inputDir = args[++i];
    else if (args[i] === '--output') options.outputDir = args[++i];
    else if (args[i] === '--map') options.map = args[++i];
    else if (args[i] === '--stage') options.stage = args[++i];
    else if (args[i] === '--young') options.youngDir = args[++i];
    else if (args[i] === '--ground') options.groundDir = args[++i];
    else if (args[i] === '--help' || args[i] === '-h') options.help = true;
    else throw new Error(`Unknown argument: ${args[i]}`);
  }
  return options;
}

const thisFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === thisFile) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) {
      console.log('Usage: node packAtlases.mjs [--input <stage/map>] [--stage mature|young] [--young <young/map>] [--ground <ground>] [--output <atlases>] [--map map]');
    } else {
      const result = await packAtlases({
        inputDir: options.inputDir ?? path.resolve('images/garden/plants/mature/map'),
        youngDir: options.youngDir ?? (options.inputDir ? undefined : path.resolve('images/garden/plants/young/map')),
        groundDir: options.groundDir ?? (options.inputDir ? undefined : path.resolve('images/garden/ground')),
        stage: options.stage ?? 'mature',
        outputDir: options.outputDir ?? path.resolve('public/garden/atlases'),
        map: options.map ?? 'map',
      });
      for (const atlas of result) console.log(`${atlas.theme}: ${atlas.frameCount} frames -> ${atlas.png}, ${atlas.json}`);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
