/**
 * Pure rider movement model (no Phaser). Steer-and-throttle, per the design doc's control spec:
 * the left stick's X turns and its Y drives forward/back. Heading INTEGRATES and persists — once
 * you turn, you stay turned — which is what makes the rotating track-up camera legible. A
 * world-absolute "stick direction is travel direction" model cannot work with a rotating camera,
 * because the stick-to-screen mapping then changes as the camera follows your heading.
 *
 * Kid-forgiving: full turn authority even while stopped, no spin-out, no drift, and a quick stop.
 */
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

export interface RiderTuning {
  maxSpeed: number;
  maxReverseSpeed: number;
  accel: number;
  stopDecel: number;
  turnRateRad: number;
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

  const angle = wrapAngle(s.angle + turn * cfg.turnRateRad * dtSec);
  const hx = Math.cos(angle);
  const hy = Math.sin(angle);

  const target = throttle >= 0 ? throttle * cfg.maxSpeed : throttle * cfg.maxReverseSpeed;
  const rate = Math.abs(throttle) > 1e-4 ? cfg.accel : cfg.stopDecel;
  const speed = moveToward(s.speed, target, rate * dtSec);

  const vx = hx * speed;
  const vy = hy * speed;
  return { x: s.x + vx * dtSec, y: s.y + vy * dtSec, angle, speed, vx, vy };
}

/** Heading as a unit vector — handy for the lariat, lasso aim and camera work. */
export function heading(s: RiderState): Vec2 {
  return { x: Math.cos(s.angle), y: Math.sin(s.angle) };
}
