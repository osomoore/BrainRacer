/** Pure (Phaser-free) buddy flight maths for the room: a gently looping curved path with the buddy angled along it. */
import { WS_BUDDIES, WS_FRIEND } from '../../config';

export interface FlightPoint { x: number; y: number }
export interface FlightOpts {
  /** +1 / -1: which side the arc bulges to. */
  side: 1 | -1;
  startAngle: number;
  startFlipX: boolean;
  endAngle: number;
  endFlipX: boolean;
}
export interface FlightPose { x: number; y: number; angle: number; flipX: boolean }

const DEG = 180 / Math.PI;

/** Tilt (degrees, sprite faces +x; mirrored when `flipX`) that makes the buddy point from `from` at `target`, clamped for kids' readability. */
export function pointAngle(from: FlightPoint, target: FlightPoint, flipX: boolean): number {
  return tilt(target.x - from.x, target.y - from.y, flipX);
}

/** Clamps `deg` to +/-`maxDeg`. Factored out of `tilt` so the flight swoop's own (tighter) clamp can reuse the
 *  same maths rather than re-deriving it (see `flightPose`'s optional damping below). */
function clampDeg(deg: number, maxDeg: number): number {
  return Math.max(-maxDeg, Math.min(maxDeg, deg));
}

function tilt(dx: number, dy: number, flipX: boolean): number {
  const a = Math.atan2(dy, flipX ? -dx : dx) * DEG;
  return clampDeg(flipX ? -a : a, WS_BUDDIES.fly.maxTiltDeg);
}

/** Whether the buddy faces left when pointing at `target` from `from` (keeps `current` when almost straight above/below). */
export function facesLeft(from: FlightPoint, target: FlightPoint, current: boolean): boolean {
  const dx = target.x - from.x;
  return Math.abs(dx) < WS_BUDDIES.fly.flipDeadPx ? current : dx < 0;
}

export interface TravelFacing { endFlipX: boolean; holdsFacing: boolean }

/**
 * The per-travel facing decision for a point-to-point flight that ends pointing at `pointAt` from its new perch
 * `to` (the room's menu travel between station perches - see `flyBuddy`'s `holdFacing` option). `endFlipX` is
 * decided with the same dead zone `facesLeft` already uses for a single pose, so a perch nearly straight
 * above/below `pointAt` keeps whatever it was already facing. `holdsFacing` is true exactly when that end
 * facing already matches `currentFlipX` - no genuine left-right reversal is needed for this travel - which
 * tells the caller to hold the creature's facing fixed for the WHOLE flight instead of letting `flightPose`'s
 * moment-to-moment tangent decide frame-to-frame. That per-instant tangent can briefly point the "wrong" way
 * mid-arc (the curved path still bulges sideways - see `flightPose`'s doc) even when the overall travel is
 * purely vertical - e.g. two menu options stacked on the same side - which used to read as a flip immediately
 * followed by a flip back rather than a plain back-up. A genuine reversal (different sides) returns
 * `holdsFacing: false`, so the usual per-instant swoop decision still runs and the creature turns naturally.
 */
export function travelFacing(to: FlightPoint, pointAt: FlightPoint, currentFlipX: boolean): TravelFacing {
  const endFlipX = facesLeft(to, pointAt, currentFlipX);
  return { endFlipX, holdsFacing: endFlipX === currentFlipX };
}

function offset(p: FlightPoint, heading: number, distance: number): FlightPoint {
  return { x: p.x + Math.cos(heading) * distance, y: p.y + Math.sin(heading) * distance };
}

/** Below this fraction of travel speed being horizontal, a mid-flight flip keeps its previous facing instead of
 *  re-deciding from the (noisy, near-zero) sign of the instant horizontal velocity. Dimensionless so it doesn't
 *  need rescaling for different flight distances, unlike the pixel-based `flipDeadPx` used for the end pose. */
const FLIGHT_FLIP_DEAD_UX = 0.12;

