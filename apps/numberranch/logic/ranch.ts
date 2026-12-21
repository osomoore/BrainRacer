import { catalogHorse } from '../catalog/catalog';
import { Rng } from '../../../src/core/rng';
import { COLLISION, DEXTERITY_JUMP, HORSE, LASSO, MATH, MAX_FRAME_SEC, RIDE, TOUCH, TOWN, WORLD } from '../config';
import { decoysFor, operandPool, unionPools } from './arithmetic';
import { SpatialGrid } from './collision';
import { bankedPoints, catchHorse, corralFull, emptyEquation, releaseLast, unloadCorral, type EquationState } from './equation';
import { createHorse, startEscape, stepHorse, type Horse } from './horse';
import { ambientPosition, riderCircles, supplyPosition } from './horseSupply';
import { castThrow, caughtByThrow, inThrowRange, nearestOnThrow, pullHorse, stepTugBar, type RopeThrow, type Tug } from './lasso';
import { resolveRideCollisions } from './rideCollisions';
import { stepRider, stepRiderDirection, type RideCommand, type RiderState } from './rider';
import type { PlayerSetup } from './save';
import type { Circle, Segment, Vec2 } from './types';
import { inView, project, type Viewport } from './view';
import { DEFAULT_RIDE_TWEAKS, type RideTweaks } from './rideTweaks';
import type { WorldLayout } from './worldGen';

export interface RanchCommand {
  move: RideCommand;
  direction?: Vec2;
  lasso: boolean;
  release: boolean;
  /** One edge after holding B through the release ring. */
  drop?: boolean;
  releaseProgress?: number;
  inTown?: boolean;
  /** Touch-only: tap-to-select stays because a phone has no heading to throw ahead with. */
  touch?: { targetId?: number | null; destination?: Vec2 | null; action?: 'lasso' | 'pull' | 'release' };
}

export interface EquationAward {
  id: number;
  points: number;
  seconds: number;
}

export interface RiderThrow {
  rope: RopeThrow;
  /** World-space throw length to the intercept or the full ray length on a miss. */
  distance: number;
  /** Rope extension, from 0 at the rider to 1 at `distance`. */
  progress: number;
  /** Live lariat loop position; outbound is fixed in world space, return chases the rider. */
  tipX: number;
  tipY: number;
  returning: boolean;
  /** Locked potential target; eligibility is checked again when the rope reaches it. */
  targetId: number | null;
  /** Touch throws are directed to a selected horse rather than a fixed ray. */
  directTarget?: boolean;
  throwSpeed?: number;
}

export interface RanchRider {
  state: RiderState;
  equation: EquationState;
  /** Touch-only selection; pads and keyboards never set this (they throw ahead instead). */
  targetId: number | null;
  destination: Vec2 | null;
  touchControl: boolean;
  tug: Tug | null;
  /** Locked lasso flight. `progress` extends the rope along `rope` by `distance`; returns after a miss. */
  throwing: RiderThrow | null;
  score: number;
  award: EquationAward | null;
  readonly operandNumbers: ReadonlySet<number>;
  readonly caughtNumbers: number[];
  lassoHeld: boolean;
  releaseHeld: boolean;
  /** Mount's remaining stamina, shown in the ride HUD. */
  stamina: number;
  /** Remaining airtime on a small-prop dexterity jump. */
  jumpTime: number;
  jumpDuration: number;
  jumpTarget: Circle | null;
}

interface RiderSetup extends PlayerSetup {
  score: number;
}

export interface TownDeposit { rider: number; points: number; horses: { number: number; lookId: number; seed: number }[] }
export interface MountModifiers {
  speed: number; acceleration: number; turning: number; stamina: number; braking: number;
  reach: number; grip: number; loop?: number; throwSpeed?: number; dexterity?: number;
}
const BASE_MOUNT: MountModifiers = { speed: 1, acceleration: 1, turning: 1, stamina: 1, braking: 1, reach: 1, grip: 1 };

