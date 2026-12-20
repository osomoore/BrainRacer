import { expect, test } from '@playwright/test';

test('Number Ranch paints horse-number badges in both viewports', async ({ page }) => {
  await page.goto('/numberranch.html?dev=RideCollision');
  await expect(page.locator('.nr-hud')).toHaveCount(2);
  const labels = page.locator('.nr-labels');
  await expect.poll(() => labels.evaluate(element => {
    const canvas = element as HTMLCanvasElement;
    const paint = canvas.getContext('2d');
    if (!paint) return [];
    const middle = Math.floor(canvas.width / 2);

    return [[0, middle], [middle, canvas.width - middle]].map(([left, width]) => {
      const pixels = paint.getImageData(left, 0, width, canvas.height).data;
      for (let alpha = 3; alpha < pixels.length; alpha += 4) {
        if (pixels[alpha] > 0) return true;
      }
      return false;
    });
  }), { timeout: 15_000 }).toEqual([true, true]);
});
