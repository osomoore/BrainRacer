import { describe, expect, it } from 'vitest';
import { stepRider, wrapAngle, type RiderState, type RiderTuning } from './rider';

const cfg: RiderTuning = { maxSpeed: 600, accel: 2000, stopDecel: 3000, turnMinSpeed: 10, turnRateMaxRad: 8 };
const start = (over: Partial<RiderState> = {}): RiderState => ({ x: 0, y: 0, angle: 0, vx: 0, vy: 0, ...over });

describe('wrapAngle', () => {
  it('keeps angles in (-PI, PI]', () => {
    expect(wrapAngle(Math.PI * 3)).toBeCloseTo(Math.PI, 5);
    expect(wrapAngle(-Math.PI * 3)).toBeCloseTo(Math.PI, 5);
    expect(wrapAngle(0.4)).toBeCloseTo(0.4, 5);
  });
});

describe('stepRider', () => {
  it('stays still with no input', () => {
    const s = stepRider(start(), { x: 0, y: 0 }, 1 / 60, cfg);
    expect(s.x).toBeCloseTo(0, 5);
    expect(s.y).toBeCloseTo(0, 5);
    expect(s.vx).toBeCloseTo(0, 5);
  });

  it('accelerates toward max speed in the stick direction', () => {
    let s = start();
    for (let i = 0; i < 120; i++) s = stepRider(s, { x: 1, y: 0 }, 1 / 60, cfg);
    expect(s.vx).toBeCloseTo(cfg.maxSpeed, 0);
    expect(s.vy).toBeCloseTo(0, 3);
    expect(s.x).toBeGreaterThan(0);
  });

  it('never exceeds maxSpeed even with a diagonal unit-ish input', () => {
    let s = start();
    for (let i = 0; i < 300; i++) s = stepRider(s, { x: 1, y: 1 }, 1 / 60, cfg);
    expect(Math.hypot(s.vx, s.vy)).toBeLessThanOrEqual(cfg.maxSpeed + 1e-6);
  });

  it('stops quickly (faster than it accelerates) when the stick is released', () => {
    let s = start({ vx: cfg.maxSpeed, vy: 0 });
    s = stepRider(s, { x: 0, y: 0 }, 0.05, cfg);
    expect(s.vx).toBeCloseTo(cfg.maxSpeed - cfg.stopDecel * 0.05, 5);
  });

  it('never reverses past zero when decelerating in one step (no overshoot oscillation)', () => {
    let s = start({ vx: 5, vy: 0 }); // small residual speed, below one decel step
    s = stepRider(s, { x: 0, y: 0 }, 1, cfg); // a huge dt relative to the remaining speed
    expect(s.vx).toBe(0);
  });

  it('turns facing to follow velocity direction, capped by turnRateMaxRad (no spin-out)', () => {
    let s = start({ angle: 0, vx: 0, vy: 0 });
    // Get moving to the right first.
    for (let i = 0; i < 60; i++) s = stepRider(s, { x: 1, y: 0 }, 1 / 60, cfg);
    expect(s.angle).toBeCloseTo(0, 1);
    // Now snap the stick to straight up: facing should follow gradually, not instantly.
    const before = s.angle;
    s = stepRider(s, { x: 0, y: -1 }, 1 / 60, cfg);
    const maxStep = cfg.turnRateMaxRad * (1 / 60);
    expect(Math.abs(wrapAngle(s.angle - before))).toBeLessThanOrEqual(maxStep + 1e-6);
  });

  it('does not turn while effectively stationary (turnMinSpeed)', () => {
    // A tiny dt means the velocity step is far below turnMinSpeed, so facing must not jump yet.
    const s = stepRider(start({ angle: 1.2, vx: 1, vy: 0 }), { x: 0, y: 1 }, 0.001, cfg);
    expect(s.angle).toBeCloseTo(1.2, 5);
  });

  it('is deterministic for the same inputs', () => {
    const a = stepRider(start({ x: 3, y: 4, angle: 0.5 }), { x: 0.3, y: -0.4 }, 1 / 60, cfg);
    const b = stepRider(start({ x: 3, y: 4, angle: 0.5 }), { x: 0.3, y: -0.4 }, 1 / 60, cfg);
    expect(a).toEqual(b);
  });
});
