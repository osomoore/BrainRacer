import { describe, expect, it } from 'vitest';
import { catalogHorse } from '../catalog/catalog';
import { CATALOG_HORSE_MOVEMENT, PROCEDURAL_HORSE, RIDE } from '../config';
import { Rng } from '../../../src/core/rng';
import { SpatialGrid } from './collision';
import { createHorse, radiusForHorse, speedForHorse, startEscape, stepHorse, type HorseTuning } from './horse';
import { emptyTownProgress, mountModifiers } from './progression';
import { stepRiderDirection, stepStamina, type RiderState } from './rider';

const cfg: HorseTuning = {
  radiusBase: 24, radiusPerNumber: 0.2, maxRadius: 60, speedBase: 225, speedPerNumber: 1.5,
  maxSpeed: 440, fleeSpeedMult: 1.18, turnRateRad: 5, grazeSec: [2, 4], walkSec: [1, 3],
  wanderReach: 160, fleeSec: 2, threatRadius: 180, separationRadius: 70, separationStrength: 0.8,
  escapeSec: 3, mass: 2, accel: 1700, stopDecel: 1900,
};

describe('horse AI', () => {
  it('uses catalog body size and speed and keeps the mathematical fallback bounded', () => {
    expect(radiusForHorse(77, cfg)).toBeLessThan(radiusForHorse(10, cfg));
    expect(radiusForHorse(88, cfg)).toBeGreaterThan(radiusForHorse(10, cfg));
    expect(radiusForHorse(999, cfg)).toBe(60);
    expect(speedForHorse(10, cfg)).toBe(cfg.speedBase + 20 * cfg.speedPerNumber);
    expect(speedForHorse(19, cfg)).toBeGreaterThan(speedForHorse(20, cfg));
    expect(speedForHorse(999, cfg)).toBe(440);
  });

  it('lets a starter just gain on #8 but requires intercepting stronger horses', () => {
    const gallop = (number: number) => RIDE.maxSpeed * mountModifiers(emptyTownProgress(), number).speed;
    const escape = (number: number) => speedForHorse(number, PROCEDURAL_HORSE) * PROCEDURAL_HORSE.fleeSpeedMult;
    expect(escape(8)).toBeCloseTo(gallop(8) * 0.90);
    expect(gallop(1) - escape(8)).toBeGreaterThan(0);
    expect(gallop(1) - escape(8)).toBeLessThan(10);
    expect(escape(11)).toBeGreaterThan(gallop(1));
    expect(escape(30) - gallop(8)).toBeGreaterThan(20);
    expect(escape(98) - gallop(8)).toBeGreaterThan(200);
  });

  it('keeps one threat and the same escape pace when a partner approaches from ahead', () => {
    const owner = { x: 300, y: 500, angle: 0, speed: 200, vx: 200, vy: 0 };
    const partner = { ...owner, x: 730, speed: 0, vx: 0 };
    for (const roped of [false, true]) {
      const chase = (riders: RiderState[]) => {
        const rng = new Rng(5);
        const horse = createHorse(rng, 1, 16, { x: 500, y: 500 }, PROCEDURAL_HORSE);
        horse.angle = 0;
        horse.speed = 250;
        horse.ropeOwner = roped ? 0 : null;
        stepHorse(rng, horse, .1, { riders, horseGrid: new SpatialGrid(100),
          worldWidth: 1500, worldHeight: 1500 }, PROCEDURAL_HORSE);
        return horse;
      };
      expect(chase([owner, partner])).toEqual(chase([owner]));
      expect(chase([owner]).vx).toBeGreaterThan(0);
    }
  });

  it('uses the same acceleration, turning and braking as the same untrained mount', () => {
    const mods = mountModifiers(emptyTownProgress(), 19);
    const horse = createHorse(new Rng(5), 1, 19, { x: 500, y: 500 }, PROCEDURAL_HORSE);
    const tuning = { ...RIDE, maxSpeed: speedForHorse(horse.number, PROCEDURAL_HORSE),
      accel: RIDE.accel * mods.acceleration, turnRateRad: RIDE.turnRateRad * mods.turning };
    const context = { riders: [], horseGrid: new SpatialGrid<typeof horse>(100), worldWidth: 3000, worldHeight: 3000 };
    Object.assign(horse, { angle: 0, mode: 'walk', timer: 4, tx: 900, ty: 900 });
    let mounted: RiderState = { x: horse.x, y: horse.y, angle: 0, vx: 0, vy: 0, speed: 0 };
    for (let i = 0; i < 12; i++) {
      const dx = horse.tx - mounted.x, dy = horse.ty - mounted.y;
      const distance = Math.hypot(dx, dy);
      mounted = stepRiderDirection(mounted, { x: dx / distance, y: dy / distance }, 1 / 60, tuning);
      stepHorse(new Rng(5), horse, 1 / 60, context, PROCEDURAL_HORSE);
      expect(horse.speed).toBeCloseTo(mounted.speed);
      expect(horse.angle).toBeCloseTo(mounted.angle);
    }
    horse.mode = 'graze';
    mounted = stepRiderDirection(mounted, undefined, 1 / 60, tuning);
    stepHorse(new Rng(5), horse, 1 / 60, context, PROCEDURAL_HORSE);
    expect(horse.speed).toBeCloseTo(mounted.speed);
    expect(horse.x).toBeCloseTo(mounted.x);
    expect(horse.y).toBeCloseTo(mounted.y);
  });

  it('drains and restores wild stamina at the mounted rates with the same endurance', () => {
    const endurance = { gallopDurationSec: 2, staminaRecoverySec: 4 };
    const tuning = { ...PROCEDURAL_HORSE, endurance };
    const mods = mountModifiers(emptyTownProgress(), 19);
    const horse = createHorse(new Rng(5), 1, 19, { x: 500, y: 500 }, tuning);
    const owner = { x: 100, y: 500, angle: 0, speed: 0, vx: 0, vy: 0 };
    Object.assign(horse, { angle: 0, vx: 200, speed: 200, ropeOwner: 0, stamina: .05 });
    const context = { riders: [owner], horseGrid: new SpatialGrid<typeof horse>(100), worldWidth: 3000, worldHeight: 3000 };
    let expected = stepStamina(.05, true, true, .2, mods.stamina, endurance);
    stepHorse(new Rng(5), horse, .2, context, tuning);
    expect(horse.stamina).toBe(expected);
    expect(horse.winded).toBe(true);
    expected = stepStamina(expected, false, true, .2, mods.stamina, endurance);
    stepHorse(new Rng(5), horse, .2, context, tuning);
    expect(horse.stamina).toBe(expected);
    expect(horse.winded).toBe(true);
    for (let i = 0; i < 7; i++) stepHorse(new Rng(5), horse, .2, context, tuning);
    expect(horse.winded).toBe(false);
  });

  it.each(['escape', 'roped'] as const)('takes a clear lane beside a fence when %s', mode => {
    const rng = new Rng(71);
    const horse = createHorse(rng, 1, 19, { x: 750, y: 450 }, PROCEDURAL_HORSE);
    const owner = { x: 620, y: 450, angle: 0, speed: 0, vx: 0, vy: 0 };
    Object.assign(horse, { mode, angle: 0, timer: 6, tx: 1900, ty: 450, ropeOwner: mode === 'roped' ? 0 : null });
    const horseGrid = new SpatialGrid<typeof horse>(100);
    for (let i = 0; i < 26; i++) {
      stepHorse(rng, horse, 1 / 30, {
        riders: [owner], horseGrid, worldWidth: 1400, worldHeight: 1400,
        openEscapePath: (_, point) => point.x <= 755,
      }, PROCEDURAL_HORSE);
      horse.x = Math.min(horse.x, 755);
    }
    expect(Math.abs(horse.y - 450)).toBeGreaterThan(100);
    expect(horse.speed).toBeGreaterThan(200);
  });

  it('is reproducible for matching seeds', () => {
    const a = createHorse(new Rng(7), 1, 8, { x: 100, y: 100 }, cfg);
    const b = createHorse(new Rng(7), 1, 8, { x: 100, y: 100 }, cfg);
    const riders: RiderState[] = [];
    const gridA = new SpatialGrid<typeof a>(100), gridB = new SpatialGrid<typeof b>(100);
    for (let i = 0; i < 180; i++) {
      gridA.build([a]); gridB.build([b]);
      stepHorse(new Rng(11 + i), a, 1 / 30, { riders, horseGrid: gridA, worldWidth: 1000, worldHeight: 1000 }, cfg);
      stepHorse(new Rng(11 + i), b, 1 / 30, { riders, horseGrid: gridB, worldWidth: 1000, worldHeight: 1000 }, cfg);
      expect([a.x, a.y, a.mode]).toEqual([b.x, b.y, b.mode]);
    }
  });

  it('fleeing and escaping horses stay targetable for immediate re-roping', () => {
    const h = createHorse(new Rng(1), 1, 4, { x: 100, y: 100 }, cfg);
    const grid = new SpatialGrid<typeof h>(100); grid.build([h]);
    stepHorse(new Rng(2), h, 0.1, { riders: [{ x: 90, y: 100, angle: 0, speed: 0, vx: 0, vy: 0 }], horseGrid: grid, worldWidth: 1000, worldHeight: 1000 }, cfg);
    expect(h.mode).toBe('flee'); expect(h.targetable).toBe(true);
    startEscape(h, { x: 100, y: 100 }, new Rng(3), cfg);
    expect(h.mode).toBe('escape'); expect(h.targetable).toBe(true);
    stepHorse(new Rng(4), h, cfg.escapeSec + 0.1, { riders: [], horseGrid: grid, worldWidth: 1000, worldHeight: 1000 }, cfg);
    expect(h.targetable).toBe(true);
  });

  it('accelerates commanded speed separately from realized velocity', () => {
    const h = createHorse(new Rng(6), 1, 4, { x: 100, y: 100 }, cfg);
    h.mode = 'walk'; h.timer = 5; h.tx = 500; h.ty = 100;
    const grid = new SpatialGrid<typeof h>(100); grid.build([h]);
    stepHorse(new Rng(7), h, 0.1, { riders: [], horseGrid: grid, worldWidth: 1000, worldHeight: 1000 }, cfg);
    const [low, high] = CATALOG_HORSE_MOVEMENT.acceleration;
    const rank = catalogHorse(4)!.stats.acceleration;
    expect(h.speed).toBeCloseTo(cfg.accel * 0.1 * (low + (high - low) * rank / 100));
    expect(h.vx).toBeCloseTo(h.speed * Math.cos(h.angle));
  });
});
