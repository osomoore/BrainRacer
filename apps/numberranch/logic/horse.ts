/** Seeded, Phaser-free wild horse movement. */
import { catalogHorse } from '../catalog/catalog';
import { CATALOG_HORSE_MOVEMENT, CATALOG_SIZE_SCALE, RIDE } from '../config';
import type { Rng } from '../../../src/core/rng';
import { SpatialGrid } from './collision';
import type { RiderState } from './rider';
import type { MovingCircle, Vec2 } from './types';

export type HorseMode = 'graze' | 'walk' | 'flee' | 'escape' | 'roped';

export interface HorseTuning {
  radiusBase: number; radiusPerNumber: number; maxRadius: number;
  speedBase: number; speedPerNumber: number; maxSpeed: number; fleeSpeedMult: number;
  accel: number; stopDecel: number;
  turnRateRad: number; grazeSec: readonly [number, number]; walkSec: readonly [number, number];
  wanderReach: number; fleeSec: number; threatRadius: number;
  catalogCruiseScale?: number;
  catalogReferenceSpeed?: number;
  partnerBlockRange?: number;
  partnerEscapeScale?: number;
  pursuitRadius?: number;
  cutRange?: readonly [number, number];
  cutAngle?: readonly [number, number];
  cutCooldown?: number;
  cutDuration?: number;
  separationRadius: number; separationStrength: number; escapeSec: number; mass: number;
}

export interface Horse extends MovingCircle {
  id: number;
  /** Stable visual identity for a horse returned from a town trip. */
  appearanceId?: number;
  /** Stable per-horse potential seed carried across recapture. */
  potentialSeed?: number;
  number: number;
  supplyFor: number | null;
  angle: number;
  mode: HorseMode;
  cutCooldown: number;
  cutTime: number;
  timer: number;
  tx: number;
  ty: number;
  targetable: boolean;
  ropeOwner: number | null;
  /** True while a jerk drag (see `Ranch.advanceTug`) is actively hauling this horse in. Suppresses
   *  the normal roped flee-away pull for those frames, so the jerk's own animated drag is the only
   *  thing moving the horse and the ~1-length haul reads cleanly instead of fighting the flee. */
  jerking: boolean;
  /** Authoritative commanded run speed, independent of collision-slid vx/vy. */
  speed: number;
  /** Position at the start of this simulation tick, before movement and collision. */
  frameX: number;
  frameY: number;
}

export interface HorseStepContext {
  riders: readonly RiderState[];
  horseGrid: SpatialGrid<Horse>;
  worldWidth: number;
  worldHeight: number;
}

export function radiusForHorse(number: number, cfg: HorseTuning): number {
  const type = catalogHorse(number);
  const radius = type ? cfg.radiusBase * CATALOG_SIZE_SCALE[type.appearance.size]
    : cfg.radiusBase + Math.max(0, number) * cfg.radiusPerNumber;
  return Math.min(cfg.maxRadius, radius);
}

export function catalogGallopScale(number: number, speedStat: number): number {
  const curve = CATALOG_HORSE_MOVEMENT;
  return curve.gallopBase + Math.min(100, Math.max(1, number)) * curve.gallopPerNumber
    + Math.min(curve.mountedMaxStat, speedStat) * curve.gallopPerSpeedStat;
}

export function speedForHorse(number: number, cfg: HorseTuning): number {
  const speed = catalogHorse(number)?.stats.speed;
  if (cfg.catalogCruiseScale !== undefined) {
    return (cfg.catalogReferenceSpeed ?? RIDE.maxSpeed) * cfg.catalogCruiseScale * catalogGallopScale(number, speed ?? Math.max(0, number));
  }
  const rank = speed ?? Math.max(0, number);
  return Math.min(cfg.maxSpeed, cfg.speedBase + rank * cfg.speedPerNumber);
}

function statScale(rank: number, [low, high]: readonly [number, number]): number {
  return low + (high - low) * rank / 100;
}

export function createHorse(rng: Rng, id: number, number: number, position: Vec2,
  cfg: HorseTuning, supplyFor: number | null = null): Horse {
  const stamina = catalogHorse(number)?.stats.stamina;
  const mass = stamina === undefined ? cfg.mass : cfg.mass * statScale(stamina, CATALOG_HORSE_MOVEMENT.mass);
  const h: Horse = {
    id, number, supplyFor, x: position.x, y: position.y, vx: 0, vy: 0,
    radius: radiusForHorse(number, cfg), mass, angle: rng.range(-Math.PI, Math.PI), speed: 0,
    frameX: position.x, frameY: position.y,
    mode: 'graze', cutCooldown: 0, cutTime: 0, timer: rng.range(0, 2), tx: position.x, ty: position.y,
    targetable: true, ropeOwner: null, jerking: false,
  };
  return h;
}