export class Ranch {
  readonly horses: Horse[] = [];
  readonly riders: RanchRider[];
  readonly town: Vec2;
  private readonly rng: Rng;
  private readonly ambientPool: number[];
  private readonly horseGrid = new SpatialGrid<Horse>(COLLISION.gridCell);
  private readonly obstacleGrid = new SpatialGrid<Circle>(COLLISION.gridCell);
  private readonly retiredSupply = new Set<number>();
  private nextHorseId = 0;
  private nextAwardId = 0;
  private readonly worldSeed: number;
  private readonly solidEdges: readonly Segment[];
  private readonly modifiers: MountModifiers[];
  private readonly trips: { number: number; lookId: number; seed: number }[][];

  constructor(private readonly world: WorldLayout, seed: number, setups: readonly RiderSetup[], public capacity: number,
    private readonly ambientCount: number = HORSE.ambientCount, private readonly rideTweaks: RideTweaks = DEFAULT_RIDE_TWEAKS,
    townEdges: readonly Segment[] = []) {
    this.solidEdges = [...world.cliffs, ...townEdges];
    this.worldSeed = seed;
    this.rng = new Rng(seed).fork(2);
    const pools = setups.map(({ difficulty, op }) => operandPool(MATH.range[difficulty][op]));
    this.ambientPool = unionPools(...pools);
    this.riders = setups.map(({ op, score }, i) => ({
      state: { ...(world.spawns[i] ?? world.spawns[0]), angle: 0, speed: 0, vx: 0, vy: 0 },
      equation: emptyEquation(op), targetId: null, destination: null, touchControl: false, tug: null, throwing: null,
      score, award: null,
      operandNumbers: new Set(pools[i]), caughtNumbers: [],
      lassoHeld: true, releaseHeld: true, stamina: 1, jumpTime: 0, jumpDuration: 0, jumpTarget: null,
    }));
    this.modifiers = this.riders.map(() => BASE_MOUNT);
    this.trips = this.riders.map(() => []);
    this.town = { x: world.width / 2, y: world.height / 2 };
    this.obstacleGrid.build([...world.rocks, ...world.cacti]);
    this.refillAmbient(true);
  }

