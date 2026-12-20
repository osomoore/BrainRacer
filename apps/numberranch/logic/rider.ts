/**
 * Pure rider movement model (no Phaser). Direct-translation: the stick direction IS the travel
 * direction (forgiving for kids 5-9 — no tank-turn lag fighting the player). Facing (and so the
 * spinning lariat) is a cosmetic smoothing of the velocity direction with a capped turn rate, so it
 * never fights the stick and never spins out.
 */
import type { Vec2 } from './types';

export interface RiderState {
  x: number;
  y: number;
  /** Facing angle, radians, 0 = +x (world drawing convention: everything faces +x at angle 0). */
  angle: number;
  vx: number;
  vy: number;
}

export interface RiderTuning {
  maxSpeed: number;
  accel: number;
  stopDecel: number;
  turnMinSpeed: number;
  turnRateMaxRad: number;
}

const TAU = Math.PI * 2;

/** Wrap an angle to (-PI, PI]. */
export function wrapAngle(a: number): number {
  const w = ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return w <= -Math.PI ? Math.PI : w;
}

function moveToward(cur: number, target: number, maxDelta: number): number {
  const d = target - cur;
  if (Math.abs(d) <= maxDelta) return target;
  return cur + Math.sign(d) * maxDelta;
}

/** One physics step. `input` is a stick direction already deadzoned, magnitude in [0, 1]. */
export function stepRider(s: RiderState, input: Vec2, dtSec: number, cfg: RiderTuning): RiderState {
  const mag = Math.min(1, Math.hypot(input.x, input.y));
  const targetVx = mag > 1e-4 ? (input.x / Math.hypot(input.x, input.y)) * mag * cfg.maxSpeed : 0;
  const targetVy = mag > 1e-4 ? (input.y / Math.hypot(input.x, input.y)) * mag * cfg.maxSpeed : 0;
  const rate = mag > 1e-4 ? cfg.accel : cfg.stopDecel;
  const vx = moveToward(s.vx, targetVx, rate * dtSec);
  const vy = moveToward(s.vy, targetVy, rate * dtSec);
  const speed = Math.hypot(vx, vy);
  let angle = s.angle;
  if (speed > cfg.turnMinSpeed) {
    const target = Math.atan2(vy, vx);
    const diff = wrapAngle(target - angle);
    const cap = cfg.turnRateMaxRad * dtSec;
    angle = wrapAngle(angle + Math.max(-cap, Math.min(cap, diff)));
  }
  return { x: s.x + vx * dtSec, y: s.y + vy * dtSec, angle, vx, vy };
}
