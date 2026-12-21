import { expect, test, type Page } from '@playwright/test';
import { installGamepadMock, setPad, tapPad } from './gamepadMock';
import { seedProfiles } from './profiles';
import type { ProceduralTerrain } from '../../apps/numberranch/logic/proceduralTerrain';
import type { RiderState } from '../../apps/numberranch/logic/rider';

type WorldDebug = {
  ranch: { riders: { state: RiderState }[] };
  landscape: { getObjectByName: (name: string) => { count: number; visible: boolean } | undefined };
  terrain: ProceduralTerrain;
  effectiveCameraAngle: number;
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

async function startSoloRide(page: Page): Promise<void> {
  await seedProfiles(page, { names: ['Robin'] });
  await installGamepadMock(page, 1);
  await page.addInitScript(() => {
    localStorage.setItem('hub.numberranch.pasture.v1', JSON.stringify({ seed: 7, herdSize: 15 }));
  });
  await page.goto('/numberranch.html?mobile=0');
  await page.waitForFunction(() => (window as Window & {
    __numberranch?: { scene: { isActive: (key: string) => boolean } };
  }).__numberranch?.scene.isActive('Title'));
  for (let i = 0; i < 3; i++) await tapPad(page, 0, 0);
  await page.waitForFunction(() => ((window as DebugWindow).__numberRanchWorld?.progress.herd.elapsed ?? 0) > .25);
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

test('Number Ranch climbs the upper canyon pass and backs away from a sheer wall', async ({ page }, info) => {
  const renderErrors: string[] = [];
  page.on('pageerror', error => renderErrors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && /WebGLProgram|Shader Error/i.test(message.text())) renderErrors.push(message.text());
  });
  await startSoloRide(page);

  const ascent = await page.evaluate(async () => {
    const { ranch, terrain } = (window as DebugWindow).__numberRanchWorld!;
    const points = terrain.sideTrails.at(-1)!.slice(3, 12);
    const [start, firstTurn] = points;
    Object.assign(ranch.riders[0].state, { ...start, vx: 0, vy: 0, speed: 0,
      angle: Math.atan2(firstTurn.y - start.y, firstTurn.x - start.x) });
    const { __pads: [pad] } = window as unknown as { __pads: [{ axes: number[] }] };
    const until = performance.now() + 18_000;
    let waypoint = 1;
    return new Promise<{ reachedPass: boolean; elevationGain: number }>(resolve => {
      const steer = (now: number) => {
        const state = ranch.riders[0].state;
        const next = points[waypoint];
        if (next && Math.hypot(next.x - state.x, next.y - state.y) < 68) waypoint++;
        const goal = points[waypoint];
        if (!goal || now >= until) {
          pad.axes[0] = pad.axes[1] = 0;
          resolve({ reachedPass: !goal, elevationGain: terrain.heightAt(state.x, state.y) - terrain.heightAt(start.x, start.y) });
          return;
        }
        const dx = goal.x - state.x, dy = goal.y - state.y;
        const distance = Math.hypot(dx, dy);
        pad.axes[0] = dx / distance;
        pad.axes[1] = dy / distance;
        requestAnimationFrame(steer);
      };
      requestAnimationFrame(steer);
    });
  });
  expect(ascent.reachedPass).toBe(true);
  expect(ascent.elevationGain).toBeGreaterThan(300);
  await info.attach('upper canyon pass', { body: await page.screenshot(), contentType: 'image/png' });

  const stopY = await page.evaluate(() => {
    const { ranch, terrain } = (window as DebugWindow).__numberRanchWorld!;
    const start = { x: 9280, y: 4310 };
    Object.assign(ranch.riders[0].state, { ...start, vx: 0, vy: 0, speed: 0, angle: -Math.PI / 2 });
    return terrain.resolveMove(start, { x: start.x, y: 3350 }, 42).y;
  });
  const riderY = () => page.evaluate(() => (window as DebugWindow).__numberRanchWorld!.ranch.riders[0].state.y);
  await setPad(page, 0, { axes: { 1: -1 } });
  await expect.poll(riderY).toBeLessThan(stopY + 12);
  expect(await riderY()).toBeGreaterThan(stopY - 4);
  await setPad(page, 0, { axes: { 1: 1 } });
  await expect.poll(riderY).toBeGreaterThan(stopY + 170);
  await setPad(page, 0, { axes: { 1: 0 } });
  expect(renderErrors).toEqual([]);
});

test('Number Ranch eases the camera into Canyonlands and honors the steep terrain tweak', async ({ page }) => {
  await startSoloRide(page);
  const angle = () => page.evaluate(() => (window as DebugWindow).__numberRanchWorld!.effectiveCameraAngle);
  expect(await angle()).toBeCloseTo(55);

  const positionOnTrail = (x: number, heading: number) => page.evaluate(({ x, heading }) => {
    const { ranch, terrain } = (window as DebugWindow).__numberRanchWorld!;
    Object.assign(ranch.riders[0].state, { x, y: terrain.trail[3].y, angle: heading, vx: 0, vy: 0, speed: 0 });
  }, { x, heading });

  await positionOnTrail(7100, 0);
  await setPad(page, 0, { axes: { 0: 1 } });
  await expect.poll(angle).toBeGreaterThan(67);
  expect(await angle()).toBeLessThan(77);
  await expect.poll(angle, { timeout: 10_000 }).toBeCloseTo(78.33, 1);
  await setPad(page, 0, { axes: { 0: 0 } });

  await tapPad(page, 0, 9);
  await page.getByRole('tab', { name: 'Tweaks' }).click();
  const lift = page.getByRole('slider', { name: 'Steep terrain camera lift' });
  await expect(lift).toHaveAttribute('aria-valuetext', '67%');
  await lift.press('Home');
  await expect.poll(angle).toBeCloseTo(55, 1);
  await page.getByRole('button', { name: 'Reset ride tweaks' }).click();
  await expect.poll(angle).toBeCloseTo(78.33, 1);
  await page.getByRole('button', { name: 'Resume' }).click();

  await positionOnTrail(7300, Math.PI);
  await setPad(page, 0, { axes: { 0: -1 } });
  await expect.poll(angle).toBeLessThan(65);
  await expect.poll(angle, { timeout: 10_000 }).toBeCloseTo(55, 1);
  await setPad(page, 0, { axes: { 0: 0 } });
});