  step(commands: readonly RanchCommand[], views: readonly Viewport[], elapsed: number,
    limitMove?: (states: readonly RiderState[], index: number, displacement: Vec2) => Vec2): TownDeposit[] {
    const dt = Math.min(MAX_FRAME_SEC, elapsed);
    this.riders.forEach(rider => {
      rider.jumpTime = Math.max(0, rider.jumpTime - dt);
      if (rider.jumpTime === 0) rider.jumpTarget = null;
    });
    this.horseGrid.build(this.horses);
    this.riders.forEach((rider, i) => this.applyCommand(rider, i, commands[i], views[i], views));
    this.riders.forEach((rider, i) => {
      const command = commands[i];
      const destination = rider.destination;
      const possible = rider.targetId === null ? undefined : this.horses.find((horse) => horse.id === rider.targetId);
      const target = possible && possible.ropeOwner === null && possible.targetable && !this.retiredSupply.has(possible.id)
        && (rider.equation.answer !== null || rider.operandNumbers.has(possible.number)) ? possible : undefined;
      const tugHorse = rider.touchControl && rider.tug ? this.horses.find((horse) => horse.id === rider.tug?.horseId) : undefined;
      const chase = target && !this.canLasso(i, target);
      const move = command.move;
      let direction = command.direction;
      const aim = rider.touchControl && tugHorse ? tugHorse : chase ? target : destination;
      if (rider.touchControl && aim) {
        const dx = aim.x - rider.state.x;
        const dy = aim.y - rider.state.y;
        const distance = Math.hypot(dx, dy);
        const approach = chase ? 1 : Math.min(1, Math.max(0, (distance - TOUCH.arrivalRadius) / TOUCH.brakingDistance));
        direction = approach > 0 ? { x: dx / distance * approach, y: dy / distance * approach } : { x: 0, y: 0 };
      }
      const before = rider.state;
      if (command.inTown) {
        rider.state = { ...before, speed: 0, vx: 0, vy: 0 };
        return;
      }
      const mods = this.modifiers[i];
      const drive = direction ? Math.hypot(direction.x, direction.y) : move.throttle;
      const maxBeforeStamina = this.rideTweaks.riderMaxSpeed * mods.speed;
      const galloping = before.speed >= maxBeforeStamina * 0.72 && drive > 0.65;
      rider.stamina = Math.max(0, Math.min(1, rider.stamina + dt * (galloping
        ? -RIDE.gallopStaminaDrain / Math.max(0.65, mods.stamina)
        : RIDE.staminaRecovery * (drive <= 0.05 ? 1 : 0.22))));
      const endurance = RIDE.exhaustedSpeed + (1 - RIDE.exhaustedSpeed) * Math.min(1, rider.stamina / 0.55);
      const tuning = { ...RIDE, maxSpeed: maxBeforeStamina * endurance,
        accel: this.rideTweaks.riderAccel * mods.acceleration, turnRateRad: RIDE.turnRateRad * mods.turning,
        stopDecel: RIDE.stopDecel * mods.braking };
      const candidate = direction ? stepRiderDirection(before, direction, dt, tuning) : stepRider(before, move, dt, tuning);
      const displacement = { x: candidate.x - before.x, y: candidate.y - before.y };
      const accepted = limitMove?.(this.riders.map((r) => r.state), i, displacement) ?? displacement;
      rider.state = { ...candidate, x: before.x + accepted.x, y: before.y + accepted.y,
        vx: Math.abs(accepted.x - displacement.x) + Math.abs(accepted.y - displacement.y) > 1e-6
          ? accepted.x / Math.max(dt, 1e-6) : candidate.vx,
        vy: Math.abs(accepted.x - displacement.x) + Math.abs(accepted.y - displacement.y) > 1e-6
          ? accepted.y / Math.max(dt, 1e-6) : candidate.vy };
    });
    this.advanceHerd(dt);

    const deposits: TownDeposit[] = [];
    this.riders.forEach((rider, i) => {
      if (commands[i]?.inTown) return;
      if (rider.award) {
        rider.award.seconds -= dt;
        if (rider.award.seconds <= 0) rider.award = null;
      }
      this.advanceTug(rider, i, dt);
      this.advanceThrow(rider, i, dt);
      this.ensureSupply(rider, i, views[i]);
      if (corralFull(rider.equation, this.capacity)
        && Math.hypot(this.town.x - rider.state.x, this.town.y - rider.state.y) <= TOWN.radius) {
        const points = bankedPoints(rider.equation);
        rider.score += points;
        rider.equation = unloadCorral(rider.equation);
        deposits.push({ rider: i, points, horses: this.trips[i].splice(0).filter(horse => catalogHorse(horse.number)) });
        rider.targetId = null; rider.destination = null; rider.state = { ...rider.state, speed: 0, vx: 0, vy: 0 };
      }
    });
    this.refillAmbient(false, views);
    return deposits;
  }

  setMountModifiers(index: number, mods: MountModifiers | undefined): void { this.modifiers[index] = mods ? { ...BASE_MOUNT, ...mods } : BASE_MOUNT; }
  canLasso(index: number, horse: Horse): boolean { return inThrowRange(this.riders[index].state, horse, this.modifiers[index].reach); }
  atTown(index: number): boolean { return Math.hypot(this.town.x - this.riders[index].state.x, this.town.y - this.riders[index].state.y) <= TOWN.radius; }
  returnTripHorses(index: number, horses: readonly { number: number; lookId: number; seed: number }[], views: readonly Viewport[]): void {
    const desired = Math.max(0, this.ambientCount - this.riders.reduce((n, r) => n + r.caughtNumbers.length, 0));
    let ambientCount = this.horses.filter((h) => h.supplyFor === null).length;
    for (const tripHorse of horses) {
      const replaceable = ambientCount >= desired
        ? this.horses.filter(horse => horse.supplyFor === null && horse.ropeOwner === null)
        : [];
      const replacement = replaceable.find(horse => views.every(view => !inView(view, horse))) ?? replaceable[0];
      if (ambientCount >= desired && !replacement) break;

      const rng = new Rng(tripHorse.seed);
      const occupied = this.occupied().filter(circle => circle !== replacement);
      const offscreen = views[0] && supplyPosition(rng, this.world, tripHorse.number, occupied, views[0]);
      const position = offscreen ?? ambientPosition(rng, this.world, tripHorse.number, occupied, this.riders[index].state)
        ?? ambientPosition(rng, this.world, tripHorse.number, occupied);
      if (!position) continue;

      if (replacement) this.removeHorse(replacement);
      else ambientCount++;
      const horse = createHorse(rng, ++this.nextHorseId, tripHorse.number, position, HORSE);
      horse.appearanceId = tripHorse.lookId;
      horse.potentialSeed = tripHorse.seed;
      this.horses.push(horse);
    }
  }

