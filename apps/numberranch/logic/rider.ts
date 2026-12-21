/** Shared horse locomotion, with adapters for rider controls. */
import { CATALOG_HORSE_MOVEMENT, RIDE } from '../config';
import type { Vec2 } from './types';

export interface RiderState {
  x: number;
  y: number;
  /** Heading, radians, 0 = +x (world drawing convention: everything faces +x at angle 0). */
  angle: number;
  /**
   * Commanded speed along the heading (px/s) — "how hard the horse is running". This is authoritative
   * and deliberately NOT re-derived from `vx`/`vy`: collisions slide the rider by cancelling the
   * into-surface part of its displacement, and re-reading speed back off that slid velocity would
   * compound a `cos(theta)` loss every frame of contact, so grazing a rock or a cliff would grind the
   * rider to a crawl. Keeping it separate means a 45-degree graze slides at the proportional fraction
   * of speed and full speed resumes the instant the player steers away.
   */
  speed: number;
  /** Realized velocity (px/s) after collisions — what actually happened last frame, for the camera. */
  vx: number;
  vy: number;
}

/** One frame of steering intent, each component in [-1, 1]. */
export interface RideCommand {
  /** < 0 turns left (counter-clockwise), > 0 turns right. */
  turn: number;
  /** > 0 drives forward along the heading, < 0 backs up. */
  throttle: number;
}

export interface LocomotionTuning {
  accel: number;
  stopDecel: number;
  turnRateRad: number;
  cornerSpeedFloorPercent?: number;
}

export interface RiderTuning extends LocomotionTuning {
  maxSpeed: number;
  maxReverseSpeed: number;
}

export interface EnduranceTuning {
  gallopDurationSec: number;
  staminaRecoverySec: number;
}

export function catalogGallopScale(number: number, speedStat: number): number {
  const curve = CATALOG_HORSE_MOVEMENT;
  return curve.gallopBase + Math.min(100, Math.max(1, number)) * curve.gallopPerNumber
    + Math.min(curve.mountedMaxStat, speedStat) * curve.gallopPerSpeedStat;
}

export function catalogLocomotion(number: number, stats: { speed: number; acceleration: number; turning: number; stamina: number }) {
  const curve = CATALOG_HORSE_MOVEMENT;
  return {
    speed: catalogGallopScale(number, stats.speed),
    acceleration: curve.accelerationBase + curve.accelerationPerNumber * number + curve.accelerationPerStat * stats.acceleration,
    turning: curve.mountedBase + Math.max(0, Math.min(curve.mountedMaxStat, stats.turning)) * curve.mountedPerPoint,
    stamina: curve.staminaBase + curve.staminaPerStat * stats.stamina,
  };
}

export function stepStamina(stamina: number, galloping: boolean, moving: boolean, dt: number,
  endurance: number, tuning: EnduranceTuning): number {
  if (!galloping) return Math.min(1, stamina + dt / tuning.staminaRecoverySec);
  if (!moving) return stamina;
  const remaining = stamina - dt / (tuning.gallopDurationSec * Math.max(.65, endurance));
  return remaining > 1e-9 ? remaining : 0;
}

const TAU = Math.PI * 2;

/** Wrap an angle to (-PI, PI]. */
export function wrapAngle(a: number): number {
  const w = ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return w <= -Math.PI ? Math.PI : w;
}

function clamp1(v: number): number {
  return v < -1 ? -1 : v > 1 ? 1 : v;
}

function moveToward(cur: number, target: number, maxDelta: number): number {
  const d = target - cur;
  if (Math.abs(d) <= maxDelta) return target;
  return cur + Math.sign(d) * maxDelta;
}

/** One physics step. */
export function stepRider(s: RiderState, input: RideCommand, dtSec: number, cfg: RiderTuning): RiderState {
  const turn = clamp1(input.turn);
  const throttle = clamp1(input.throttle);

  const angle = s.angle + turn * cfg.turnRateRad * dtSec;
  const target = throttle >= 0 ? throttle * cfg.maxSpeed : throttle * cfg.maxReverseSpeed;
  return stepLocomotion(s, angle, target, dtSec, cfg, false);
}

/** Accelerate toward a screen-relative direction while smoothly steering the horse into it. */
export function stepRiderDirection(s: RiderState, input: Vec2 | undefined, dtSec: number,
  cfg: RiderTuning): RiderState {
  const { x, y } = input ?? { x: 0, y: 0 };
  const magnitude = Math.min(1, Math.hypot(x, y));
  return stepLocomotion(s, magnitude > 1e-4 ? Math.atan2(y, x) : s.angle, magnitude * cfg.maxSpeed, dtSec, cfg);
}

/** Advance a horse toward the requested heading and pace before resolving collisions. */
export function stepLocomotion(s: RiderState, desiredHeading: number, desiredSpeed: number, dtSec: number,
  cfg: LocomotionTuning, slowForTurn = true): RiderState {
  const turnError = wrapAngle(desiredHeading - s.angle);
  const maxTurn = cfg.turnRateRad * dtSec;
  const turn = Math.max(-maxTurn, Math.min(maxTurn, turnError));
  const angle = wrapAngle(s.angle + turn);
  // Slow down in sharp corners so a reversal stays within a tight arc.
  const floor = (cfg.cornerSpeedFloorPercent ?? RIDE.cornerSpeedFloorPercent) / 100;
  const turnSpeed = slowForTurn ? floor + (1 - floor) * Math.max(0, Math.cos(turnError)) : 1;
  const targetSpeed = desiredSpeed * turnSpeed;
  const accelerating = Math.abs(targetSpeed) > Math.abs(s.speed) && s.speed * targetSpeed >= 0;
  const rate = accelerating ? cfg.accel : cfg.stopDecel;
  const speed = moveToward(s.speed, targetSpeed, rate * dtSec);
  const vx = Math.cos(angle) * speed;
  const vy = Math.sin(angle) * speed;
  return { x: s.x + vx * dtSec, y: s.y + vy * dtSec, angle, speed, vx, vy };
}

/** Heading as a unit vector — handy for the lariat, lasso aim and camera work. */
export function heading(s: RiderState): Vec2 {
  return { x: Math.cos(s.angle), y: Math.sin(s.angle) };
}
