import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import brand from '../brand.json' with { type: 'json' };

const root = fileURLToPath(new URL('../', import.meta.url));
const output = new URL('../native/art/store/', import.meta.url);
const port = 5317;
const vite = await createServer({
  root,
  configLoader: 'runner',
  logLevel: 'warn',
  server: { host: '127.0.0.1', port, strictPort: true, watch: null, ws: false },
});

try {
  await vite.listen();
  const browser = await chromium.launch({ channel: 'msedge' });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, serviceWorkers: 'block' });
    page.on('pageerror', (error) => console.error(error));
    await page.goto(`http://127.0.0.1:${port}/workshop.html?dev=StoreArt`);
    const expectedTitle = `${brand.workshopName} (Beta)`;
    if (await page.title() !== expectedTitle) throw new Error(`Expected the store-art preview title to be "${expectedTitle}".`);
    await page.waitForFunction(() => typeof window.__storeArt === 'function', null, { timeout: 60_000 });
    const images = await page.evaluate(() => window.__storeArt());
    const opaquePage = await browser.newPage();
    await opaquePage.setContent('<img style="position:fixed;inset:0">');
    await mkdir(output, { recursive: true });
    for (const [name, png] of Object.entries(images)) {
      let bytes = Buffer.from(png, 'base64');
      if (!name.startsWith('icon-')) {
        // Canvas serializes even fully opaque images as RGBA. An opaque Edge screenshot encodes as RGB.
        const size = await opaquePage.evaluate(async (data) => {
          const image = document.querySelector('img');
          image.src = `data:image/png;base64,${data}`;
          await image.decode();
          return { width: image.naturalWidth, height: image.naturalHeight };
        }, png);
        await opaquePage.setViewportSize(size);
        bytes = await opaquePage.screenshot();
        if (bytes[25] !== 2) throw new Error(`Expected a 24-bit RGB PNG for ${name}`);
      }
      await writeFile(new URL(name, output), bytes);
      console.log(`native/art/store/${name}`);
    }
  } finally {
    await browser.close();
  }
} finally {
  await vite.close();
}