  /** Drain held gameplay inputs while the admin overlay owns them. */
  syncHeldInputs(commands: readonly RanchCommand[]): void {
    this.riders.forEach((rider, i) => {
      const command = commands[i];
      rider.lassoHeld = command.lasso;
      rider.releaseHeld = command.release;
    });
  }

  townDirection(rider: RanchRider, view: Viewport): Vec2 | null {
    if (!corralFull(rider.equation, this.capacity)) return null;
    const origin = project(view, rider.state);
    const town = project(view, this.town);
    return { x: town.x - origin.x, y: town.y - origin.y };
  }

  private applyCommand(rider: RanchRider, index: number, command: RanchCommand, view: Viewport,
      views: readonly Viewport[]): void {
    if (command.inTown) {
      rider.targetId = null; rider.destination = null;
      rider.lassoHeld = command.lasso; rider.releaseHeld = command.release;
      return;
    }
    const throwPress = command.lasso && !rider.lassoHeld;
    const releasePress = command.release && !rider.releaseHeld;
    rider.lassoHeld = command.lasso;
    rider.releaseHeld = command.release;
    const eligible = (horse: Horse) => this.canRope(rider, horse);
    if (command.touch && rider.targetId !== null) {
      const selected = this.horses.find((horse) => horse.id === rider.targetId);
      const heldByThisRider = rider.tug?.horseId === rider.targetId;
      if (!selected || (!heldByThisRider && !eligible(selected))) rider.targetId = null;
    }

    if (command.touch) {
      rider.touchControl = true;
      if (command.touch.destination !== undefined) {
        const destination = command.touch.destination;
        rider.destination = destination && destination.x >= 0 && destination.x <= this.world.width
          && destination.y >= 0 && destination.y <= this.world.height ? destination : null;
        if (rider.destination) rider.targetId = null;
      }
      if (command.touch.targetId !== undefined) {
        if (command.touch.targetId === null) rider.targetId = null;
        else {
          const requested = this.horses.find((horse) => horse.id === command.touch?.targetId);
          rider.targetId = requested && eligible(requested) && inView(view, requested)
            ? requested.id : null;
          if (rider.targetId !== null) rider.destination = null;
        }
      }
      if (command.touch.action === 'release') {
        if (rider.tug) {
          const horse = this.horses.find(({ id }) => id === rider.tug?.horseId);
          rider.tug = null;
          if (horse) { horse.ropeOwner = null; horse.jerking = false; this.escapeHorse(horse, rider.state); }
        } else this.releaseHorse(rider, index, views);
      }
    } else rider.touchControl = false;

    const releasedTug = releasePress && !!rider.tug;
    if (releasedTug && rider.tug) {
      const horse = this.horses.find(({ id }) => id === rider.tug?.horseId);
      rider.tug = null;
      if (horse) { horse.ropeOwner = null; horse.jerking = false; this.escapeHorse(horse, rider.state); }
    }
    if (releasePress && rider.throwing) rider.throwing.returning = true;
    if (command.drop && !releasedTug && !rider.tug) this.releaseHorse(rider, index, views);

    if (rider.tug) {
      // Already roped: another throw-button press pulls instead of casting a new throw.
      const pullPress = command.touch ? command.touch.action === 'pull' : throwPress;
      if (pullPress) {
        rider.tug.pullRequested = true;
        // Mark the horse slack right away (not just once advanceTug runs below) so this same
        // frame's advanceHerd — which runs before advanceTug — doesn't sneak in one more frame
        // of fleeing before the jerk's own drag takes over.
        const horse = this.horses.find(({ id }) => id === rider.tug?.horseId);
        if (horse) horse.jerking = true;
      }
      if (!command.touch) rider.targetId = null;
      return;
    }
    if (rider.throwing && ((!command.touch && throwPress) || command.touch?.action === 'lasso')) rider.throwing = null;
    if (rider.throwing) return;
    if (corralFull(rider.equation, this.capacity)) { rider.targetId = null; return; }

    const mods = this.modifiers[index];
    const loopRadius = this.rideTweaks.loopRadius * (mods.loop ?? 1);
    if (command.touch) {
      if (command.touch.action === 'lasso' && rider.targetId !== null) {
        const target = this.horses.find((horse) => horse.id === rider.targetId && eligible(horse));
        if (target && inThrowRange(rider.state, target, mods.reach)) {
          const dx = target.x - rider.state.x, dy = target.y - rider.state.y;
          const distance = Math.hypot(dx, dy) || 1;
          const rope = { originX: rider.state.x, originY: rider.state.y, dirX: dx / distance, dirY: dy / distance,
            range: LASSO.rangePx * mods.reach, loopRadius };
          rider.throwing = { rope, distance, progress: 0, tipX: rope.originX, tipY: rope.originY,
            returning: false, targetId: target.id, directTarget: true, throwSpeed: mods.throwSpeed };
          rider.destination = null;
        }
      }
      return;
    }

    // Pad/keyboard: A throws straight ahead rather than selecting a target (decision 21). The
    // throw's aim is resolved once, right here, against the rider's state at the moment of the
    // press — never re-aimed on later frames. There is no cooldown: a press always throws, even
    // one that interrupts a miss animation still playing in the view layer.
    if (throwPress) {
      const rope = castThrow(rider.state, mods.reach, loopRadius);
      const caught = nearestOnThrow(rope, this.horses, eligible);
      const distance = caught ? (caught.x - rope.originX) * rope.dirX + (caught.y - rope.originY) * rope.dirY : rope.range;
      rider.throwing = { rope, distance: Math.min(rope.range, Math.max(1, distance)), progress: 0,
        tipX: rope.originX, tipY: rope.originY, returning: false, targetId: caught?.id ?? null, throwSpeed: mods.throwSpeed };
    }
  }

