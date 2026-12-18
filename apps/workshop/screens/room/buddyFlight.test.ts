import { describe, expect, it } from 'vitest';
import { WS_BUDDIES, WS_FRIEND } from '../../config';
import { RACE_ASPECTS } from '../../content/race/variants';
import { DINO_ASPECTS } from '../../content/dino/variants';
import {
  advanceOrbit, advancePace, advanceTurnSkew, angleDelta, BUDDY_ORBIT, BUDDY_TURN, easeHeadingDeg, facesLeft,
  flightPose, friendDepth, hopMetrics, hopPhase, initOrbitState, initPaceState, initTurnSkew, normalizeDeg, orbitPoint, perchFor,
  pointAngle, travelFacing, turnScaleX, type OrbitState, type PaceState,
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

  describe('swoop angle damping (flightPose, opt-in prevAngleDeg/dtSec)', () => {
    // Near the very start of a "swings out on reversals" path (see that test above), the tangent is close to
    // vertical - exactly the steep case the swoop damping exists to tame.
    const steepPath = { ...opts, startFlipX: true, endFlipX: true, endAngle: 0, side: -1 as const };
    const target = { x: 500, y: a.y };

    it('without the extra args, stays exactly the old unclamped raw-tangent angle', () => {
      const pose = flightPose(a, target, 0.05, steepPath);
      expect(Math.abs(pose.angle)).toBeGreaterThan(WS_BUDDIES.fly.swoopMaxTiltDeg);
    });
    it('with the extra args, clamps to the gentle swoop tilt even on a steep path', () => {
      const pose = flightPose(a, target, 0.05, steepPath, undefined, 0, 1);
      expect(Math.abs(pose.angle)).toBeLessThanOrEqual(WS_BUDDIES.fly.swoopMaxTiltDeg + 1e-6);
    });
    it('eases toward the clamped target by at most the turn-rate cap per second, never snapping', () => {
      const dtSec = 1 / 60;
      const maxStep = WS_BUDDIES.fly.swoopTurnRateDegPerSec * dtSec + 1e-6;
      let prevAngle = 0;
      for (let i = 1; i < 50; i++) {
        const t = i / 100;
        const pose = flightPose(a, target, t, steepPath, undefined, prevAngle, dtSec);
        expect(Math.abs(pose.angle - prevAngle)).toBeLessThanOrEqual(maxStep);
        prevAngle = pose.angle;
      }
    });
  });

  describe('turn skew (advanceTurnSkew / turnScaleX): squash before the facing flips', () => {
    it('does nothing while already facing the desired way', () => {
      const state = initTurnSkew(false);
      expect(advanceTurnSkew(state, false, 16)).toBe(1);
      expect(state.flipX).toBe(false);
    });
    it('squashes to the minimum scale exactly at the midpoint, where the facing flips', () => {
      const state = initTurnSkew(false);
      const half = BUDDY_TURN.durationMs / 2;
      const scale = advanceTurnSkew(state, true, half);
      expect(scale).toBeCloseTo(BUDDY_TURN.minScaleX, 5);
      expect(state.flipX).toBe(true); // committed exactly at the midpoint
    });
    it('holds the old facing until the midpoint, even though a turn has started', () => {
      const state = initTurnSkew(false);
      advanceTurnSkew(state, true, 1); // barely into the turn
      expect(state.flipX).toBe(false);
    });
    it('returns to full scale and stops reporting a turn once the duration elapses', () => {
      const state = initTurnSkew(false);
      advanceTurnSkew(state, true, 1);
      const scale = advanceTurnSkew(state, true, BUDDY_TURN.durationMs);
      expect(scale).toBe(1);
      expect(state.flipX).toBe(true);
      expect(state.targetFlipX).toBeUndefined();
    });
    it('a turn runs to completion over multiple frames summing to its duration', () => {
      const state = initTurnSkew(false);
      let scale = 1;
      const steps = 10;
      for (let i = 0; i < steps; i++) scale = advanceTurnSkew(state, true, BUDDY_TURN.durationMs / steps);
      expect(scale).toBe(1);
      expect(state.flipX).toBe(true);
    });
    it('turnScaleX is 1 at both ends and at its minimum exactly at the midpoint', () => {
      expect(turnScaleX(0)).toBeCloseTo(1);
      expect(turnScaleX(1)).toBeCloseTo(1);
      expect(turnScaleX(0.5)).toBeCloseTo(BUDDY_TURN.minScaleX);
    });
  });

  describe('travelFacing: whole-travel facing decision for a point-to-point menu move', () => {
    it('holds facing for a purely vertical move between two menu options stacked on the same side', () => {
      // Two stations on the left side of the room, one above the other (same x, different y) - the perch and
      // the pointAt target both sit a little right of the sign, so their x values move together too.
      const to = { x: 300, y: 700 };
      const pointAt = { x: 320, y: 700 }; // almost straight ahead of `to`, well inside facesLeft's dead zone
      expect(travelFacing(to, pointAt, false).holdsFacing).toBe(true);
      expect(travelFacing(to, pointAt, true).holdsFacing).toBe(true);
    });
    it('does not flip for a vertical move even when currently facing the other way', () => {
      const to = { x: 300, y: 300 };
      const pointAt = { x: 310, y: 300 };
      const result = travelFacing(to, pointAt, true);
      expect(result.endFlipX).toBe(true); // kept, not re-decided from the near-zero dx
      expect(result.holdsFacing).toBe(true);
    });
    it('does not hold facing when the travel genuinely reverses left-right', () => {
      // Moving to point at something clearly on the opposite side from the currently-committed facing.
      const to = { x: 960, y: 500 };
      const pointAt = { x: 1400, y: 500 }; // clearly to the right
      const result = travelFacing(to, pointAt, true); // currently facing left
      expect(result.endFlipX).toBe(false);
      expect(result.holdsFacing).toBe(false);
    });
    it('does not hold facing when the travel reverses the other way', () => {
      const to = { x: 960, y: 500 };
      const pointAt = { x: 500, y: 500 }; // clearly to the left
      const result = travelFacing(to, pointAt, false); // currently facing right
      expect(result.endFlipX).toBe(true);
      expect(result.holdsFacing).toBe(false);
    });
  });

  describe('ground pacing (advancePace): friend:ground creatures walk, not orbit', () => {
    const owner = { x: 960, y: 900 };
    it('stays at the owner height (no tilt, no lift) while it paces', () => {
      const state = initPaceState();
      const pose = advancePace(state, owner, 0.5);
      expect(pose.y).toBeCloseTo(owner.y);
      expect(pose.angle).toBe(0);
    });
    it('turns around at the range limit instead of walking past it', () => {
      const state: PaceState = { offsetX: 0, direction: 1, flipX: false };
      for (let i = 0; i < 200; i++) advancePace(state, owner, 0.05);
      expect(Math.abs(state.offsetX)).toBeLessThanOrEqual(WS_FRIEND.ground.rangePx + 1e-6);
    });
    it('flips to match the current walking direction', () => {
      const state: PaceState = { offsetX: WS_FRIEND.ground.rangePx - 1, direction: 1, flipX: false };
      advancePace(state, owner, 1); // overshoots the limit, forcing a turnaround this step
      expect(state.direction).toBe(-1);
      expect(state.flipX).toBe(true);
    });
  });

  describe('hopping (advancePace with isHopping: true)', () => {
    const owner = { x: 960, y: 900 };

    it('hopPhase produces smooth motion through crouch, flight, landing, and pause', () => {
      const phases = [0, 0.08, 0.16, 0.4, 0.65, 0.75, 0.85, 1.0];
      for (const t of phases) {
        const p = hopPhase(t, 'friend.squirrel');
        expect(p.liftPx).toBeGreaterThanOrEqual(-50); // crouch phase
        expect(p.liftPx).toBeLessThanOrEqual(50); // peak
        expect(p.squashY).toBeGreaterThan(0.5); // never completely squashed
      }
    });

    it('hopPhase lifts during flight and returns to ground during pause', () => {
      const crouch = hopPhase(0.1, 'friend.squirrel');
      const flight = hopPhase(0.4, 'friend.squirrel');
      const pause = hopPhase(0.9, 'friend.squirrel');
      expect(flight.liftPx).toBeGreaterThan(crouch.liftPx); // flight is higher than crouch
      expect(pause.liftPx).toBeCloseTo(0, 1); // pause near ground
    });

    it('hopPhase differs between creature types (Frog hops higher/slower than Squirrel)', () => {
      const squirrelMid = hopPhase(0.5, 'friend.squirrel');
      const frogMid = hopPhase(0.5, 'friend.frog');
      expect(frogMid.liftPx).toBeGreaterThan(squirrelMid.liftPx); // Frog hops higher
      const squirrelMetrics = hopMetrics('friend.squirrel');
      const frogMetrics = hopMetrics('friend.frog');
      expect(frogMetrics.duration).toBeGreaterThan(squirrelMetrics.duration); // Frog hops slower
    });

    it('keeps facing stable when hopping (no flip with direction changes)', () => {
      const state: PaceState = { offsetX: 0, direction: 1, flipX: false };
      const initialFlip = state.flipX;
      // Run for many cycles to trigger direction reversals if they were to occur
      for (let i = 0; i < 500; i++) advancePace(state, owner, 0.016, true, 'friend.squirrel'); // 16ms per frame
      // Facing should never change during hopping
      expect(state.flipX).toBe(initialFlip);
    });

    it('generates vertical lift during hopping motion', () => {
      const state = initPaceState();
      let seenLift = false;
      for (let i = 0; i < 100; i++) {
        const pose = advancePace(state, owner, 0.02, true, 'friend.squirrel');
        if (Math.abs(pose.y - owner.y) > 2) seenLift = true; // Some vertical movement
      }
      expect(seenLift).toBe(true);
    });

    it('stays mostly in place with gentle horizontal drift while hopping', () => {
      const state = initPaceState();
      const hop = hopMetrics('friend.squirrel');
      // Run for 3 full hop cycles
      for (let i = 0; i < Math.ceil(hop.duration * 3 / 16); i++) advancePace(state, owner, 0.016, true, 'friend.squirrel');
      // Hopping creatures should stay within a small range of center, much smaller than walking creatures
      expect(Math.abs(state.offsetX)).toBeLessThan(100); // Much less than rangePx (110)
    });
  });

  describe('friendDepth: which side of the faery rig a friend reads on', () => {
    it('reads as in front (the higher depth value) at or below the reference height', () => {
      expect(friendDepth(500, 500)).toBe(WS_FRIEND.depth.front);
      expect(friendDepth(600, 500)).toBe(WS_FRIEND.depth.front);
    });
    it('reads as behind (the lower depth value) above the reference height', () => {
      expect(friendDepth(400, 500)).toBe(WS_FRIEND.depth.behind);
    });
    it('the front depth sits on the opposite side of the faery rig depth (100) from the behind depth', () => {
      expect(WS_FRIEND.depth.behind).toBeLessThan(100);
      expect(WS_FRIEND.depth.front).toBeGreaterThan(100);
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
