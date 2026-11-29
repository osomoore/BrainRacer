import { chromium } from '@playwright/test';
import { mkdir, readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';

const [inDir, outDir, ...extra] = process.argv.slice(2);
if (!inDir || !outDir || extra.length) {
  throw new Error('Usage: npm run store:shots -- <inDir> <outDir>');
}

const input = await realpath(inDir);
const files = (await readdir(input, { withFileTypes: true }))
  .filter((entry) => entry.isFile() && /\.(png|jpe?g)$/i.test(entry.name))
  .map((entry) => entry.name)
  .sort();
if (!files.length) throw new Error(`No PNG or JPEG screenshots in ${input}`);
await mkdir(outDir, { recursive: true });
const output = await realpath(outDir);
if (resolve(input) === resolve(output)) throw new Error('Use a separate output directory to preserve the source screenshots.');

const names = new Set();
const browser = await chromium.launch({ channel: 'msedge' });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.setContent('<canvas width="1920" height="1080" style="position:fixed;inset:0"></canvas>');
  for (const name of files) {
    const ext = extname(name);
    const stem = name.slice(0, -ext.length);
    let destination = `${stem}.png`;
    for (let index = 2; names.has(destination.toLowerCase()); index++) {
      destination = `${stem}-${index}.png`;
    }
    names.add(destination.toLowerCase());
    const source = await readFile(join(input, name));
    const mime = ext.toLowerCase() === '.png' ? 'image/png' : 'image/jpeg';
    await page.evaluate(async (url) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const iw = image.naturalWidth, ih = image.naturalHeight;
      const c = document.querySelector('canvas');
      const { width: w, height: h } = c;
      const g = c.getContext('2d', { alpha: false });
      g.clearRect(0, 0, w, h);
      g.imageSmoothingQuality = 'high';
      const drawCentered = (scale) => {
        const dw = iw * scale, dh = ih * scale;
        g.drawImage(image, (w - dw) / 2, (h - dh) / 2, dw, dh);
      };
      const cover = Math.max(w / iw, h / ih);
      if (Math.abs((iw / ih) / (w / h) - 1) <= 0.06) {
        drawCentered(cover);
      } else {
        // Overscan the backdrop so the blur kernel never samples a blank edge.
        const blur = 32;
        g.filter = `blur(${blur}px) brightness(55%)`;
        drawCentered(Math.max((w + 6 * blur) / iw, (h + 6 * blur) / ih));
        g.filter = 'none';
        drawCentered(Math.min(w / iw, h / ih));
      }
    }, `data:${mime};base64,${source.toString('base64')}`).catch((error) => {
      throw new Error(`Could not convert ${name}`, { cause: error });
    });
    const path = join(output, destination);
    await writeFile(path, await page.screenshot());
    console.log(path);
  }
} finally {
  await browser.close();
}
