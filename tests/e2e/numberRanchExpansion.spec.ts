import { expect, test, type Page } from '@playwright/test';
import { installGamepadMock, setPad, tapPad } from './gamepadMock';
import { seedProfiles } from './profiles';
import type { ExpandedTerrain } from '../../apps/numberranch/logic/expandedTerrain';
import type { RegionKey } from '../../apps/numberranch/logic/proceduralTerrain';
import type { RiderState } from '../../apps/numberranch/logic/rider';

type StreamingStats = { activeChunks: number; queuedChunks: number; physicsChunks: number; horses: number; savedSlots: number };
type WorldDebug = {
  ranch: { riders: { state: RiderState }[] };
  landscape: { getObjectByName: (name: string) => unknown };
  terrain: ExpandedTerrain;
  effectiveCameraAngle: number;
  streaming: StreamingStats;
  progress: { checkpoint: RegionKey; herd: { elapsed: number } };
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
  await page.waitForFunction(() => ((window as DebugWindow).__numberRanchWorld?.progress.herd.elapsed ?? 0) > .25);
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

test('Number Ranch checkpoints the region Player 1 enters and resumes in its town', async ({ page }) => {
  await seedProfiles(page, { names: ['Robin', 'Sam'] });
  await installGamepadMock(page);
  await page.addInitScript(() => {
    localStorage.setItem('hub.numberranch.pasture.v1', JSON.stringify({ seed: 2468, herdSize: 25 }));
  });
  await page.goto('/numberranch.html?mobile=0');
  await startTwoPlayerRide(page);

  const crossing = await page.evaluate(() => {
    const { ranch, terrain } = (window as DebugWindow).__numberRanchWorld!;
    // Find the first populated region change west of the starting town.
    const origin = terrain.townFor('scrubland');
    const startRegion = terrain.region(origin.x, origin.y);
    let edge = origin.x - 1000;
    for (; edge > origin.x - 50_000; edge -= 100) {
      const candidate = terrain.region(edge, origin.y);
      if (candidate.key !== startRegion.key && candidate.populated) break;
    }
    if (edge <= origin.x - 50_000) throw new Error('No populated region boundary found along the origin road.');
    const destination = terrain.region(edge - 300, origin.y);
    const town = terrain.townFor(destination.key);
    if (terrain.region(town.x, town.y).key !== destination.key) throw new Error('Generated town does not belong to its region.');
    // Put each rider just before the same open road crossing. Neither is near a town.
    for (const { state } of ranch.riders) Object.assign(state, {
      x: edge + 260, y: origin.y, angle: Math.PI, speed: 0, vx: 0, vy: 0,
    });
    return { edge, y: origin.y, destination: destination.key, start: startRegion.key };
  });

  expect(crossing.destination).toBe('region:-1:0');

  // Player 2 can enter first without owning the checkpoint.
  await setPad(page, 1, { axes: { 0: -1 } });
  await expect.poll(() => page.evaluate(edge => {
    const { ranch, progress } = (window as DebugWindow).__numberRanchWorld!;
    return ranch.riders[1].state.x < edge && progress.checkpoint;
  }, crossing.edge)).toBeTruthy();
  await expect.poll(() => page.evaluate(() => (window as DebugWindow).__numberRanchWorld!.progress.herd.elapsed)).toBeGreaterThan(.35);
  expect(await page.evaluate(() => (window as DebugWindow).__numberRanchWorld!.progress.checkpoint)).toBe(crossing.start);
  await setPad(page, 1, { axes: { 0: 0 } });

  // Player 1 crosses the actual region edge on the road by controller input, well outside town arrival.
  await setPad(page, 0, { axes: { 0: -1 } });
  await expect.poll(() => page.evaluate(() => (window as DebugWindow).__numberRanchWorld!.progress.checkpoint), { timeout: 15_000 })
    .toBe(crossing.destination);
  await setPad(page, 0, { axes: { 0: 0 } });
  expect(await page.evaluate(({ edge, y }) => {
    const { ranch } = (window as DebugWindow).__numberRanchWorld!;
    const rider = ranch.riders[0].state;
    return Math.hypot(rider.x - edge, rider.y - y);
  }, crossing)).toBeLessThan(1000);

  await page.reload();
  await startTwoPlayerRide(page);
  await expect.poll(() => page.evaluate(destination => {
    const { ranch, terrain, progress } = (window as DebugWindow).__numberRanchWorld!;
    const town = terrain.townFor(destination);
    return progress.checkpoint === destination && ranch.riders.length === 2
      && ranch.riders.every(({ state }) => Math.hypot(state.x - town.x, state.y - town.y) < 1000);
  }, crossing.destination)).toBe(true);
});

test('Number Ranch streams bounded terrain and herds across seeds and distant chunks', async ({ page }, info) => {
  const renderErrors: string[] = [];
  page.on('pageerror', error => renderErrors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && /WebGLProgram|Shader Error/i.test(message.text())) renderErrors.push(message.text());
  });
  await seedProfiles(page, { names: ['Robin', 'Sam'] });
  await installGamepadMock(page);
  await page.addInitScript(() => {
    localStorage.setItem('hub.numberranch.pasture.v1', JSON.stringify({ seed: 7, herdSize: 15 }));
  });
  await page.goto('/numberranch.html?mobile=0');

  const samples: (StreamingStats & { seed: number; traveled: number; approximateFps: number })[] = [];
  for (const seed of [7, 2468, 0xffff_fffe]) {
    if (samples.length) {
      await page.evaluate(seedValue => localStorage.setItem('hub.numberranch.worldIdentity.v1', JSON.stringify({ p1: seedValue })), seed);
      await page.reload();
    }
    await startTwoPlayerRide(page);
    // Move the simulated riders across multiple stream windows, separated by region-sized travel.
    for (const xOffset of [-104_000, -13_000, 27_000]) {
      await page.evaluate(offset => {
        const { ranch, terrain } = (window as DebugWindow).__numberRanchWorld!;
        const origin = terrain.townFor('scrubland');
        ranch.riders.forEach(({ state }, index) => Object.assign(state, {
          x: origin.x + offset, y: origin.y + index * 120, angle: 0, speed: 0, vx: 0, vy: 0,
        }));
      }, xOffset);
      await page.waitForFunction(offset => {
        const { landscape, terrain, streaming } = (window as DebugWindow).__numberRanchWorld!;
        const origin = terrain.townFor('scrubland');
        const col = Math.floor((origin.x + offset) / 1250), row = Math.floor(origin.y / 1250);
        return !!landscape.getObjectByName(`Ranch chunk ${col},${row}`) && streaming.queuedChunks === 0;
      }, xOffset, { timeout: 15_000 });
    }
    const measured = await page.evaluate(async seedValue => {
      const world = (window as DebugWindow).__numberRanchWorld!;
      const stamps: number[] = [];
      let active = true;
      const sample = (now: number) => { if (active) { stamps.push(now); requestAnimationFrame(sample); } };
      const { __pads: pads } = window as unknown as { __pads: [{ axes: number[] }, { axes: number[] }] };
      const start = world.ranch.riders[0].state.x;
      pads.forEach(pad => { pad.axes[0] = 1; });
      requestAnimationFrame(sample);
      await new Promise(resolve => setTimeout(resolve, 7200));
      pads.forEach(pad => { pad.axes[0] = 0; });
      active = false;
      const gaps = stamps.slice(1).map((stamp, i) => stamp - stamps[i]).filter(gap => gap > 0);
      const stats = world.streaming;
      return { seed: seedValue, ...stats, traveled: world.ranch.riders[0].state.x - start,
        approximateFps: gaps.length ? Math.round(1000 / (gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length)) : 0 };
    }, seed);
    samples.push(measured);
    expect(measured.traveled).toBeGreaterThan(1250);
    // Two 5x5 windows can overlap partially when the riders straddle a chunk edge.
    expect(measured.activeChunks).toBeLessThanOrEqual(49);
    expect(measured.physicsChunks).toBeLessThanOrEqual(50);
    expect(measured.horses).toBeLessThanOrEqual(40);
    expect(measured.savedSlots).toBeLessThanOrEqual(64);
  }
  await info.attach('streaming diagnostics (approximate FPS; informational only)', {
    body: JSON.stringify(samples, null, 2), contentType: 'application/json',
  });
  expect(renderErrors).toEqual([]);
});