function clamp(v: number, lo: number, hi: number): number { return Math.max(lo, Math.min(hi, v)); }
function wrap(a: number): number { return Math.atan2(Math.sin(a), Math.cos(a)); }
function moveToward(current: number, target: number, delta: number): number {
  if (Math.abs(target - current) <= delta) return target;
  return current + Math.sign(target - current) * delta;
}

function beginWalk(rng: Rng, h: Horse, cfg: HorseTuning): void {
  h.mode = 'walk'; h.timer = rng.range(cfg.walkSec[0], cfg.walkSec[1]);
  const a = rng.range(-Math.PI, Math.PI), d = rng.range(cfg.wanderReach * 0.25, cfg.wanderReach);
  h.tx = h.x + Math.cos(a) * d; h.ty = h.y + Math.sin(a) * d;
}

function beginGraze(rng: Rng, h: Horse, cfg: HorseTuning): void {
  h.mode = 'graze'; h.timer = rng.range(cfg.grazeSec[0], cfg.grazeSec[1]);
  h.tx = h.x; h.ty = h.y;
}

/** Escaping horses remain eligible to rope while they flee; there is no recapture cooldown. */
export function startEscape(h: Horse, threat: Vec2, rng: Rng, cfg: HorseTuning): void {
  const dx = h.x - threat.x, dy = h.y - threat.y, len = Math.hypot(dx, dy) || 1;
  const jitter = rng.range(-0.35, 0.35), c = Math.cos(jitter), s = Math.sin(jitter);
  const ux = dx / len, uy = dy / len;
  const fx = ux * c - uy * s, fy = ux * s + uy * c;
  h.mode = 'escape'; h.timer = cfg.escapeSec; h.targetable = true;
  h.tx = h.x + fx * speedForHorse(h.number, cfg) * cfg.fleeSpeedMult * cfg.escapeSec;
  h.ty = h.y + fy * speedForHorse(h.number, cfg) * cfg.fleeSpeedMult * cfg.escapeSec;
}

