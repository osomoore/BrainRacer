/** Seeded, Phaser-free wild horse movement. */
import { catalogHorse } from '../catalog/catalog';
import { CATALOG_HORSE_MOVEMENT, CATALOG_SIZE_SCALE, RIDE } from '../config';
import type { Rng } from '../../../src/core/rng';
import { SpatialGrid } from './collision';
import { catalogGallopScale, catalogLocomotion, stepLocomotion, stepStamina,
  type EnduranceTuning, type LocomotionTuning, type RiderState } from './rider';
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
  endurance?: EnduranceTuning;
  normalSpeedPercent?: number;
  resumeGallopStamina?: number;
  cornerSpeedFloorPercent?: number;
  pursuitRadius?: number;
  cutRange?: readonly [number, number];
  cutAngle?: readonly [number, number];
  cutCooldown?: number;
  cutDuration?: number;
  escapeLookAheadSec?: number;
  escapeProbeDistance?: number;
  escapeRecheckSec?: number;
  escapeDetourSec?: number;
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
  stamina: number;
  winded: boolean;
  escapeLane?: { angle: number; time: number; detour: boolean };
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
  unbounded?: boolean;
  worldWidth: number;
  worldHeight: number;
  openEscapePath?: (horse: Horse, point: Vec2) => boolean;
}

export function radiusForHorse(number: number, cfg: HorseTuning): number {
  const type = catalogHorse(number);
  const radius = type ? cfg.radiusBase * CATALOG_SIZE_SCALE[type.appearance.size]
    : cfg.radiusBase + Math.max(0, number) * cfg.radiusPerNumber;
  return Math.min(cfg.maxRadius, radius);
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
    mode: 'graze', cutCooldown: 0, cutTime: 0, stamina: 1, winded: false, timer: rng.range(0, 2), tx: position.x, ty: position.y,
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
  h.escapeLane = undefined;
  h.mode = 'graze'; h.timer = rng.range(cfg.grazeSec[0], cfg.grazeSec[1]);
  h.tx = h.x; h.ty = h.y;
}

/** Escaping horses remain eligible to rope while they flee; there is no recapture cooldown. */
export function startEscape(h: Horse, threat: Vec2, rng: Rng, cfg: HorseTuning): void {
  const dx = h.x - threat.x, dy = h.y - threat.y, len = Math.hypot(dx, dy) || 1;
  const jitter = rng.range(-0.35, 0.35), c = Math.cos(jitter), s = Math.sin(jitter);
  const ux = dx / len, uy = dy / len;
  const fx = ux * c - uy * s, fy = ux * s + uy * c;
  h.escapeLane = undefined;
  h.mode = 'escape'; h.timer = cfg.escapeSec; h.targetable = true;
  h.tx = h.x + fx * speedForHorse(h.number, cfg) * cfg.fleeSpeedMult * cfg.escapeSec;
  h.ty = h.y + fy * speedForHorse(h.number, cfg) * cfg.fleeSpeedMult * cfg.escapeSec;
}

/** Commit briefly to a clear lane so obstacle avoidance cannot alternate between two sides each tick. */
function escapeHeading(horse: Horse, desired: number, targetSpeed: number, dt: number,
  context: HorseStepContext, tuning: HorseTuning): number {
  const open = context.openEscapePath;
  if (!open) return desired;

  const lane = horse.escapeLane;
  if (lane && lane.time > 0) {
    lane.time -= dt;
    return lane.detour ? lane.angle : desired;
  }

  const distance = Math.max(tuning.escapeProbeDistance ?? 135, targetSpeed * (tuning.escapeLookAheadSec ?? .42));
  const reaches = (angle: number, length: number) => open(horse, {
    x: horse.x + Math.cos(angle) * length, y: horse.y + Math.sin(angle) * length,
  });
  const angles = [desired];
  for (const turn of [Math.PI / 6, Math.PI / 3, Math.PI / 2, 2 * Math.PI / 3, 5 * Math.PI / 6]) {
    const left = desired - turn;
    const right = desired + turn;
    const leftFirst = Math.abs(wrap(left - horse.angle)) <= Math.abs(wrap(right - horse.angle));
    angles.push(leftFirst ? left : right, leftFirst ? right : left);
  }
  angles.push(desired + Math.PI);
  // Continue along the same side of a barrier when the desired escape is still blocked.
  const clear = reaches(desired, distance) ? desired
    : lane?.detour && reaches(lane.angle, distance) ? lane.angle
    : angles.slice(1).find(angle => reaches(angle, distance))
      ?? angles.find(angle => reaches(angle, distance * .45));
  const detour = clear !== undefined && clear !== desired;
  horse.escapeLane = { angle: clear ?? desired,
    time: detour ? tuning.escapeDetourSec ?? .45 : tuning.escapeRecheckSec ?? .16, detour };
  return horse.escapeLane.angle;
}