  private canRope(rider: RanchRider, horse: Horse): boolean {
    return horse.ropeOwner === null && horse.targetable && !this.retiredSupply.has(horse.id)
      && (rider.equation.answer !== null || rider.operandNumbers.has(horse.number));
  }

  private advanceThrow(rider: RanchRider, index: number, dt: number): void {
    const flight = rider.throwing;
    if (!flight) return;
    const duration = this.rideTweaks.throwDurationSec / (flight.throwSpeed ?? 1);
    const segmentDuration = duration * Math.max(0.08, flight.distance / Math.max(1, flight.rope.range));
    const step = dt / segmentDuration;
    if (!flight.returning) {
      const liveDistance = Math.hypot(flight.tipX - rider.state.x, flight.tipY - rider.state.y);
      if (liveDistance > flight.rope.range) {
        // Rider movement can pull the frozen endpoint outside live rope length. Retract the
        // current tip from where it is; never snap it back to the original cast line.
        flight.returning = true;
      } else {
        const along = flight.distance * flight.progress;
        const nextAlong = Math.min(flight.distance, along + flight.rope.range / duration * dt);
        const nextX = flight.rope.originX + flight.rope.dirX * nextAlong;
        const nextY = flight.rope.originY + flight.rope.dirY * nextAlong;
        if (Math.hypot(nextX - rider.state.x, nextY - rider.state.y) > flight.rope.range) {
          const ox = flight.rope.originX - rider.state.x;
          const oy = flight.rope.originY - rider.state.y;
          const projection = ox * flight.rope.dirX + oy * flight.rope.dirY;
          const discriminant = projection * projection - (ox * ox + oy * oy - flight.rope.range ** 2);
          const maxAlong = Math.max(along, -projection + Math.sqrt(Math.max(0, discriminant)));
          const clamped = Math.min(nextAlong, maxAlong);
          flight.tipX = flight.rope.originX + flight.rope.dirX * clamped;
          flight.tipY = flight.rope.originY + flight.rope.dirY * clamped;
          flight.progress = clamped / flight.distance;
          flight.returning = true;
        } else {
          flight.tipX = nextX;
          flight.tipY = nextY;
          flight.progress = nextAlong / flight.distance;
          if (nextAlong < flight.distance) return;
          flight.returning = true;
        }
      }
      if (flight.returning && flight.progress < 1) return;
      const targetId = flight.targetId;
      const caught = targetId === null ? undefined
        : this.horses.find(horse => horse.id === targetId && this.canRope(rider, horse)
          && (flight.directTarget || Math.hypot(horse.x - flight.tipX, horse.y - flight.tipY)
            <= horse.radius + (flight.rope.loopRadius ?? LASSO.loopRadius))
          && (flight.directTarget || caughtByThrow(flight.rope, horse)));
      if (caught) {
        caught.ropeOwner = index;
        caught.mode = 'roped';
        rider.tug = { horseId: caught.id, progress: LASSO.initialProgress, pullRequested: false, jerkTimeLeft: 0, jerkRemainingPx: 0 };
        rider.throwing = null;
      } else {
        flight.returning = true;
      }
    } else {
      const dx = rider.state.x - flight.tipX;
      const dy = rider.state.y - flight.tipY;
      const remaining = Math.hypot(dx, dy);
      const pull = Math.min(remaining, (flight.rope.range / duration) * dt);
      if (remaining > 1e-6) {
        flight.tipX += dx / remaining * pull;
        flight.tipY += dy / remaining * pull;
      }
      flight.progress = Math.max(0, flight.progress - step);
      if (remaining <= pull + 1e-6) rider.throwing = null;
    }
  }