test('Number Ranch climbs the upper canyon pass', async ({ page }, info) => {
  const renderErrors: string[] = [];
  page.on('pageerror', error => renderErrors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && /WebGLProgram|Shader Error/i.test(message.text())) renderErrors.push(message.text());
  });
  await startSoloRide(page);

  const ascent = await page.evaluate(async () => {
    const { ranch, terrain } = (window as DebugWindow).__numberRanchWorld!;
    const points = terrain.sideTrails.at(-1)!.slice(3, 12);
    const [start] = points;
    Object.assign(ranch.riders[0].state, { ...start, vx: 0, vy: 0, speed: 0,
      angle: Math.atan2(points[1].y - start.y, points[1].x - start.x) });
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
  expect(renderErrors).toEqual([]);
});

test('Number Ranch eases the camera into Canyonlands and honors the steep terrain tweak', async ({ page }) => {
  await startSoloRide(page);
  const angle = () => page.evaluate(() => (window as DebugWindow).__numberRanchWorld!.effectiveCameraAngle);
  expect(await angle()).toBeCloseTo(55);
  const reposition = (destination: 'scrubland' | 'canyonlands') => page.evaluate(region => {
    const { ranch, terrain } = (window as DebugWindow).__numberRanchWorld!;
    const town = terrain.townFor(region);
    Object.assign(ranch.riders[0].state, { x: town.x + 500, y: town.y, angle: 0, vx: 0, vy: 0, speed: 0 });
  }, destination);

  await reposition('canyonlands');
  await expect.poll(angle).toBeGreaterThan(60);
  await expect.poll(angle, { timeout: 10_000 }).toBeCloseTo(78.33, 1);
  await tapPad(page, 0, 9);
  await page.getByRole('tab', { name: 'Tweaks' }).click();
  const lift = page.getByRole('slider', { name: 'Steep terrain camera lift' });
  await expect(lift).toHaveAttribute('aria-valuetext', '67%');
  await lift.press('Home');
  await expect.poll(angle).toBeCloseTo(55, 1);
  await page.getByRole('button', { name: 'Reset ride tweaks' }).click();
  await expect.poll(angle).toBeCloseTo(78.33, 1);
  const area = page.getByRole('slider', { name: 'Region area' });
  await expect(area).toHaveAttribute('aria-valuetext', '200%');
  await expect(page.getByRole('slider', { name: 'River width' })).toBeVisible();
  await expect(page.getByRole('slider', { name: 'Lake and sea coverage' })).toBeVisible();
  await expect(page.getByLabel('World streaming metrics')).toContainText('terrain chunks');
  await page.getByRole('button', { name: 'Resume' }).click();
  await reposition('scrubland');
  await expect.poll(angle, { timeout: 10_000 }).toBeCloseTo(55, 1);

  await tapPad(page, 0, 9);
  await page.getByRole('tab', { name: 'Tweaks' }).click();
  await area.press('Home');
  await expect(area).toHaveAttribute('aria-valuetext', '100%');
  const regionSize = () => page.evaluate(() => (window as DebugWindow).__numberRanchWorld!.terrain.regionSize);
  expect(await regionSize()).toBe(70_711);
  await page.getByRole('button', { name: 'Restart ride' }).click();
  await expect.poll(regionSize).toBe(50_000);
});


