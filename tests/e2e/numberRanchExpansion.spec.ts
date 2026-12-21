import { expect, test, type Page } from '@playwright/test';
import { installGamepadMock, tapPad } from './gamepadMock';
import { seedProfiles } from './profiles';

type WorldDebug = {
  ranch: { riders: { state: { x: number; y: number } }[] };
  terrain: { towns: { x: number; y: number; id: string }[] };
  progress: { checkpoint: 'scrubland' | 'canyonlands'; herd: { elapsed: number } };
};

type DebugWindow = Window & { __numberRanchWorld?: WorldDebug };

async function startTwoPlayerRide(page: Page): Promise<void> {
  await page.waitForFunction(() => (window as Window & {
    __numberranch?: { scene: { isActive: (key: string) => boolean } };
  }).__numberranch?.scene.isActive('Title'));
  await tapPad(page, 0, 0);
  await tapPad(page, 1, 0);
  await tapPad(page, 0, 0);
  await tapPad(page, 1, 0);
  await tapPad(page, 0, 0);
  await expect(page.locator('.nr-hud')).toHaveCount(2);
  await page.waitForFunction(() => !!(window as DebugWindow).__numberRanchWorld);
}

test('Number Ranch expansion checkpoint is Player 1 owned and restores both riders on the same seed', async ({ page }) => {
  const graphicsErrors: string[] = [];
  page.on('console', message => {
    if (message.type() === 'error' && /WebGLProgram|Shader Error/i.test(message.text())) graphicsErrors.push(message.text());
  });
  await seedProfiles(page, { names: ['Robin', 'Sam'] });
  await installGamepadMock(page);
  await page.addInitScript(() => {
    localStorage.setItem('hub.numberranch.pasture.v1', JSON.stringify({ seed: 2468, herdSize: 25 }));
  });
  await page.goto('/numberranch.html?mobile=0');
  await startTwoPlayerRide(page);

  const canyon = await page.evaluate(() => {
    const towns = (window as DebugWindow).__numberRanchWorld!.terrain.towns;
    const town = towns.find(candidate => candidate.id === 'canyonlands');
    if (!town || typeof town.x !== 'number' || typeof town.y !== 'number') {
      throw new Error('Expansion debug hook must expose a Canyonlands town with x/y coordinates.');
    }
    return { x: town.x, y: town.y };
  });

  // Reposition the real simulated riders to exercise the encounter/checkpoint wiring directly.
  // Player 2 arriving alone must not advance Player 1's world checkpoint.
  const elapsed = await page.evaluate(({ x, y }) => {
    const world = (window as DebugWindow).__numberRanchWorld!;
    Object.assign(world.ranch.riders[1].state, { x, y });
    return world.progress.herd.elapsed;
  }, canyon);
  await page.waitForFunction(before => (window as DebugWindow).__numberRanchWorld!.progress.herd.elapsed > before + .1, elapsed);
  await expect.poll(() => page.evaluate(() => (window as DebugWindow).__numberRanchWorld!.progress.checkpoint)).toBe('scrubland');

  await page.evaluate(({ x, y }) => {
    const world = (window as DebugWindow).__numberRanchWorld!;
    Object.assign(world.ranch.riders[0].state, { x, y });
  }, canyon);
  await expect.poll(() => page.evaluate(() => (window as DebugWindow).__numberRanchWorld!.progress.checkpoint)).toBe('canyonlands');

  await page.reload();
  await startTwoPlayerRide(page);
  await expect.poll(() => page.evaluate(() => {
    const world = (window as DebugWindow).__numberRanchWorld!;
    return world.progress.checkpoint === 'canyonlands'
      && world.ranch.riders.length === 2
      && world.ranch.riders.every(rider => {
        const town = world.terrain.towns.find(candidate => candidate.id === 'canyonlands')!;
        return Math.hypot(rider.state.x - town.x, rider.state.y - town.y) < 1000;
      });
  })).toBe(true);
  expect(graphicsErrors).toEqual([]);
});