  private advanceHerd(dt: number): void {
    const states = this.riders.map((rider) => rider.state);
    const active = this.horses.filter((horse) => horse.ropeOwner !== null || horse.mode === 'escape'
      || states.some((rider) => Math.hypot(horse.x - rider.x, horse.y - rider.y) <= HORSE.activeDistance));
    this.horseGrid.build(active);
    const context = { riders: states, horseGrid: this.horseGrid, worldWidth: this.world.width, worldHeight: this.world.height };
    for (const horse of active) stepHorse(this.rng, horse, dt, context, HORSE);
    this.horseGrid.build(active);
    const jumpingProps = new Map<number, Circle>();
    this.riders.forEach((rider, index) => {
      const mod = this.modifiers[index];
      if (rider.jumpTime <= 0 && (mod.dexterity ?? mod.turning) >= DEXTERITY_JUMP.minDexterity
        && Math.hypot(rider.state.vx, rider.state.vy) >= DEXTERITY_JUMP.minSpeed) {
        const speed = Math.hypot(rider.state.vx, rider.state.vy) || 1;
        const nearby = this.obstacleGrid.queryRadius(rider.state.x, rider.state.y,
          RIDE.radius + DEXTERITY_JUMP.maxPropRadius + DEXTERITY_JUMP.approachDistance);
        const obstacle = nearby.find(item => item.radius <= DEXTERITY_JUMP.maxPropRadius
          && Math.hypot(item.x - rider.state.x, item.y - rider.state.y)
            <= RIDE.radius + item.radius + DEXTERITY_JUMP.approachDistance
          && ((item.x - rider.state.x) * rider.state.vx + (item.y - rider.state.y) * rider.state.vy) / speed
            >= Math.max(0, Math.hypot(item.x - rider.state.x, item.y - rider.state.y) - RIDE.radius - item.radius)
              * DEXTERITY_JUMP.forwardAlignment);
        if (obstacle) {
          const dx = obstacle.x - rider.state.x, dy = obstacle.y - rider.state.y;
          const crossing = Math.max(0, (dx * rider.state.vx + dy * rider.state.vy) / speed)
            + obstacle.radius + RIDE.radius;
          rider.jumpDuration = Math.min(DEXTERITY_JUMP.maxFlightSec,
            Math.max(DEXTERITY_JUMP.flightSec, crossing / speed));
          rider.jumpTime = rider.jumpDuration;
          rider.jumpTarget = obstacle;
        }
      }
      if (rider.jumpTime > 0 && rider.jumpTarget) jumpingProps.set(index, rider.jumpTarget);
    });
    resolveRideCollisions(states, active, this.horseGrid, this.obstacleGrid, this.solidEdges, dt, {
      riderRadius: RIDE.radius, riderMass: RIDE.mass, obstacleMass: WORLD.obstacleMass,
      obstacleRadiusMax: Math.max(WORLD.rockRadius[1], WORLD.cactusRadius[1]), obstaclePadding: COLLISION.obstaclePadding,
      worldWidth: this.world.width, worldHeight: this.world.height,
      jumpingProps,
    });
  }