/** Advance one horse. Rebuild `horseGrid` before stepping a batch to get deterministic separation. */
export function stepHorse(rng: Rng, h: Horse, dt: number, context: HorseStepContext, cfg: HorseTuning): void {
  if (dt <= 0) return;
  const stats = catalogHorse(h.number)?.stats;
  const acceleration = stats ? cfg.accel * statScale(stats.acceleration, CATALOG_HORSE_MOVEMENT.acceleration) : cfg.accel;
  const turnRate = stats ? cfg.turnRateRad * statScale(stats.turning, CATALOG_HORSE_MOVEMENT.turning) : cfg.turnRateRad;
  h.frameX = h.x; h.frameY = h.y;
  if (h.ropeOwner !== null) h.mode = 'roped';
  if (h.mode === 'roped') {
    const owner = context.riders[h.ropeOwner ?? -1];
    // While a jerk is actively dragging this horse in, it goes slack instead of fleeing, so the
    // drag alone decides the horse's motion for those frames (docs/NUMBER_RANCH.md, decision 21).
    if (owner && !h.jerking) {
      const ax = h.x - owner.x;
      const ay = h.y - owner.y;
      h.angle = Math.atan2(ay, ax);
      const blockRange = cfg.partnerBlockRange ?? 0;
      const blocked = blockRange > 0 && context.riders.some(rider => {
        if (rider === owner) return false;
        const dx = rider.x - h.x;
        const dy = rider.y - h.y;
        const distance = Math.hypot(dx, dy);
        return distance <= blockRange && ax * dx + ay * dy > 0.6 * Math.hypot(ax, ay) * distance;
      });
      const pace = blocked ? cfg.partnerEscapeScale ?? 1 : 1;
      h.speed = moveToward(h.speed, speedForHorse(h.number, cfg) * cfg.fleeSpeedMult * pace, acceleration * dt);
      h.vx = Math.cos(h.angle) * h.speed; h.vy = Math.sin(h.angle) * h.speed;
      h.x += h.vx * dt; h.y += h.vy * dt;
    } else { h.speed = moveToward(h.speed, 0, cfg.stopDecel * dt); h.vx = 0; h.vy = 0; }
    return;
  }

  if (cfg.pursuitRadius && h.mode !== 'escape') {
    h.cutCooldown = Math.max(0, h.cutCooldown - dt);
    h.cutTime = Math.max(0, h.cutTime - dt);
    let threat: RiderState | undefined;
    let distance = cfg.pursuitRadius;
    for (const rider of context.riders) {
      const dx = h.x - rider.x;
      const dy = h.y - rider.y;
      const gap = Math.hypot(dx, dy);
      if (gap < distance && (gap < cfg.threatRadius || dx * rider.vx + dy * rider.vy > 0)) {
        threat = rider;
        distance = gap;
      }
    }
    if (threat) {
      h.mode = 'flee';
      h.timer = cfg.fleeSec;
      if (h.cutTime === 0) {
        let away = Math.atan2(h.y - threat.y, h.x - threat.x);
        if (cfg.cutRange && cfg.cutAngle && distance >= cfg.cutRange[0] && distance <= cfg.cutRange[1] && h.cutCooldown === 0) {
          away += rng.range(...cfg.cutAngle) * (rng.int(0, 1) === 0 ? -1 : 1);
          h.cutCooldown = cfg.cutCooldown ?? 0;
          h.cutTime = cfg.cutDuration ?? 0;
        }
        h.tx = h.x + Math.cos(away) * cfg.pursuitRadius;
        h.ty = h.y + Math.sin(away) * cfg.pursuitRadius;
      }
    }
  }
  if (h.mode === 'graze' || h.mode === 'walk') {
    let closest: RiderState | undefined, closestD2 = cfg.threatRadius * cfg.threatRadius;
    for (const rider of context.riders) {
      const dx = h.x - rider.x, dy = h.y - rider.y, d2 = dx * dx + dy * dy;
      if (d2 < closestD2) { closestD2 = d2; closest = rider; }
    }
    if (closest) {
      const dx = h.x - closest.x, dy = h.y - closest.y, d = Math.hypot(dx, dy) || 1;
      h.mode = 'flee'; h.timer = cfg.fleeSec; h.targetable = true;
      h.tx = h.x + dx / d * cfg.wanderReach; h.ty = h.y + dy / d * cfg.wanderReach;
    }
  }

  if (h.mode === 'graze') {
    h.timer -= dt;
    if (h.timer <= 0) beginWalk(rng, h, cfg);
    h.speed = moveToward(h.speed, 0, cfg.stopDecel * dt); h.vx = 0; h.vy = 0; return;
  }
  if (h.mode === 'walk' || h.mode === 'flee' || h.mode === 'escape') {
    h.timer -= dt;
    if (h.timer <= 0) {
      if (h.mode === 'escape') h.targetable = true;
      beginGraze(rng, h, cfg);
      h.speed = moveToward(h.speed, 0, cfg.stopDecel * dt); h.vx = 0; h.vy = 0; return;
    }
    let dx = h.tx - h.x, dy = h.ty - h.y, d = Math.hypot(dx, dy);
    if (d < 5) {
      if (h.mode === 'escape') h.targetable = true;
      beginGraze(rng, h, cfg); h.speed = moveToward(h.speed, 0, cfg.stopDecel * dt); h.vx = 0; h.vy = 0; return;
    }
    let ax = dx / d, ay = dy / d;
    // Gentle separation steering; no position push between loose herd members.
    for (const other of context.horseGrid.queryRadius(h.x, h.y, cfg.separationRadius)) {
      if (other === h) continue;
      const sx = h.x - other.x, sy = h.y - other.y, sd = Math.hypot(sx, sy);
      if (sd < cfg.separationRadius) {
        const safeD = Math.max(sd, 1e-6);
        const safeX = sd > 1e-6 ? sx / safeD : (h.id < other.id ? -1 : 1);
        const safeY = sd > 1e-6 ? sy / safeD : 0;
        const weight = (1 - sd / cfg.separationRadius) * cfg.separationStrength;
        ax += safeX * weight; ay += safeY * weight;
      }
    }
    const al = Math.hypot(ax, ay) || 1; ax /= al; ay /= al;
    const want = Math.atan2(ay, ax), diff = wrap(want - h.angle);
    h.angle = wrap(h.angle + clamp(diff, -turnRate * dt, turnRate * dt));
    const fast = h.mode === 'flee' || h.mode === 'escape';
    const targetSpeed = speedForHorse(h.number, cfg) * (fast ? cfg.fleeSpeedMult : 1);
    h.speed = moveToward(h.speed, targetSpeed, acceleration * dt);
    h.vx = Math.cos(h.angle) * h.speed; h.vy = Math.sin(h.angle) * h.speed;
    h.x += h.vx * dt; h.y += h.vy * dt;
    h.x = clamp(h.x, h.radius, Math.max(h.radius, context.worldWidth - h.radius));
    h.y = clamp(h.y, h.radius, Math.max(h.radius, context.worldHeight - h.radius));
  }
}