/**
 * Two joined B?zier arcs let the buddy swing away and turn back when either perch faces away from the route.
 * `prevFlipX`, when given, is the buddy's facing the previous frame: whenever the path's instantaneous heading is
 * nearly vertical (horizontal speed under `FLIGHT_FLIP_DEAD_UX` of total speed) the mirror is held instead of
 * re-decided, so a brief near-vertical wobble mid-arc can't flutter the sprite back and forth.
 *
 * `prevAngleDeg`/`dtSec`, when BOTH given, rate-limit and clamp the returned tilt the same way `advanceOrbit`
 * already damps its heading (`clampDeg` + `easeHeadingDeg`, reused rather than re-derived), so a kid dragging the
 * selection up and down doesn't see the buddy's nose snap toward a steep angle - it stays mostly horizontal with
 * only a gentle lean, and the lean itself eases in rather than jumping. Omitting them (as every existing call
 * site did before this pair of params existed) keeps the old, unclamped, un-eased raw-tangent angle - this is
 * deliberate so callers that don't track a previous angle/frame time see unchanged behaviour.
 */
export function flightPose(
  a: FlightPoint, b: FlightPoint, t: number, o: FlightOpts, prevFlipX?: boolean,
  prevAngleDeg?: number, dtSec?: number,
): FlightPose {
  if (t <= 0) return { ...a, angle: o.startAngle, flipX: o.startFlipX };
  if (t >= 1) return { ...b, angle: o.endAngle, flipX: o.endFlipX };
  const f = WS_BUDDIES.fly;
  const dx = b.x - a.x, dy = b.y - a.y;
  const distance = Math.hypot(dx, dy);
  const start = o.startAngle / DEG + (o.startFlipX ? Math.PI : 0);
  const end = o.endAngle / DEG + (o.endFlipX ? Math.PI : 0);
  const course = distance < 1 ? start : Math.atan2(dy, dx);
  const handle = Math.min(f.maxOffsetPx, Math.max(f.minTurnPx, distance * f.arc));
  const middle = offset({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, course + o.side * Math.PI / 2, handle);
  const [p0, p1, p2, p3] = t < 0.5
    ? [a, offset(a, start, handle), offset(middle, course, -handle / 2), middle]
    : [middle, offset(middle, course, handle / 2), offset(b, end, -handle), b];
  const u = t < 0.5 ? t * 2 : t * 2 - 1;
  const v = 1 - u;
  const x = v ** 3 * p0.x + 3 * v * v * u * p1.x + 3 * v * u * u * p2.x + u ** 3 * p3.x;
  const y = v ** 3 * p0.y + 3 * v * v * u * p1.y + 3 * v * u * u * p2.y + u ** 3 * p3.y;
  const vx = v * v * (p1.x - p0.x) + 2 * v * u * (p2.x - p1.x) + u * u * (p3.x - p2.x);
  const vy = v * v * (p1.y - p0.y) + 2 * v * u * (p2.y - p1.y) + u * u * (p3.y - p2.y);
  const speed = Math.hypot(vx, vy) || 1;
  const rawFlip = vx < 0;
  const flipX = prevFlipX !== undefined && Math.abs(vx) / speed < FLIGHT_FLIP_DEAD_UX ? prevFlipX : rawFlip;
  const rawAngle = Math.atan2(flipX ? -vy : vy, Math.abs(vx)) * DEG;
  const angle = prevAngleDeg !== undefined && dtSec !== undefined
    ? easeHeadingDeg(prevAngleDeg, clampDeg(rawAngle, WS_BUDDIES.fly.swoopMaxTiltDeg), WS_BUDDIES.fly.swoopTurnRateDegPerSec * dtSec)
    : rawAngle;
  return { x, y, angle, flipX };
}

// ---------------------------------------------------------------------------------------------------------------
// Turn skew: a shared "squash before you flip" transition for any sprite that mirrors on facing change (used by
// both the point-to-point flightPose swoop above, via flyBuddy, and the idle orbit below, via mountFriendOrbit).
// Purely cosmetic - it never changes where the sprite IS, only how its width reads while its facing flips.
// ---------------------------------------------------------------------------------------------------------------

/** Tunables for the turn-skew animation; live in config.ts (`WS_BUDDIES.turn`) with the rest of the shared flight maths. */
export const BUDDY_TURN = WS_BUDDIES.turn;

export interface TurnSkew {
  /** Facing currently committed/displayed. Flips only at the turn's midpoint (see `advanceTurnSkew`), so a
   *  caller that mirrors the sprite from this field (not from the raw desired facing) sees the skew play out
   *  before the mirror happens, instead of an instant flip. */
  flipX: boolean;
  /** ms elapsed in the turn currently in progress; absent when not turning. */
  elapsedMs?: number;
  /** The facing being turned toward; absent when not turning. */
  targetFlipX?: boolean;
}

/** A fresh, non-turning skew state already facing `flipX`. */
export function initTurnSkew(flipX: boolean): TurnSkew {
  return { flipX };
}

/** Horizontal scale multiplier for a turn in progress at `t` (0..1 of the turn's duration): squashes from 1 down
 *  to `minScaleX` at the midpoint - where `advanceTurnSkew` flips the committed facing - then stretches back out
 *  to 1. Outside [0, 1] `t` is clamped, so it's safe to call with a slightly-over-1 progress value. */
export function turnScaleX(t: number, minScaleX: number = BUDDY_TURN.minScaleX): number {
  const u = Math.max(0, Math.min(1, t));
  return u < 0.5 ? 1 + (minScaleX - 1) * (u / 0.5) : minScaleX + (1 - minScaleX) * ((u - 0.5) / 0.5);
}

/**
 * Advances a turn-skew state toward `desiredFlipX` by `deltaMs` of wall-clock time, starting a new turn whenever
 * the desired facing first differs from the committed one. Returns the horizontal scale multiplier a caller
 * should apply this frame (1 outside a turn). `state.flipX` - the facing a caller should actually render - only
 * changes at the turn's midpoint, so the visible effect is squash, flip, stretch, rather than an instant mirror.
 *
 * A turn once started always runs to completion even if `desiredFlipX` changes again mid-turn: kept simple on
 * purpose, since the dead zones upstream (`flightPose`'s `prevFlipX`, `advanceOrbit`'s own hysteresis) already
 * keep `desiredFlipX` from flickering in the first place.
 *
 * `minScaleX`, when given, overrides the default squash floor (`BUDDY_TURN.minScaleX`) for just this call -
 * e.g. the idle Friend orbit uses a much shallower squash than a one-off point-to-point `flyBuddy` turn, since
 * the orbit's turn repeats every lap (see `WS_FRIEND.scale.turnMinScaleX`'s doc). Omitting it keeps the shared
 * default, so existing callers (the race/dino buddy, `flyBuddy`'s swoop) are unaffected.
 */
export function advanceTurnSkew(state: TurnSkew, desiredFlipX: boolean, deltaMs: number, minScaleX?: number): number {
  if (state.targetFlipX === undefined) {
    if (desiredFlipX === state.flipX) return 1;
    state.targetFlipX = desiredFlipX;
    state.elapsedMs = 0;
  }
  state.elapsedMs = (state.elapsedMs ?? 0) + Math.max(0, deltaMs);
  const t = Math.min(1, state.elapsedMs / BUDDY_TURN.durationMs);
  if (t >= 0.5) state.flipX = state.targetFlipX;
  if (t >= 1) { state.targetFlipX = undefined; state.elapsedMs = undefined; return 1; }
  return turnScaleX(t, minScaleX);
}

// ---------------------------------------------------------------------------------------------------------------
// Orbit: the buddy continuously circling its owner (idle "following around"), as opposed to the point-to-point
// flightPose swoop above (used to peek at a specific station). Kept separate because an orbit has no start/end -
// it's a loop advanced a little every frame - while a swoop has a fixed destination and duration.
// ---------------------------------------------------------------------------------------------------------------

/** Tunables for the idle orbit loop; they live in config.ts with the rest of the Friend's settings. */
export const BUDDY_ORBIT = WS_FRIEND.orbit;

export interface OrbitState {
  /** Position on the loop, degrees; wraps continuously (0 = owner's right, increasing clockwise in screen space). */
  angleDeg: number;
  /** Currently displayed nose tilt, degrees (same convention as `FlightPose.angle`); eased toward the tangent's
   *  tilt rather than snapped to it. */
  headingDeg: number;
  flipX: boolean;
}

/** A fresh orbit state starting at `angleDeg` (default: directly behind the owner, as seen with `facing` = 1). */
export function initOrbitState(angleDeg = 180): OrbitState {
  return { angleDeg, headingDeg: 0, flipX: false };
}

/** Shortest signed distance from `a` to `b` in degrees, in (-180, 180]: positive means the short way from `a` to
 *  `b` runs in the direction of increasing angle. Used so easing/advancing an angle never takes the long way
 *  around, or jumps, when the raw values cross the 0/360 wrap. */
export function angleDelta(a: number, b: number): number {
  return (((b - a) % 360) + 540) % 360 - 180;
}

/** Normalizes `a` into [0, 360). */
export function normalizeDeg(a: number): number {
  return ((a % 360) + 360) % 360;
}

/** Steps `current` toward `target` by at most `maxStepDeg`, taking the shorter way around the circle (via
 *  `angleDelta`) so it never flips sign or jumps the long way when the two angles straddle the 0/360 wrap.
 *  Deliberately left un-normalized (so repeated small, same-direction steps accumulate smoothly past 360 instead
 *  of resetting) - fine for a sprite `angle`, which Phaser accepts unbounded. */
export function easeHeadingDeg(current: number, target: number, maxStepDeg: number): number {
  const step = Math.max(-maxStepDeg, Math.min(maxStepDeg, angleDelta(current, target)));
  return current + step;
}

/** The degrees/second the orbit angle advances at `angleDeg`: faster while inside the arc facing `facing`, so the
 *  buddy hurries past the owner's face rather than lingering in front of it. */
function orbitAngularSpeed(angleDeg: number, facing: 1 | -1): number {
  const front = facing > 0 ? 0 : 180;
  const inFront = Math.abs(angleDelta(angleDeg, front)) < BUDDY_ORBIT.frontArcDeg;
  return BUDDY_ORBIT.speedDegPerSec * (inFront ? BUDDY_ORBIT.frontSpeedMul : 1);
}

/** Where the buddy sits on its loop around `owner` at `angleDeg`: an ellipse lifted above the owner so even its
 *  lowest point clears a face drawn at the owner's height. */
export function orbitPoint(owner: FlightPoint, angleDeg: number): FlightPoint {
  const rad = angleDeg / DEG;
  return { x: owner.x + Math.cos(rad) * BUDDY_ORBIT.radiusX, y: owner.y - BUDDY_ORBIT.liftPx + Math.sin(rad) * BUDDY_ORBIT.radiusY };
}

/**
 * Advances the orbit by `dtSec`: moves `state.angleDeg` forward (hurrying through the arc facing `facing`), then
 * eases `state.headingDeg` toward the new tangent's tilt by at most a turn-rate-limited step per second (never
 * snaps) and only flips the sprite when the tangent is decisively to one side (same dead-zone idea as
 * `facesLeft`, so passing straight over/under the owner doesn't flicker the mirror). Mutates and returns from
 * `state`; call once per frame with a fresh `owner` each time so the loop can track a moving anchor.
 */
export function advanceOrbit(state: OrbitState, owner: FlightPoint, dtSec: number, facing: 1 | -1 = 1): FlightPose {
  state.angleDeg = normalizeDeg(state.angleDeg + orbitAngularSpeed(state.angleDeg, facing) * dtSec);
  const rad = state.angleDeg / DEG;
  // Tangent of the ellipse in the direction of increasing angle (the direction of travel).
  const tx = -Math.sin(rad) * BUDDY_ORBIT.radiusX;
  const ty = Math.cos(rad) * BUDDY_ORBIT.radiusY;
  const speed = Math.hypot(tx, ty) || 1;
  state.flipX = Math.abs(tx) / speed < FLIGHT_FLIP_DEAD_UX ? state.flipX : tx < 0;
  const target = tilt(tx, ty, state.flipX);
  state.headingDeg = easeHeadingDeg(state.headingDeg, target, BUDDY_ORBIT.turnRateDegPerSec * dtSec);
  const p = orbitPoint(owner, state.angleDeg);
  return { x: p.x, y: p.y, angle: state.headingDeg, flipX: state.flipX };
}

// ---------------------------------------------------------------------------------------------------------------
// Ground pacing: a `friend:ground` creature (Squirrel today) walks back and forth at floor level in the Friend
// selection menu instead of flying the aerial orbit above. Kept as a separate, much simpler loop (no ellipse, no
// lift, no tilt - the sprite stays upright) rather than a degenerate case of the orbit maths, since a ground
// walker has no "front arc to hurry past" and no tangent-driven tilt.
// ---------------------------------------------------------------------------------------------------------------

export interface PaceState {
  /** Offset from the owner anchor along the ground, px; oscillates within +/-`WS_FRIEND.ground.rangePx`. */
  offsetX: number;
  direction: 1 | -1;
  flipX: boolean;
  /** For hopping creatures: elapsed time within the current hop cycle (ms). */
  hopElapsedMs?: number;
  /** Whether we're in a pause phase after landing (vs actively hopping). */
  paused?: boolean;
}

/** A fresh pacing state centred under the owner, already facing `flipX` (so a caller can seed it from whatever
 *  the sprite's facing already was, e.g. when switching a preview from the aerial orbit to ground pacing). */
export function initPaceState(flipX = false): PaceState {
  return { offsetX: 0, direction: flipX ? -1 : 1, flipX };
}

/**
 * Hop motion parameters for a friend creature: peak height and cycle duration.
 * Varies by creature (Frog hops higher/slower; Squirrel bounces quicker).
 */
export function hopMetrics(variantId: string = 'friend.squirrel'): { rise: number; duration: number } {
  const { risePerCreature, durationPerCreature } = WS_FRIEND.hop;
  const rise = risePerCreature[variantId as keyof typeof risePerCreature] ?? risePerCreature['friend.squirrel']!;
  const duration = durationPerCreature[variantId as keyof typeof durationPerCreature] ?? durationPerCreature['friend.squirrel']!;
  return { rise, duration };
}

/**
 * Calculates vertical lift (Y offset from ground) and squash/stretch scale multiplier for a hopping creature at
 * time `tCycle` within a hop cycle (0..1). The motion is: crouch → push → peak → land → pause.
 * Returns { liftPx, squashY } where liftPx is pixels above ground and squashY is vertical scale multiplier.
 */
export function hopPhase(tCycle: number, variantId: string = 'friend.squirrel'): { liftPx: number; squashY: number } {
  const hop = hopMetrics(variantId);
  const { phaseTiming, squash } = WS_FRIEND.hop;
  // Phase timing (all in cycle 0..1):
  // 0.0-phaseTiming.crouchEnd: crouch and push (compressed, negative lift starting)
  // phaseTiming.crouchEnd-phaseTiming.landStart: flight phase (smooth arc upward and downward)
  // phaseTiming.landStart-phaseTiming.pauseStart: land and absorb (approach ground, increasing squash)
  // phaseTiming.pauseStart-1.0: pause (back at rest on ground)
  const t = tCycle % 1;
  if (t < phaseTiming.crouchEnd) {
    // Crouch phase: squashing down before launch
    const crouch = t / phaseTiming.crouchEnd;
    return { liftPx: -hop.rise * squash.crouchDepth * crouch, squashY: 1 - squash.crouch * crouch };
  }
  if (t < phaseTiming.landStart) {
    // Flight arc: smooth parabolic motion up and down
    const flight = (t - phaseTiming.crouchEnd) / (phaseTiming.landStart - phaseTiming.crouchEnd);
    const lift = Math.sin(Math.PI * flight);
    return { liftPx: hop.rise * lift, squashY: 1 - squash.flight * lift };
  }
  if (t < phaseTiming.pauseStart) {
    // Landing phase: approach ground and absorb impact
    const landing = (t - phaseTiming.landStart) / (phaseTiming.pauseStart - phaseTiming.landStart);
    return { liftPx: hop.rise * Math.sin(Math.PI * (1 - landing)), squashY: 1 + squash.landing * landing };
  }
  // Pause: resting on ground
  return { liftPx: 0, squashY: 1 };
}

/** Advances a ground-pacing walk by `dtSec`, turning around at the range limit. `owner` is the floor-level
 *  anchor (so it can track a moving/zooming model, same as `advanceOrbit`'s `owner`); the returned pose always
 *  has `angle: 0` since a ground walker doesn't tilt. For a hopping creature, also includes vertical lift and
 *  keeps a stable facing rather than flipping with each direction reversal. */
export function advancePace(state: PaceState, owner: FlightPoint, dtSec: number, isHopping = false, variantId: string = 'friend.squirrel'): FlightPose {
  const g = WS_FRIEND.ground;
  const h = WS_FRIEND.hop;

  if (isHopping) {
    // Hopping creatures stay mostly centered, with minimal horizontal wandering, and keep their facing stable.
    // Update position very slowly so they mostly just hop in place with gentle weight shifts.
    state.offsetX += state.direction * g.speedPxPerSec * dtSec * h.speedMul;
    // Only reverse at the boundaries, with generous margins so reversals are rare.
    const hopRange = g.rangePx * h.rangeMul;
    if (state.offsetX > hopRange) { state.offsetX = hopRange; state.direction = -1; }
    else if (state.offsetX < -hopRange) { state.offsetX = -hopRange; state.direction = 1; }
    // Don't change facing with direction: hoppers stay facing their initial direction.
  } else {
    // Walking creatures oscillate fully and flip their facing with each direction change.
    state.offsetX += state.direction * g.speedPxPerSec * dtSec;
    if (state.offsetX > g.rangePx) { state.offsetX = g.rangePx; state.direction = -1; }
    else if (state.offsetX < -g.rangePx) { state.offsetX = -g.rangePx; state.direction = 1; }
    state.flipX = state.direction < 0;
  }

  let y = owner.y;

  if (isHopping) {
    const hop = hopMetrics(variantId);
    state.hopElapsedMs = (state.hopElapsedMs ?? 0) + dtSec * 1000;
    const tCycle = (state.hopElapsedMs % hop.duration) / hop.duration;
    const phase = hopPhase(tCycle, variantId);
    y = owner.y - phase.liftPx;
  }

  return { x: owner.x + state.offsetX, y, angle: 0, flipX: state.flipX };
}

/**
 * Depth for a friend that may pass in front of or behind the faery rig (which sits at depth 100): below
 * `referenceY` reads as nearer the viewer (in front: the higher depth value), at or above reads as farther
 * (behind). Shared by the station's continuous orbit (`referenceY` = the ellipse's own vertical centre, so this
 * is exactly "which half of the ellipse it is on") and the room's point-to-point travel (`referenceY` = the
 * "beside her" home anchor); works the same way in both pane layouts since it depends on relative position, not
 * on a per-layout constant.
 */
export function friendDepth(y: number, referenceY: number): number {
  return y >= referenceY ? WS_FRIEND.depth.front : WS_FRIEND.depth.behind;
}

export interface PerchRect { x: number; y: number; w: number; h: number }

const overlapArea = (a: PerchRect, b: PerchRect): number => {
  const w = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
  const h = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
  return w > 0 && h > 0 ? w * h : 0;
};

/**
 * Where the buddy (a `size` square, centre-anchored) hovers to point at `tile`: just outside the tile's bounds (label included)
 * on a side with room inside the pane, preferring the side facing the pane centre and spots clear of `others`.
 * The result never overlaps `tile` and stays inside the pane whenever any side has room.
 */
export function perchFor(tile: PerchRect, pane: { w: number; h: number }, size: number, others: readonly PerchRect[] = []): FlightPoint {
  const gap = WS_BUDDIES.fly.perchGapPx;
  const half = size / 2;
  const dx = tile.w / 2 + half + gap, dy = tile.h / 2 + half + gap;
  const inward = tile.x < pane.w / 2 ? 1 : -1;
  const vertical = tile.y < pane.h / 2 ? 1 : -1;
  const clampX = (x: number) => Math.min(pane.w - half, Math.max(half, x));
  const clampY = (y: number) => Math.min(pane.h - half, Math.max(half, y));
  const candidates: FlightPoint[] = [
    { x: tile.x + inward * dx, y: clampY(tile.y) },
    { x: clampX(tile.x), y: tile.y + vertical * dy },
    { x: clampX(tile.x), y: tile.y - vertical * dy },
    { x: tile.x - inward * dx, y: clampY(tile.y) },
  ];
  let best = candidates[0]!, bestScore = Infinity;
  candidates.forEach((c, i) => {
    const box = { x: c.x, y: c.y, w: size, h: size };
    const outside = c.x - half >= -0.5 && c.x + half <= pane.w + 0.5 && c.y - half >= -0.5 && c.y + half <= pane.h + 0.5;
    const hitsTile = overlapArea(box, tile) > 0;
    const clutter = others.reduce((sum, o) => sum + (o === tile ? 0 : overlapArea(box, o)), 0);
    const score = (hitsTile ? 1e12 : 0) + (outside ? 0 : 1e9) + clutter + i;
    if (score < bestScore) { bestScore = score; best = c; }
  });
  return best;
}