  private advanceTug(rider: RanchRider, index: number, dt: number): void {
    if (!rider.tug) return;
    const horse = this.horses.find(({ id }) => id === rider.tug?.horseId);
    if (!horse) { rider.tug = null; return; }
    const tug = rider.tug;
    if (tug.pullRequested && tug.jerkTimeLeft <= 0) {
      // Starts a jerk: a short animated drag toward the rider (never a jump), paid for with a
      // flat slice of the tug bar up front. This cost is what stops mashing now that the old
      // throw/pull cooldown is gone (decision 21) — jerks also can't overlap, since a new one is
      // ignored while `jerkTimeLeft` is still counting down.
      tug.jerkTimeLeft = LASSO.jerkDurationSec;
      tug.jerkRemainingPx = LASSO.jerkDistancePx;
      // Snap float dust from repeated subtraction (e.g. 5 x 0.2) down to exactly 0, so the bar
      // reliably empties rather than parking a hair above zero.
      const afterCost = tug.progress - this.rideTweaks.jerkCost;
      tug.progress = afterCost <= 1e-9 ? 0 : afterCost;
      horse.speed *= LASSO.pullSlowFactor;
    }
    tug.pullRequested = false;
    if (tug.jerkTimeLeft > 0) {
      const step = Math.min(tug.jerkRemainingPx, (LASSO.jerkDistancePx / LASSO.jerkDurationSec) * dt);
      pullHorse(rider.state, horse, step);
      tug.jerkRemainingPx -= step;
      tug.jerkTimeLeft = Math.max(0, tug.jerkTimeLeft - dt);
    }
    // Read by next frame's stepHorse (advanceHerd runs before this): held true for as long as the
    // drag is still running, so the horse stays slack instead of fleeing mid-jerk.
    horse.jerking = tug.jerkTimeLeft > 0;
    const distance = Math.hypot(rider.state.x - horse.x, rider.state.y - horse.y);
    const progress = tug.progress = tug.progress <= 0 ? 0
      : stepTugBar(distance, horse.number, tug.progress, dt, this.modifiers[index].grip);
    if (progress > 0 && progress < 1) return;

    rider.tug = null;
    horse.ropeOwner = null;
    horse.jerking = false;
    if (progress === 0 || corralFull(rider.equation, this.capacity)
      || (rider.equation.answer === null && !rider.operandNumbers.has(horse.number))) {
      this.escapeHorse(horse, rider.state);
      return;
    }
    const outcome = catchHorse(rider.equation, horse.number, MATH.scoreBand);
    rider.equation = outcome.state;
    if (outcome.kind === 'bounced') {
      this.escapeHorse(horse, rider.state);
      return;
    }
    this.removeHorse(horse);
    this.trips[index].push({ number: horse.number, lookId: horse.appearanceId ?? horse.id, seed: horse.potentialSeed ?? (this.worldSeed ^ Math.imul(horse.id, 0x9e3779b1)) >>> 0 });
    if (outcome.kind === 'completed') {
      rider.caughtNumbers.length = 0;
      rider.award = { id: ++this.nextAwardId, points: outcome.banked.points, seconds: TOWN.awardSec };
      this.clearSupply(index);
    } else {
      rider.caughtNumbers.push(horse.number);
    }
  }

