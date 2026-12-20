import { describe, expect, it } from 'vitest';
import { heading, stepRider, stepRiderDirection, wrapAngle, type RiderState, type RiderTuning } from './rider';

const cfg: RiderTuning = { maxSpeed: 600, maxReverseSpeed: 200, accel: 2000, stopDecel: 3000, turnRateRad: 2.6 };
const start = (over: Partial<RiderState> = {}): RiderState => ({ x: 0, y: 0, angle: 0, speed: 0, vx: 0, vy: 0, ...over });
const still = { turn: 0, throttle: 0 };

describe('wrapAngle', () => {
  it('keeps angles in (-PI, PI]', () => {
    expect(wrapAngle(Math.PI * 3)).toBeCloseTo(Math.PI, 5);
    expect(wrapAngle(-Math.PI * 3)).toBeCloseTo(Math.PI, 5);
    expect(wrapAngle(0.4)).toBeCloseTo(0.4, 5);
  });
});

describe('stepRider', () => {
  it('stays still with no input', () => {
    const s = stepRider(start(), still, 1 / 60, cfg);
    expect(s.x).toBeCloseTo(0, 5);
    expect(s.y).toBeCloseTo(0, 5);
    expect(s.vx).toBeCloseTo(0, 5);
    expect(s.angle).toBeCloseTo(0, 5);
  });

  it('accelerates forward along its heading, not along the stick', () => {
    let s = start({ angle: Math.PI / 2 }); // facing +y (down)
    for (let i = 0; i < 120; i++) s = stepRider(s, { turn: 0, throttle: 1 }, 1 / 60, cfg);
    expect(s.vy).toBeCloseTo(cfg.maxSpeed, 0);
    expect(s.vx).toBeCloseTo(0, 3);
    expect(s.y).toBeGreaterThan(0);
  });

  it('keeps a turn after the stick is released (heading persists)', () => {
    let s = start();
    for (let i = 0; i < 30; i++) s = stepRider(s, { turn: 1, throttle: 0 }, 1 / 60, cfg);
    const turned = s.angle;
    expect(turned).toBeGreaterThan(0.5);
    for (let i = 0; i < 30; i++) s = stepRider(s, still, 1 / 60, cfg);
    expect(s.angle).toBeCloseTo(turned, 5);
  });

  it('turns in place while stopped (kid-forgiving, no minimum speed)', () => {
    const s = stepRider(start(), { turn: -1, throttle: 0 }, 1 / 60, cfg);
    expect(s.angle).toBeCloseTo(-cfg.turnRateRad / 60, 5);
    expect(Math.hypot(s.vx, s.vy)).toBeCloseTo(0, 5);
  });

  it('caps the turn rate (no spin-out)', () => {
    const s = stepRider(start({ angle: 0.2 }), { turn: 5, throttle: 0 }, 1 / 60, cfg);
    expect(wrapAngle(s.angle - 0.2)).toBeCloseTo(cfg.turnRateRad / 60, 5);
  });

  it('never exceeds maxSpeed', () => {
    let s = start();
    for (let i = 0; i < 300; i++) s = stepRider(s, { turn: 0.3, throttle: 1 }, 1 / 60, cfg);
    expect(Math.hypot(s.vx, s.vy)).toBeLessThanOrEqual(cfg.maxSpeed + 1e-6);
  });

  it('backs up more slowly than it drives forward', () => {
    let s = start();
    for (let i = 0; i < 300; i++) s = stepRider(s, { turn: 0, throttle: -1 }, 1 / 60, cfg);
    expect(s.vx).toBeCloseTo(-cfg.maxReverseSpeed, 0);
  });

  it('stops quickly (faster than it accelerates) when the throttle is released', () => {
    let s = start({ speed: cfg.maxSpeed });
    s = stepRider(s, still, 0.05, cfg);
    expect(s.speed).toBeCloseTo(cfg.maxSpeed - cfg.stopDecel * 0.05, 5);
  });

  it('never reverses past zero when decelerating in one step (no overshoot oscillation)', () => {
    const s = stepRider(start({ speed: 5 }), still, 1, cfg);
    expect(s.speed).toBe(0);
    expect(s.vx).toBe(0);
  });

  it('keeps commanded speed when a collision cancelled the realized velocity (anti-sticky)', () => {
    // A wall slide zeroed vx/vy last frame. Commanded speed must survive, so steering off the wall
    // resumes at full speed instead of compounding a per-frame loss into a crawl.
    const s = stepRider(start({ speed: cfg.maxSpeed, vx: 0, vy: 0 }), { turn: 0, throttle: 1 }, 1 / 60, cfg);
    expect(s.speed).toBeCloseTo(cfg.maxSpeed, 5);
    expect(Math.hypot(s.vx, s.vy)).toBeCloseTo(cfg.maxSpeed, 5);
  });

  it('is deterministic for the same inputs', () => {
    const a = stepRider(start({ x: 3, y: 4, angle: 0.5 }), { turn: 0.3, throttle: -0.4 }, 1 / 60, cfg);
    const b = stepRider(start({ x: 3, y: 4, angle: 0.5 }), { turn: 0.3, throttle: -0.4 }, 1 / 60, cfg);
    expect(a).toEqual(b);
  });
});

describe('heading', () => {
  it('is a unit vector along the rider angle', () => {
    const h = heading({ x: 0, y: 0, angle: Math.PI, speed: 0, vx: 0, vy: 0 });
    expect(h.x).toBeCloseTo(-1, 5);
    expect(h.y).toBeCloseTo(0, 5);
  });
});

describe('stepRiderDirection', () => {
  it('moves screen-up and screen-right independent of the old facing', () => {
    let up = start({ angle: Math.PI / 2 });
    let right = start({ angle: -Math.PI / 2 });
    for (let i = 0; i < 120; i++) {
      up = stepRiderDirection(up, { x: 0, y: -1 }, 1 / 60, cfg);
      right = stepRiderDirection(right, { x: 1, y: 0 }, 1 / 60, cfg);
    }
    expect(up.vy).toBeLessThan(-cfg.maxSpeed + 1);
    expect(Math.abs(up.vx)).toBeLessThan(1);
    expect(right.vx).toBeGreaterThan(cfg.maxSpeed - 1);
    expect(Math.abs(right.vy)).toBeLessThan(1);
  });

  it('accelerates and brakes gradually, then turns rapidly but smoothly on reversal', () => {
    const first = stepRiderDirection(start(), { x: 1, y: 0 }, 1 / 60, cfg);
    expect(first.speed).toBeGreaterThan(0);
    expect(first.speed).toBeLessThan(cfg.maxSpeed / 10);
    let fast = start({ angle: 0, speed: cfg.maxSpeed });
    fast = stepRiderDirection(fast, { x: 0, y: 1 }, 1 / 60, cfg);
    expect(fast.angle).toBeGreaterThan(0);
    expect(fast.angle).toBeLessThan(Math.PI / 2);
    expect(fast.speed).toBeLessThan(cfg.maxSpeed);
    expect(fast.speed).toBeGreaterThan(0);
    let stopped = fast;
    for (let i = 0; i < 120; i++) stopped = stepRiderDirection(stopped, undefined, 1 / 60, cfg);
    expect(stopped.speed).toBe(0);
  });
});
