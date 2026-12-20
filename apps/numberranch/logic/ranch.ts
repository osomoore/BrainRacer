import { Rng } from '../../../src/core/rng';
import { COLLISION, HORSE, LASSO, MATH, MAX_FRAME_SEC, RIDE, TOUCH, TOWN, WORLD } from '../config';
import { decoysFor, operandPool, unionPools } from './arithmetic';
import { SpatialGrid } from './collision';
import { bankedPoints, catchHorse, corralFull, emptyEquation, releaseLast, unloadCorral, type EquationState } from './equation';
import { createHorse, startEscape, stepHorse, type Horse } from './horse';
import { ambientPosition, riderCircles, supplyPosition } from './horseSupply';
import { castThrow, inThrowRange, nearestOnThrow, pullHorse, stepTugBar, type Tug } from './lasso';
import { resolveRideCollisions } from './rideCollisions';
import { stepRider, stepRiderDirection, type RideCommand, type RiderState } from './rider';
import type { PlayerSetup } from './save';
import type { Circle, Vec2 } from './types';
import { inView, project, type Viewport } from './view';
import type { WorldLayout } from './worldGen';

export interface RanchCommand {
  move: RideCommand;
  direction?: Vec2;
  lasso: boolean;
  release: boolean;
  inTown?: boolean;
  /** Touch-only: tap-to-select stays because a phone has no heading to throw ahead with. */
  touch?: { targetId?: number | null; destination?: Vec2 | null; action?: 'lasso' | 'pull' | 'release' };
}

export interface EquationAward {
  id: number;
  points: number;
  seconds: number;
}

export interface RanchRider {
  state: RiderState;
  equation: EquationState;
  /** Touch-only selection; pads and keyboards never set this (they throw ahead instead). */
  targetId: number | null;
  destination: Vec2 | null;
  touchControl: boolean;
  tug: Tug | null;
  /** Seconds left before another throw is allowed, set on a miss so throws can't be spammed. */
  throwCooldown: number;
  /** Increments on every miss; the view layer can watch this to play a throw-and-miss animation. */
  missId: number;
  score: number;
  award: EquationAward | null;
  readonly operandNumbers: ReadonlySet<number>;
  readonly caughtNumbers: number[];
  lassoHeld: boolean;
  releaseHeld: boolean;
}

interface RiderSetup extends PlayerSetup {
  score: number;
}

