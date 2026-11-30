import { describe, expect, it } from 'vitest';
import { STUNT_CAR } from '../../config';
import { type PieceState, clampSpeed, fitScale, kindOfAspect, launchFor, mulberry32, spinDelta, stepPiece, unwrapAngle } from './math';

describe('car math', () => {
  it('fit scale makes any rig the same height', () => {
    for (const h of [80, 140, 260]) expect(h * fitScale(108, h)).toBeCloseTo(108);
    expect(fitScale(100, 0)).toBe(1);
  });
  it('unwrapAngle keeps a loop continuous', () => {
    let a = 0;
    for (let i = 1; i <= 100; i++) {
      const next = unwrapAngle(a, ((i * 0.1) % (2 * Math.PI)));
      expect(Math.abs(next - a)).toBeLessThan(0.2);
      a = next;
    }
    expect(a).toBeCloseTo(10, 5);
    expect(unwrapAngle(3.1, -3.1)).toBeCloseTo(2 * Math.PI - 3.1);
  });
  it('spin is distance over radius', () => { expect(spinDelta(50, 25)).toBe(2); expect(spinDelta(5, 0)).toBe(0); });
  it('classifies aspects', () => {
    expect(kindOfAspect('wheels')).toBe('wheel');
    expect(kindOfAspect('paint')).toBe('body');
    expect(kindOfAspect(undefined)).toBe('extra');
  });
  it('launch table bounces back, never exceeds max speed, is deterministic', () => {
    for (const kind of ['body', 'wheel', 'spring', 'bumper', 'engine', 'extra'] as const) {
      for (const along of [-1, 0, 1]) {
        const l = launchFor(kind, along, { vx: 3000, vy: 200 }, mulberry32(7));
        expect(Math.hypot(l.vx, l.vy)).toBeLessThanOrEqual(STUNT_CAR.maxSpeed + 1e-6);
        expect(l.vy).toBeLessThan(0);
        if (kind !== 'extra' && kind !== 'spring') expect(l.vx).toBeLessThan(0);
        expect(launchFor(kind, along, { vx: 3000, vy: 200 }, mulberry32(7))).toEqual(l);
      }
    }
    expect(launchFor('body', 0, { vx: 0, vy: 0 }, mulberry32(1)).vy).toBeLessThan(0);
  });
  it('pieces stay above the floor, settle, and wheels roll', () => {
    const p: PieceState = { x: 0, y: 800, vx: -400, vy: -500, rot: 0, vr: 0, r: 30, R: 30, bounce: 0.5, roll: true };
    let minGap = Infinity;
    for (let i = 0; i < 180; i++) { stepPiece(p, 1 / 60, 900); minGap = Math.min(minGap, 900 - (p.y + p.r)); }
    expect(minGap).toBeGreaterThanOrEqual(-1e-6);
    expect(p.vy).toBe(0);
    expect(Math.abs(p.vr * p.r - p.vx)).toBeLessThan(1e-6);
    expect(p.x).toBeLessThan(-100);
  });
  it('clampSpeed', () => { const c = clampSpeed(3000, 4000, 1000); expect(Math.hypot(c.vx, c.vy)).toBeCloseTo(1000); });
});
