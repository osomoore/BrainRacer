import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const base = new URL(process.argv[2] ?? 'http://127.0.0.1:5196');
const output = fileURLToPath(new URL('../../apps/numberranch/catalog/profiles/', import.meta.url));
const browser = await chromium.launch({ channel: 'msedge' });

try {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  const renderErrors = [];
  page.on('pageerror', error => renderErrors.push(error.message));
  page.on('console', event => {
    if (event.type() === 'error') renderErrors.push(event.text());
  });
  // Route a minimal local document to establish the Vite origin without booting the game.
  const exportUrl = new URL('numberranch-profile-export.html', base).href;
  await page.route(exportUrl, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Horse profile export</title>' }));
  await page.goto(exportUrl);
  const stills = await page.evaluate(async moduleUrl => {
    const { renderProfileStills } = await import(moduleUrl);
    return renderProfileStills();
  }, new URL('apps/numberranch/catalog/profileStills.ts', base).href);
  if (renderErrors.length) throw new Error(renderErrors.join('\n'));
  if (stills.length !== 100 || stills.some(({ number }, index) => number !== index + 1)) {
    throw new Error('Expected one profile still per catalog number in order');
  }
  const files = stills.map(({ number, png }) => ({
    name: `horse-${String(number).padStart(3, '0')}.png`,
    bytes: Buffer.from(png, 'base64'),
  }));
  const hashes = new Map();
  for (const { name, bytes } of files) {
    const hash = createHash('sha256').update(bytes).digest('hex');
    if (hashes.has(hash)) throw new Error(`Matching profile: ${hashes.get(hash)} and ${name}`);
    else hashes.set(hash, name);
  }
  await mkdir(output, { recursive: true });
  await Promise.all(files.map(({ name, bytes }) => writeFile(join(output, name), bytes)));
  console.log(`Wrote ${files.length} profile stills to ${output}`);
} finally {
  await browser.close();
}
