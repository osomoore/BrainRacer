import { describe, expect, it } from 'vitest';
import { WS_BUDDIES } from '../../config';
import { RACE_ASPECTS } from '../../content/race/variants';
import { DINO_ASPECTS } from '../../content/dino/variants';
import {
  advanceOrbit, angleDelta, BUDDY_ORBIT, easeHeadingDeg, facesLeft, flightPose, initOrbitState, normalizeDeg,
  orbitPoint, perchFor, pointAngle, type OrbitState,
} from './buddyFlight';
import { rectsOverlap, roomLayout, type LayoutKind } from './layout';

const a = { x: 100, y: 500 };
const b = { x: 700, y: 300 };
const opts = { startAngle: 0, startFlipX: false, endAngle: -10, endFlipX: false };

describe('buddy flight', () => {
  it('starts at the start and ends at the end with the end angle', () => {
    const s = flightPose(a, b, 0, { ...opts, side: 1 });
    const e = flightPose(a, b, 1, { ...opts, side: 1 });
    expect(s.x).toBeCloseTo(a.x); expect(s.y).toBeCloseTo(a.y);
    expect(e.x).toBeCloseTo(b.x); expect(e.y).toBeCloseTo(b.y); expect(e.angle).toBeCloseTo(-10);
  });
  it('curves away from the straight line and mirrors with the side', () => {
    const l = flightPose(a, b, 0.5, { ...opts, side: 1 });
    const r = flightPose(a, b, 0.5, { ...opts, side: -1 });
    const cross = (p: { x: number; y: number }) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    expect(Math.abs(cross(l))).toBeGreaterThan(1000);
    expect(Math.sign(cross(l))).toBe(-Math.sign(cross(r)));
  });
  it('swings out on reversals at both ends and follows the tangent nose-first', () => {
    const target = { x: 500, y: a.y };
    const pose = (t: number) => flightPose(a, target, t, { ...opts, startFlipX: true, endFlipX: true, endAngle: 0, side: -1 });
    expect(pose(0.02).x).toBeLessThan(a.x);
    expect(pose(0.98).x).toBeGreaterThan(target.x);
    for (let i = 1; i < 100; i++) {
      const t = i / 100;
      const p = pose(t), before = pose(t - 0.00001), after = pose(t + 0.00001);
      const radians = p.angle * Math.PI / 180;
      const dot = (after.x - before.x) * Math.cos(radians) + (after.y - before.y) * Math.sin(radians);
      expect((p.flipX ? -dot : dot) / Math.hypot(after.x - before.x, after.y - before.y)).toBeCloseTo(1, 5);
    }
  });
  it('points up, down and sideways in either facing', () => {
    const o = { x: 500, y: 500 };
    expect(pointAngle(o, { x: 800, y: 500 }, false)).toBeCloseTo(0);
    expect(pointAngle(o, { x: 800, y: 200 }, false)).toBeLessThan(0);
    expect(pointAngle(o, { x: 800, y: 800 }, false)).toBeGreaterThan(0);
    expect(pointAngle(o, { x: 200, y: 200 }, true)).toBeGreaterThan(0);
    expect(pointAngle(o, { x: 200, y: 800 }, true)).toBeLessThan(0);
    expect(pointAngle(o, { x: 500, y: 0 }, false)).toBe(-WS_BUDDIES.fly.maxTiltDeg);
  });
  it('faces left only when the target is clearly left', () => {
    expect(facesLeft({ x: 500, y: 0 }, { x: 100, y: 0 }, false)).toBe(true);
    expect(facesLeft({ x: 500, y: 0 }, { x: 505, y: 90 }, true)).toBe(true);
  });
  it('holds the previous mid-flight flip through a near-vertical wobble instead of flickering', () => {
    // A path whose tangent is briefly almost straight up: without hysteresis the raw vx sign could flip back and
    // forth with floating-point noise; with the previous flip supplied it should hold steady.
    const nearVertical = { x: 500, y: 500 };
    const target = { x: 500.01, y: 300 }; // b almost directly above a: tangents near the midpoint are near-vertical
    const withoutHistory = flightPose(nearVertical, target, 0.5, { ...opts, side: 1 });
    const held = flightPose(nearVertical, target, 0.5, { ...opts, side: 1 }, !withoutHistory.flipX);
    expect(held.flipX).toBe(!withoutHistory.flipX);
  });
  it('re-decides the flip once the tangent is decisively to one side, regardless of history', () => {
    const a = { x: 100, y: 500 }, b = { x: 700, y: 300 };
    const raw = flightPose(a, b, 0.5, { ...opts, side: 1 });
    const withOppositeHistory = flightPose(a, b, 0.5, { ...opts, side: 1 }, !raw.flipX);
    expect(withOppositeHistory.flipX).toBe(raw.flipX);
  });

  describe('orbit (idle "follows its owner around")', () => {
    const owner = { x: 960, y: 540 };

    it('angleDelta takes the short way across the 0/360 wrap', () => {
      expect(angleDelta(359, 1)).toBeCloseTo(2);
      expect(angleDelta(1, 359)).toBeCloseTo(-2);
      expect(angleDelta(10, 350)).toBeCloseTo(-20);
      expect(angleDelta(0, 170)).toBeCloseTo(170); // short way; exactly 180 apart is the one ambiguous case (either sign is "shortest")
    });
    it('easeHeadingDeg moves toward the target by at most the step limit, the short way around the wrap', () => {
      expect(easeHeadingDeg(359, 1, 50)).toBeCloseTo(361); // +2 the short way, not -358
      expect(easeHeadingDeg(0, 10, 3)).toBeCloseTo(3); // clamped by the step limit
      expect(easeHeadingDeg(5, 5, 3)).toBeCloseTo(5); // already there: no overshoot
    });
    it('sits on the lifted ellipse around the owner at every angle', () => {
      for (let a = 0; a < 360; a += 15) {
        const p = orbitPoint(owner, a);
        const nx = (p.x - owner.x) / BUDDY_ORBIT.radiusX;
        const ny = (p.y - (owner.y - BUDDY_ORBIT.liftPx)) / BUDDY_ORBIT.radiusY;
        expect(nx * nx + ny * ny).toBeCloseTo(1, 5);
      }
    });
    it('keeps circling: the angle advances every tick and wraps cleanly past 360 back to 0', () => {
      const state = initOrbitState(350);
      for (let i = 0; i < 20; i++) advanceOrbit(state, owner, 0.05, 1);
      expect(state.angleDeg).toBeGreaterThanOrEqual(0);
      expect(state.angleDeg).toBeLessThan(360);
    });
    it('hurries through the front arc: angular speed there is faster than on the back of the loop', () => {
      const front = initOrbitState(0);
      const back = initOrbitState(180);
      const dt = 0.01;
      const beforeFront = front.angleDeg, beforeBack = back.angleDeg;
      advanceOrbit(front, owner, dt, 1);
      advanceOrbit(back, owner, dt, 1);
      const frontStep = Math.abs(angleDelta(beforeFront, front.angleDeg));
      const backStep = Math.abs(angleDelta(beforeBack, back.angleDeg));
      expect(frontStep).toBeGreaterThan(backStep);
    });
    it('the displayed heading never jumps more than the per-tick turn-rate cap, all the way around the loop, including across the angle wrap', () => {
      const state = initOrbitState(0);
      const dt = 1 / 60;
      const maxStep = BUDDY_ORBIT.turnRateDegPerSec * dt + 1e-6; // small slack for floating point
      let prevHeading = state.headingDeg;
      // One full revolution's worth of ticks at the base speed, comfortably covering the 0/360 wrap at least once.
      const ticks = Math.ceil(360 / BUDDY_ORBIT.speedDegPerSec / dt) * 2;
      for (let i = 0; i < ticks; i++) {
        const pose = advanceOrbit(state, owner, dt, 1);
        const step = Math.abs(pose.angle - prevHeading);
        expect(step).toBeLessThanOrEqual(maxStep);
        prevHeading = pose.angle;
      }
    });
    it('does not flicker the mirror while passing nearly straight over or under the owner', () => {
      // Drive the angle right across the top of the loop (90deg, where the horizontal tangent is near zero) in
      // fine steps and check flipX never toggles more than once across the crossing.
      const state: OrbitState = { angleDeg: 80, headingDeg: 0, flipX: false };
      let flips = 0;
      let last = state.flipX;
      for (let a = 80; a <= 100; a += 0.5) {
        state.angleDeg = normalizeDeg(a);
        const pose = advanceOrbit(state, owner, 0, 1);
        if (pose.flipX !== last) { flips++; last = pose.flipX; }
      }
      expect(flips).toBeLessThanOrEqual(1);
    });
  });

  for (const kind of ['wide', 'tall'] as LayoutKind[]) for (const [name, aspects] of [['race', RACE_ASPECTS], ['dino', DINO_ASPECTS]] as const) {
    it(`${kind}/${name}: perch never covers its tile and stays in the pane`, () => {
      const L = roomLayout(kind, aspects.map((x) => x.id));
      const tiles = [...L.stations, L.buddyStation, L.board];
      const size = L.buddy.size;
      for (const t of tiles) {
        const p = perchFor(t, L.size, size, tiles);
        const box = { x: p.x, y: p.y, w: size, h: size };
        expect(rectsOverlap(box, t)).toBe(false);
        expect(p.x - size / 2).toBeGreaterThanOrEqual(-0.5);
        expect(p.x + size / 2).toBeLessThanOrEqual(L.size.w + 0.5);
        expect(p.y - size / 2).toBeGreaterThanOrEqual(-0.5);
        expect(p.y + size / 2).toBeLessThanOrEqual(L.size.h + 0.5);
      }
    });
  }
});