function gallopAvailable(horse: Horse, requested: boolean, dt: number, factor: number, cfg: HorseTuning): boolean {
  if (cfg.catalogCruiseScale === undefined) return requested;
  const galloping = requested && !horse.winded;
  horse.stamina = stepStamina(horse.stamina, galloping, Math.hypot(horse.vx, horse.vy) > 1, dt, factor, cfg.endurance ?? RIDE);
  if (horse.stamina === 0) horse.winded = true;
  else if (horse.stamina >= (cfg.resumeGallopStamina ?? .35)) horse.winded = false;
  return requested && !horse.winded;
}

/** Advance one horse. Rebuild `horseGrid` before stepping a batch to get deterministic separation. */
export function stepHorse(rng: Rng, h: Horse, dt: number, context: HorseStepContext, cfg: HorseTuning): void {
  if (dt <= 0) return;
  const stats = catalogHorse(h.number)?.stats;
  const sharedLocomotion = cfg.catalogCruiseScale !== undefined;
  const natural = sharedLocomotion && stats ? catalogLocomotion(h.number, stats) : undefined;
  const motion: LocomotionTuning = {
    accel: cfg.accel * (natural?.acceleration ?? (stats ? statScale(stats.acceleration, CATALOG_HORSE_MOVEMENT.acceleration) : 1)),
    turnRateRad: cfg.turnRateRad * (natural?.turning ?? (stats ? statScale(stats.turning, CATALOG_HORSE_MOVEMENT.turning) : 1)),
    stopDecel: cfg.stopDecel,
    cornerSpeedFloorPercent: cfg.cornerSpeedFloorPercent,
  };
  const normalPace = (cfg.normalSpeedPercent ?? RIDE.normalSpeedPercent) / 100;
  const cruiseSpeed = speedForHorse(h.number, cfg);
  const fleeSpeed = cruiseSpeed * cfg.fleeSpeedMult;
  const endurance = natural?.stamina ?? 1;

  const brake = () => {
    gallopAvailable(h, false, dt, endurance, cfg);
    Object.assign(h, stepLocomotion(h, h.angle, 0, dt, motion));
  };

  h.frameX = h.x; h.frameY = h.y;
  if (h.ropeOwner !== null) h.mode = 'roped';
  if (h.mode === 'roped') {
    const owner = context.riders[h.ropeOwner ?? -1];
    // The rope owner is the threat. A timed jerk still supplies the entire drag.
    if (owner && !h.jerking) {
      const away = Math.atan2(h.y - owner.y, h.x - owner.x);
      const gallop = gallopAvailable(h, true, dt, endurance, cfg);
      const speed = fleeSpeed * (gallop ? 1 : normalPace);
      const heading = escapeHeading(h, away, speed, dt, context, cfg);
      if (!sharedLocomotion) h.angle = heading;
      Object.assign(h, stepLocomotion(h, heading, speed, dt, motion, sharedLocomotion));
    } else {
      gallopAvailable(h, false, dt, endurance, cfg);
      h.speed = moveToward(h.speed, 0, motion.stopDecel * dt);
      h.vx = 0;
      h.vy = 0;
    }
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
    brake(); return;
  }
  if (h.mode === 'walk' || h.mode === 'flee' || h.mode === 'escape') {
    h.timer -= dt;
    if (h.timer <= 0) {
      if (h.mode === 'escape') h.targetable = true;
      beginGraze(rng, h, cfg);
      brake(); return;
    }
    let dx = h.tx - h.x, dy = h.ty - h.y, d = Math.hypot(dx, dy);
    if (d < 5) {
      if (h.mode === 'escape') h.targetable = true;
      beginGraze(rng, h, cfg); brake(); return;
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
    const want = Math.atan2(ay, ax);
    const fast = h.mode === 'flee' || h.mode === 'escape';
    const gallop = gallopAvailable(h, fast, dt, endurance, cfg);
    const targetSpeed = fast ? fleeSpeed * (gallop ? 1 : normalPace) : cruiseSpeed;
    const heading = fast ? escapeHeading(h, want, targetSpeed, dt, context, cfg) : want;
    Object.assign(h, stepLocomotion(h, heading, targetSpeed, dt, motion, sharedLocomotion));
    if (!context.unbounded) {
      h.x = clamp(h.x, h.radius, Math.max(h.radius, context.worldWidth - h.radius));
      h.y = clamp(h.y, h.radius, Math.max(h.radius, context.worldHeight - h.radius));
    }
  }
}