test('Number Ranch crosses a north-road bridge and shows the next biome', async ({ page }) => {
  await startSoloRide(page);
  const regionName = page.getByRole('status', { name: 'Current region' });
  await expect(regionName).toHaveText('Scrubland');

  const bridgeY = await page.evaluate(() => {
    const { ranch, terrain } = (window as DebugWindow).__numberRanchWorld!;
    const { x, y } = terrain.townFor('scrubland');
    const bridgeY = Array.from({ length: 100 }, (_, i) => y - 2000 - i * 60)
      .find(at => terrain.waterAt(x, at) === 'bridge');
    if (bridgeY === undefined) throw new Error('No north-road bridge near the ranch');
    // Line up with the northbound road at the center of town. From here the
    // horse travels the entire approach under normal controller input.
    Object.assign(ranch.riders[0].state, { x, y, angle: -Math.PI / 2, speed: 0, vx: 0, vy: 0 });
    return bridgeY;
  });
  const rideNorthPast = async (y: number, timeout = 5000) => {
    await setPad(page, 0, { axes: { 1: -1 } });
    await expect.poll(() => page.evaluate(() => (window as DebugWindow).__numberRanchWorld!.ranch.riders[0].state.y), { timeout })
      .toBeLessThan(y);
    await setPad(page, 0, { axes: { 1: 0 } });
  };
  await rideNorthPast(bridgeY - 510, 55_000);

  const edge = await page.evaluate(() => {
    const { ranch, terrain } = (window as DebugWindow).__numberRanchWorld!;
    const { x, y } = terrain.townFor('scrubland');
    let edge = y - terrain.regionSize * .35;
    while (edge > y - terrain.regionSize && terrain.regionAt(x, edge) === 'scrubland') edge -= 30;
    if (edge <= y - terrain.regionSize) throw new Error('No Canyonlands north of the starting ranch');
    Object.assign(ranch.riders[0].state, { x, y: edge + 370, angle: -Math.PI / 2, speed: 0, vx: 0, vy: 0 });
    return edge;
  });
  await rideNorthPast(edge);
  await expect(regionName).toHaveText('Canyonlands');
});
