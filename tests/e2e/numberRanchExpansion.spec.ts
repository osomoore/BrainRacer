import { expect, test, type Page } from '@playwright/test';
import { installGamepadMock, setPad, tapPad } from './gamepadMock';
import { seedProfiles } from './profiles';

type WorldDebug = {
  ranch: { riders: { state: { x: number; y: number } }[] };
  landscape: { getObjectByName: (name: string) => { count: number; visible: boolean } | undefined };
  terrain: { width: number; height: number; towns: { x: number; y: number; id: string }[] };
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

test('Number Ranch rides up to a visible east fence and turns straight back', async ({ page }, info) => {
  await seedProfiles(page, { names: ['Robin', 'Sam'] });
  await installGamepadMock(page);
  await page.addInitScript(() => {
    localStorage.setItem('hub.numberranch.pasture.v1', JSON.stringify({ seed: 7, herdSize: 15 }));
  });
  await page.goto('/numberranch.html?mobile=0');
  await startTwoPlayerRide(page);
  const fence = await page.evaluate(() => {
    const { ranch, terrain, landscape } = (window as DebugWindow).__numberRanchWorld!;
    ranch.riders.forEach(({ state }, index) => Object.assign(state,
      { x: terrain.width - 230, y: 4150 + index * 140, angle: 0, speed: 0, vx: 0, vy: 0 }));
    const rails = landscape.getObjectByName('Ranch fence rails');
    return { x: terrain.width - 80, rails: rails?.count, visible: rails?.visible };
  });
  expect(fence.rails).toBeGreaterThan(200);
  expect(fence.visible).toBe(true);
  const riderX = () => page.evaluate(() => (window as DebugWindow).__numberRanchWorld!.ranch.riders[0].state.x);
  await setPad(page, 0, { axes: { 0: 1 } });
  await setPad(page, 1, { axes: { 0: 1 } });
  await expect.poll(riderX).toBeGreaterThan(fence.x - 48);
  expect(await riderX()).toBeLessThanOrEqual(fence.x - 41);
  await info.attach('east ranch fence', { body: await page.screenshot(), contentType: 'image/png' });
  await setPad(page, 0, { axes: { 0: -1 } });
  await setPad(page, 1, { axes: { 0: -1 } });
  await expect.poll(riderX).toBeLessThan(fence.x - 160);
});