  private releaseHorse(rider: RanchRider, index: number, views: readonly Viewport[]): void {
    const number = rider.caughtNumbers.pop();
    if (number === undefined) return;
    this.trips[index].pop();
    // The displayed subtraction slots are ordered by value. The remaining horse is the first catch.
    const released = releaseLast(rider.equation);
    rider.equation = { ...released, a: rider.caughtNumbers[0] ?? null };
    this.clearSupply(index);
    const occupied = this.occupied();
    const distance = LASSO.returnSpawnOffset;
    const position = ambientPosition(this.rng, this.world, number, occupied, rider.state, [distance, distance * 2])
      ?? ambientPosition(this.rng, this.world, number, occupied);
    if (!position) return;
    const ambient = this.horses.filter((horse) => horse.supplyFor === null);
    if (ambient.length >= this.ambientCount) {
      const offscreen = ambient.find((horse) => horse.ropeOwner === null && views.every((v) => !inView(v, horse)));
      const replacement = offscreen ?? ambient.find((horse) => horse.ropeOwner === null);
      if (replacement) this.removeHorse(replacement);
    }
    this.escapeHorse(this.addHorse(number, position, null), rider.state);
  }

  private ensureSupply(rider: RanchRider, owner: number, view: Viewport): void {
    const answer = rider.equation.answer;
    if (answer === null) return;
    const numbers = [answer, ...decoysFor(answer, MATH.decoyOffsets, MATH.maxHorseNumber)];
    const herd = this.horses.filter((horse) => horse.supplyFor === owner && !this.retiredSupply.has(horse.id));
    let center: Vec2 | undefined = herd.find((horse) => horse.number === answer);
    for (const number of numbers) {
      if (herd.some((horse) => horse.number === number)) continue;
      const position = supplyPosition(this.rng, this.world, number, this.occupied(), view, center);
      if (position) {
        this.addHorse(number, position, owner);
        center ??= position;
      }
    }
  }

  private clearSupply(owner: number): void {
    for (const horse of [...this.horses]) {
      if (horse.supplyFor !== owner) continue;
      if (horse.ropeOwner !== null) this.retiredSupply.add(horse.id);
      else this.removeHorse(horse);
    }
  }

  private escapeHorse(horse: Horse, threat: Vec2): void {
    if (this.retiredSupply.has(horse.id)) this.removeHorse(horse);
    else startEscape(horse, threat, this.rng, HORSE);
  }

  private refillAmbient(initial: boolean, views: readonly Viewport[] = []): void {
    const caught = this.riders.reduce((count, rider) => count + rider.caughtNumbers.length, 0);
    const ambient = this.horses.filter((horse) => horse.supplyFor === null).length;
    for (let i = ambient; i < this.ambientCount - caught; i++) {
      const number = this.rng.pick(this.ambientPool);
      const rider = initial ? this.riders[Math.floor(i / HORSE.initialNearRider)] : undefined;
      const occupied = this.occupied();
      const position = (rider && ambientPosition(this.rng, this.world, number, occupied, rider.state))
        ?? ambientPosition(this.rng, this.world, number, occupied);
      if (position && views.every((view) => !inView(view, { ...position, radius: HORSE.maxRadius }))) {
        this.addHorse(number, position, null);
      }
    }
  }

  private occupied(): Circle[] {
    return [...this.horses, ...riderCircles(this.riders.map((rider) => rider.state))];
  }

  private addHorse(number: number, position: Vec2, owner: number | null): Horse {
    const horse = createHorse(this.rng, ++this.nextHorseId, number, position, HORSE, owner);
    this.horses.push(horse);
    return horse;
  }

  private removeHorse(horse: Horse): void {
    this.retiredSupply.delete(horse.id);
    const index = this.horses.indexOf(horse);
    if (index >= 0) this.horses.splice(index, 1);
  }
}