export interface TownDeposit { rider: number; points: number; horses: { number: number; lookId: number; seed: number }[] }
export interface MountModifiers { speed: number; acceleration: number; turning: number; stamina: number; braking: number; reach: number; grip: number }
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
  private readonly modifiers: MountModifiers[];
  private readonly trips: { number: number; lookId: number; seed: number }[][];
  private readonly movingSeconds: number[];

  constructor(private readonly world: WorldLayout, seed: number, setups: readonly RiderSetup[], public capacity: number,
    private readonly ambientCount: number = HORSE.ambientCount) {
    this.worldSeed = seed;
    this.rng = new Rng(seed).fork(2);
    const pools = setups.map(({ difficulty, op }) => operandPool(MATH.range[difficulty][op]));
    this.ambientPool = unionPools(...pools);
    this.riders = setups.map(({ op, score }, i) => ({
      state: { ...(world.spawns[i] ?? world.spawns[0]), angle: 0, speed: 0, vx: 0, vy: 0 },
      equation: emptyEquation(op), targetId: null, destination: null, touchControl: false, tug: null,
      throwCooldown: 0, missId: 0, score, award: null,
      operandNumbers: new Set(pools[i]), caughtNumbers: [],
      lassoHeld: true, releaseHeld: true,
    }));
    this.modifiers = this.riders.map(() => BASE_MOUNT);
    this.trips = this.riders.map(() => []);
    this.movingSeconds = this.riders.map(() => 0);
    this.town = { x: world.width / 2, y: world.height / 2 };
    this.obstacleGrid.build([...world.rocks, ...world.cacti]);
    this.refillAmbient(true);
  }

  step(commands: readonly RanchCommand[], views: readonly Viewport[], elapsed: number,
    limitMove?: (states: readonly RiderState[], index: number, displacement: Vec2) => Vec2): TownDeposit[] {
    const dt = Math.min(MAX_FRAME_SEC, elapsed);
    this.horseGrid.build(this.horses);
    this.riders.forEach((rider, i) => this.applyCommand(rider, i, commands[i], views[i], views, dt));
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
      if (before.speed > 1 && drive > 0) this.movingSeconds[i] += dt;
      else if (drive <= 0) {
        this.movingSeconds[i] = Math.max(0, this.movingSeconds[i] - dt * 0.5);
      }
      const staminaBoost = mods.stamina > 1 ? Math.min(0.15, (mods.stamina - 1) * Math.min(1, this.movingSeconds[i] / 10) * 0.1) : 0;
      const tuning = { ...RIDE, maxSpeed: RIDE.maxSpeed * mods.speed * (1 + staminaBoost),
        accel: RIDE.accel * mods.acceleration, turnRateRad: RIDE.turnRateRad * mods.turning,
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
      this.ensureSupply(rider, i, views[i]);
      if (corralFull(rider.equation, this.capacity)
        && Math.hypot(this.town.x - rider.state.x, this.town.y - rider.state.y) <= TOWN.radius) {
        const points = bankedPoints(rider.equation);
        rider.score += points;
        rider.equation = unloadCorral(rider.equation);
        deposits.push({ rider: i, points, horses: this.trips[i].splice(0) });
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
      views: readonly Viewport[], dt: number): void {
    if (command.inTown) {
      rider.targetId = null; rider.destination = null;
      rider.lassoHeld = command.lasso; rider.releaseHeld = command.release;
      return;
    }
    const throwPress = command.lasso && !rider.lassoHeld;
    const undoCatch = command.release && !rider.releaseHeld;
    rider.lassoHeld = command.lasso;
    rider.releaseHeld = command.release;
    rider.throwCooldown = Math.max(0, rider.throwCooldown - dt);
    const eligible = (horse: Horse) => horse.ropeOwner === null && horse.targetable && this.horses.includes(horse)
      && !this.retiredSupply.has(horse.id) && (rider.equation.answer !== null || rider.operandNumbers.has(horse.number));
    if (command.touch && rider.targetId !== null) {
      const selected = this.horses.find((horse) => horse.id === rider.targetId);
      if (!selected || !eligible(selected)) rider.targetId = null;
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
          if (horse) { horse.ropeOwner = null; this.escapeHorse(horse, rider.state); }
        } else this.releaseHorse(rider, index, views);
      }
    } else rider.touchControl = false;

    if (undoCatch) this.releaseHorse(rider, index, views);

    if (rider.tug) {
      // Already roped: another throw-button press pulls instead of casting a new throw.
      const pullPress = command.touch ? command.touch.action === 'pull' : throwPress;
      if (pullPress) rider.tug.pullRequested = true;
      rider.targetId = null;
      return;
    }
    if (corralFull(rider.equation, this.capacity)) { rider.targetId = null; return; }

    if (command.touch) {
      if (command.touch.action === 'lasso' && rider.targetId !== null) {
        const target = this.horses.find((horse) => horse.id === rider.targetId && eligible(horse));
        if (target && inThrowRange(rider.state, target, this.modifiers[index].reach)) {
          target.ropeOwner = index;
          target.mode = 'roped';
          rider.tug = { horseId: target.id, progress: LASSO.initialProgress, pullRequested: false, pullCooldown: 0 };
          rider.targetId = null;
          rider.destination = null;
        }
      }
      return;
    }

    // Pad/keyboard: A throws straight ahead rather than selecting a target (decision 21). The
    // throw's aim is resolved once, right here, against the rider's state at the moment of the
    // press — never re-aimed on later frames.
    if (throwPress && rider.throwCooldown <= 0) {
      const rope = castThrow(rider.state, this.modifiers[index].reach);
      const caught = nearestOnThrow(rope, this.horses, eligible);
      if (caught) {
        caught.ropeOwner = index;
        caught.mode = 'roped';
        rider.tug = { horseId: caught.id, progress: LASSO.initialProgress, pullRequested: false, pullCooldown: 0 };
      } else {
        rider.throwCooldown = LASSO.missCooldownSec;
        rider.missId++;
      }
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
    resolveRideCollisions(states, active, this.horseGrid, this.obstacleGrid, this.world.cliffs, dt, {
      riderRadius: RIDE.radius, riderMass: RIDE.mass, obstacleMass: WORLD.obstacleMass,
      obstacleRadiusMax: Math.max(WORLD.rockRadius[1], WORLD.cactusRadius[1]), obstaclePadding: COLLISION.obstaclePadding,
      worldWidth: this.world.width, worldHeight: this.world.height,
    });
  }

  private advanceTug(rider: RanchRider, index: number, dt: number): void {
    if (!rider.tug) return;
    const horse = this.horses.find(({ id }) => id === rider.tug?.horseId);
    if (!horse) { rider.tug = null; return; }
    const tug = rider.tug;
    tug.pullCooldown = Math.max(0, tug.pullCooldown - dt);
    if (tug.pullRequested && tug.pullCooldown <= 0) {
      // Pulls close distance only — the bar below fills through that distance, through riding,
      // never directly, so mashing the throw button alone can't win a tug (decision 21).
      pullHorse(rider.state, horse);
      tug.pullCooldown = LASSO.pullCooldownSec;
    }
    tug.pullRequested = false;
    const distance = Math.hypot(rider.state.x - horse.x, rider.state.y - horse.y);
    const progress = tug.progress = stepTugBar(distance, horse.number, tug.progress, dt, this.modifiers[index].grip);
    if (progress > 0 && progress < 1) return;

    rider.tug = null;
    horse.ropeOwner = null;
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
    this.trips[index].push({ number: horse.number, lookId: horse.id, seed: (this.worldSeed ^ Math.imul(horse.id, 0x9e3779b1)) >>> 0 });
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
