import { catalogHorse } from '../catalog/catalog';
import { Rng } from '../../../src/core/rng';
import { COLLISION, DEXTERITY_JUMP, HORSE, LASSO, MATH, MAX_FRAME_SEC, PASTURE_VIEW, PROCEDURAL_HORSE, RIDE, STARTER_HORSE_NUMBER, TOUCH, TOWN, WORLD, WORLD_STREAM } from '../config';
import { decoysFor, operandPool, unionPools } from './arithmetic';
import { closestPointOnSegment, SpatialGrid } from './collision';
import { bankedPoints, catchHorse, corralFull, emptyEquation, releaseLast, unloadCorral, type EquationState } from './equation';
import { createHorse, radiusForHorse, startEscape, stepHorse, type Horse, type HorseStepContext, type HorseTuning } from './horse';
import { ambientPosition, riderCircles, supplyPosition, validPosition } from './horseSupply';
import { castThrow, inThrowRange, nearestOnThrow, pullHorse, stepTugBar, type RopeThrow, type Tug } from './lasso';
import { resolveRideCollisions } from './rideCollisions';
import { stepRider, stepRiderDirection, stepStamina, type RideCommand, type RiderState } from './rider';
import type { CaughtMount } from './progression';
import type { PlayerSetup } from './save';
import type { Circle, Segment, Vec2 } from './types';
import { inView, project, type Viewport } from './view';
import { DEFAULT_RIDE_TWEAKS, type RideTweaks } from './rideTweaks';
import { consumeHabitatSlot, habitatHorse, settleHabitatSlots, type HabitatSlot } from './habitatHerd';
import type { ExpandedTerrain } from './expandedTerrain';
import { landmarkFootprints, type ProceduralTerrain } from './proceduralTerrain';
import type { WorldLayout } from './worldGen';
import type { WorldProgress } from './worldSave';
import { TOWN_LAYOUT, townBarriers, townGroundContains, townPlaceAt } from './townLayout';

export interface RanchCommand {
  move: RideCommand;
  direction?: Vec2;
  lasso: boolean;
  gallop?: boolean;
  release: boolean;
  /** One edge after holding B through the release ring. */
  drop?: boolean;
  releaseProgress?: number;
  inTown?: boolean;
  /** Touch-only: tap-to-select stays because a phone has no heading to throw ahead with. */
  touch?: { targetId?: number | null; destination?: Vec2 | null; action?: 'lasso' | 'pull' | 'release' | 'gallop' };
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
  /** Selected touch horse or the horse initially in the pad throw?s path. */
  targetId: number | null;
  /** Touch throws are directed to a selected horse rather than a fixed ray. */
  directTarget?: boolean;
  throwSpeed?: number;
}

export interface CatchStop {
  horse: Horse;
  start: Vec2;
  beside: Vec2;
  elapsed: number;
  points: number;
  firstCatch: boolean;
  partner: boolean;
  completed: boolean;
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
  catchStop: CatchStop | null;
  readonly operandNumbers: ReadonlySet<number>;
  readonly caughtNumbers: number[];
  lassoHeld: boolean;
  releaseHeld: boolean;
  /** Mount's remaining stamina, shown in the ride HUD. */
  stamina: number;
  galloping: boolean;
  gallopHeld: boolean;
  /** Remaining airtime on a small-prop dexterity jump. */
  jumpTime: number;
  jumpDuration: number;
  jumpTarget: Circle | null;
}

interface RiderSetup extends PlayerSetup {
  score: number;
  mountNumber?: number;
}

export interface TownDeposit { rider: number; points: number; horses: { number: number; lookId: number; seed: number }[] }
export interface MountModifiers {
  speed: number; acceleration: number; turning: number; stamina: number; braking: number;
  reach: number; grip: number; loop?: number; throwSpeed?: number; dexterity?: number;
}
const BASE_MOUNT: MountModifiers = { speed: 1, acceleration: 1, turning: 1, stamina: 1, braking: 1, reach: 1, grip: 1 };

interface Expansion {
  terrain: ProceduralTerrain;
  stream?: ExpandedTerrain;
  progress: WorldProgress;
  herdTarget?: () => number;
  onCatch?: (rider: number, number: number) => boolean | void;
}

const HABITAT_SPACING = 390;
const HABITAT_RANGE = 2350;
const HERD_REFRESH_SEC = 0.25;
const TOWN_ARRIVAL_RADIUS = 430;
const OPERAND_SUPPLY_RANGE = 1450;
const OPERAND_FALLBACK_RANGE = 2000;
const RESPAWN_BASE_SEC = 40;

export class Ranch {
  readonly horses: Horse[] = [];
  readonly riders: RanchRider[];
  readonly town: Vec2;
  private readonly habitat: HabitatSlot[] = [];
  private readonly resident = new Map<string, Horse>();
  private readonly slotFor = new Map<Horse, HabitatSlot>();
  private readonly heldSlots: (HabitatSlot | undefined)[][];
  private readonly operandSupply = new Set<Horse>();
  private nextRefresh = 0;
  private readonly supplyRetryAt: number[];
  private readonly rng: Rng;
  private readonly ambientPool: number[];
  private readonly horseGrid = new SpatialGrid<Horse>(COLLISION.gridCell);
  private obstacleRadiusMax: number;
  private readonly obstacleGrid = new SpatialGrid<Circle>(COLLISION.gridCell);
  private readonly retiredSupply = new Set<number>();
  private nextHorseId = 0;
  private nextAwardId = 0;
  private readonly worldSeed: number;
  private solidEdges: readonly Segment[];
  private physicsWindow = '';
  private physicsChunks = 0;

  /** Bring the second rider back beside the first, releasing their rope. */
  regroupRider(): void {
    const first = this.riders[0], rider = this.riders[1];
    if (!first || !rider) return;
    const occupied = [...this.horses, { ...first.state, radius: RIDE.radius }];
    // With no open ground (mid-lake, say) stand alongside and let collision separate the pair.
    let spot: Vec2 = { x: first.state.x + 2 * RIDE.radius, y: first.state.y };
    search: for (let ring = 1; ring <= 20; ring++) for (let spoke = 0; spoke < 16; spoke++) {
      const angle = spoke * Math.PI / 8;
      const distance = 2 * RIDE.radius + HORSE.spawnClear + ring * RIDE.radius;
      const point = { x: first.state.x + Math.cos(angle) * distance, y: first.state.y + Math.sin(angle) * distance };
      if (!validPosition(this.world, point, RIDE.radius, occupied)
        || !this.escapePathOpen(first.state, point, RIDE.radius)) continue;
      spot = point;
      break search;
    }
    const horse = this.horses.find(h => h.id === rider.tug?.horseId);
    if (horse) { horse.ropeOwner = null; horse.jerking = false; this.escapeHorse(horse, rider.state); }
    rider.tug = null;
    rider.throwing = null;
    rider.targetId = null;
    rider.destination = null;
    Object.assign(rider.state, spot, { speed: 0, vx: 0, vy: 0 });
  }

  get streamDiagnostics() {
    return { physicsChunks: this.physicsChunks, horses: this.horses.length,
      savedSlots: Object.keys(this.expansion?.progress.herd.slots ?? {}).length };
  }
  private readonly modifiers: MountModifiers[];
  private readonly trips: CaughtMount[][];
  private readonly mountNumbers: number[];
  private readonly answerOrder: number[];
  private nextAnswerOrder = 0;

  constructor(private readonly world: WorldLayout, seed: number, setups: readonly RiderSetup[], public capacity: number,
    private readonly ambientCount: number = HORSE.ambientCount, private readonly rideTweaks: RideTweaks = DEFAULT_RIDE_TWEAKS,
    townEdges: readonly Segment[] = [], private readonly expansion?: Expansion) {
    this.solidEdges = [...world.cliffs, ...townEdges];
    this.worldSeed = seed;
    this.rng = new Rng(seed).fork(2);
    const pools = setups.map(({ difficulty, op }) => operandPool(MATH.range[difficulty][op]));
    this.ambientPool = unionPools(...pools);
    this.riders = setups.map(({ op, score }, i) => ({
      state: { ...(world.spawns[i] ?? world.spawns[0]), angle: 0, speed: 0, vx: 0, vy: 0 },
      equation: emptyEquation(op), targetId: null, destination: null, touchControl: false, tug: null, throwing: null,
      score, award: null, catchStop: null,
      operandNumbers: new Set(pools[i]), caughtNumbers: [],
      lassoHeld: true, releaseHeld: true, stamina: 1, galloping: false, gallopHeld: true, jumpTime: 0, jumpDuration: 0, jumpTarget: null,
    }));
    this.modifiers = this.riders.map(() => BASE_MOUNT);
    this.trips = this.riders.map(() => []);
    this.mountNumbers = setups.map(({ mountNumber }) => mountNumber ?? STARTER_HORSE_NUMBER);
    this.answerOrder = setups.map(() => 0);
    this.heldSlots = this.riders.map(() => []);
    this.supplyRetryAt = this.riders.map(() => 0);
    this.town = expansion?.terrain.towns[0] ?? { x: world.width / 2, y: world.height / 2 };
    const obstacles = [...world.rocks, ...world.cacti];
    this.obstacleRadiusMax = obstacles.reduce((largest, obstacle) => Math.max(largest, obstacle.radius), 0);
    this.obstacleGrid.build(obstacles);
    if (expansion?.stream) this.refreshPhysics();
    else if (expansion) this.createHabitats(expansion.terrain, seed);
    this.refillAmbient(true);
  }

  step(commands: readonly RanchCommand[], views: readonly Viewport[], elapsed: number,
    limitMove?: (states: readonly RiderState[], index: number, displacement: Vec2) => Vec2): TownDeposit[] {
    const dt = Math.min(MAX_FRAME_SEC, elapsed);
    const expansion = this.expansion;
    if (expansion && commands.some(command => !command.inTown)) {
      if (expansion.stream) {
        expansion.progress.herd.elapsed += dt;
        this.refreshPhysics();
      } else expansion.progress.herd = settleHabitatSlots(expansion.progress.herd, dt);
    }
    this.riders.forEach(rider => {
      this.advanceCatchStop(rider, dt);
      rider.jumpTime = Math.max(0, rider.jumpTime - dt);
      if (rider.jumpTime === 0) rider.jumpTarget = null;
    });
    this.horseGrid.build(this.horses);
    this.riders.forEach((rider, i) => this.applyCommand(rider, i, commands[i], views[i], views));
    this.riders.forEach((rider, i) => {
      const command = commands[i];
      const destination = rider.destination;
      const possible = rider.targetId === null ? undefined : this.horses.find((horse) => horse.id === rider.targetId);
      const target = possible && this.canRope(rider, possible) ? possible : undefined;
      const tugHorse = rider.touchControl && rider.tug ? this.horses.find((horse) => horse.id === rider.tug?.horseId) : undefined;
      const chase = target && (rider.throwing?.directTarget || !this.canLasso(i, target));
      const move = command.move;
      let direction = command.direction;
      const aim = rider.touchControl && tugHorse ? tugHorse : chase ? target : destination;
      if (rider.touchControl && aim) {
        const dx = aim.x - rider.state.x;
        const dy = aim.y - rider.state.y;
        const distance = Math.hypot(dx, dy);
        const brakingDistance = tugHorse ? TOUCH.tugBrakingDistance : TOUCH.brakingDistance;
        const approach = chase ? 1 : Math.min(1, Math.max(0, (distance - TOUCH.arrivalRadius) / brakingDistance));
        direction = approach > 0 ? { x: dx / distance * approach, y: dy / distance * approach } : { x: 0, y: 0 };
      }
      const before = rider.state;
      if (command.inTown || rider.catchStop) {
        rider.state = { ...before, speed: 0, vx: 0, vy: 0 };
        return;
      }
      const mods = this.modifiers[i];
      const moving = Math.hypot(before.vx, before.vy) > 1;
      const swimming = expansion?.stream?.waterAt(before.x, before.y) === 'swim';
      if (swimming) {
        if (moving) rider.stamina = Math.max(0, rider.stamina - dt / this.rideTweaks.swimStaminaSeconds / mods.stamina);
        rider.galloping = false;
      } else rider.stamina = stepStamina(rider.stamina, rider.galloping, moving, dt, mods.stamina, this.rideTweaks);
      if (rider.stamina === 0) rider.galloping = false;
      const magnitude = direction && Math.hypot(direction.x, direction.y);
      if (rider.galloping && !rider.touchControl && direction && magnitude) {
        direction = { x: direction.x / magnitude, y: direction.y / magnitude };
      }
      // An exhausted mount can still paddle slowly to land.
      const pace = swimming ? this.rideTweaks.swimSpeedPercent / 100 * (.45 + rider.stamina * .55)
        : rider.galloping ? 1 : this.rideTweaks.normalSpeedPercent / 100;
      const tuning = { ...RIDE, maxSpeed: this.mountGallopSpeed(i) * pace,
        accel: this.rideTweaks.riderAccel * mods.acceleration, turnRateRad: this.rideTweaks.turnRateRad * mods.turning,
        stopDecel: this.rideTweaks.riderBrake * mods.braking, cornerSpeedFloorPercent: this.rideTweaks.cornerSpeedFloorPercent };
      const candidate = direction ? stepRiderDirection(before, direction, dt, tuning) : stepRider(before, move, dt, tuning);
      const displacement = { x: candidate.x - before.x, y: candidate.y - before.y };
      const limited = limitMove?.(this.riders.map((r) => r.state), i, displacement) ?? displacement;
      const canSwim = swimming || rider.stamina > 0;
      const moved = this.terrainMove(before, { x: before.x + limited.x, y: before.y + limited.y }, RIDE.radius, canSwim);
      const accepted = { x: moved.x - before.x, y: moved.y - before.y };
      rider.state = { ...candidate, x: before.x + accepted.x, y: before.y + accepted.y,
        vx: Math.abs(accepted.x - displacement.x) + Math.abs(accepted.y - displacement.y) > 1e-6
          ? accepted.x / Math.max(dt, 1e-6) : candidate.vx,
        vy: Math.abs(accepted.x - displacement.x) + Math.abs(accepted.y - displacement.y) > 1e-6
          ? accepted.y / Math.max(dt, 1e-6) : candidate.vy };
    });
    const beforeCollision = this.riders.map(({ state }) => ({ x: state.x, y: state.y }));
    this.advanceHerd(dt);
    if (expansion) {
      this.riders.forEach(({ state, catchStop, stamina }, index) => {
        const from = beforeCollision[index];
        if (catchStop) Object.assign(state, from, { speed: 0, vx: 0, vy: 0 });
        else {
          const canSwim = stamina > 0 || expansion.stream?.waterAt(from.x, from.y) === 'swim';
          this.keepOnTerrain(state, from, RIDE.radius, canSwim);
        }
      });
      const playerOne = this.riders[0].state;
      if (expansion.stream) {
        const region = expansion.stream.region(playerOne.x, playerOne.y);
        if (region.populated) expansion.progress.checkpoint = region.key;
      } else {
        const arrival = expansion.terrain.towns.find(town => Math.hypot(town.x - playerOne.x, town.y - playerOne.y)
          <= TOWN_ARRIVAL_RADIUS || townGroundContains(town, playerOne) || townPlaceAt(town, playerOne));
        if (arrival) expansion.progress.checkpoint = arrival.id;
      }
    }

    const deposits: TownDeposit[] = [];
    this.riders.forEach((rider, i) => {
      if (commands[i]?.inTown) return;
      if (rider.award) {
        rider.award.seconds -= dt;
        if (rider.award.seconds <= 0) rider.award = null;
      }
      this.advanceTug(rider, i, dt);
      this.advanceThrow(rider, i, dt);
      const deposit = this.depositAtCorral(i) ?? (this.atTown(i) && corralFull(rider.equation, this.capacity)
        ? this.unload(i) : undefined);
      if (deposit) deposits.push(deposit);
      if (!deposit && !rider.catchStop) this.ensureSupply(rider, i, views[i]);
    });
    if (!expansion || expansion.progress.herd.elapsed >= this.nextRefresh) this.refillAmbient(false, views);
    return deposits;
  }

  setMountModifiers(index: number, mods: MountModifiers | undefined, mountNumber?: number): void {
    this.modifiers[index] = mods ? { ...BASE_MOUNT, ...mods } : BASE_MOUNT;
    if (mountNumber !== undefined) this.mountNumbers[index] = mountNumber;
  }
  mountGallopSpeed(index: number): number {
    return this.rideTweaks.riderMaxSpeed * this.modifiers[index].speed;
  }

  canLasso(index: number, horse: Horse): boolean {
    const rider = this.riders[index].state;
    return inThrowRange(rider, horse, this.modifiers[index].reach) && this.ropePath(rider, horse);
  }

  canTarget(index: number, horse: Horse): boolean {
    return this.canRope(this.riders[index], horse);
  }

  nearestTown(point: Vec2): Vec2 {
    if (this.expansion?.stream) return this.expansion.stream.townAt(point.x, point.y);
    const towns = this.expansion?.terrain.towns ?? [this.town];
    return towns.reduce((nearest, town) => Math.hypot(town.x - point.x, town.y - point.y)
      < Math.hypot(nearest.x - point.x, nearest.y - point.y) ? town : nearest);
  }

  atTown(index: number): boolean {
    const point = this.riders[index].state;
    const town = this.nearestTown(point);
    return Math.hypot(town.x - point.x, town.y - point.y) <= TOWN.radius;
  }

  depositAtCorral(index: number): TownDeposit | undefined {
    const { state } = this.riders[index];
    if (this.expansion && townPlaceAt(this.nearestTown(state), state) === 'corral') return this.unload(index);
  }

  depositCompleted(index: number): TownDeposit | undefined {
    return this.unload(index);
  }

  private unload(index: number): TownDeposit | undefined {
    const rider = this.riders[index];
    const trip = this.trips[index];
    const points = bankedPoints(rider.equation);
    if (!rider.equation.banked.length) return;
    const deposited = trip.splice(0, trip.length - rider.caughtNumbers.length);
    rider.equation = unloadCorral(rider.equation);
    rider.award = null;
    rider.score += points;
    return { rider: index, points, horses: deposited.filter(horse => catalogHorse(horse.number)) };
  }

  private terrainMove(from: Vec2, to: Vec2, radius: number = RIDE.radius, swim = false): Vec2 {
    return this.expansion?.stream?.resolveMove(from, to, radius, swim)
      ?? this.expansion?.terrain.resolveMove(from, to, radius) ?? to;
  }

  private keepOnTerrain(body: Vec2 & { vx: number; vy: number }, from: Vec2, radius: number, swim = false): void {
    const safe = this.terrainMove(from, body, radius, swim);
    if (safe.x !== body.x) body.vx = 0;
    if (safe.y !== body.y) body.vy = 0;
    body.x = safe.x;
    body.y = safe.y;
  }

  private ropePath(from: Vec2, to: Vec2): boolean {
    if (!this.expansion) return true;
    if (!this.expansion.terrain.traversable(from, to)) return false;
    return !this.crossesSolidEdge(from, to);
  }

  private crossesSolidEdge(from: Vec2, to: Vec2): boolean {
    const cross = (a: Vec2, b: Vec2, c: Vec2) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    return this.solidEdges.some(({ ax, ay, bx, by }) => {
      const a = { x: ax, y: ay }, b = { x: bx, y: by };
      return cross(from, to, a) * cross(from, to, b) < 0 && cross(a, b, from) * cross(a, b, to) < 0;
    });
  }
  private escapePathOpen(from: Vec2, to: Vec2, radius: number): boolean {
    const span = Math.hypot(to.x - from.x, to.y - from.y);
    const segment = { ax: from.x, ay: from.y, bx: to.x, by: to.y };
    for (const prop of this.obstacleGrid.queryRadius(from.x, from.y, span + radius + this.obstacleRadiusMax)) {
      const nearest = closestPointOnSegment(prop, segment);
      const clearance = radius + prop.radius;
      if (Math.hypot(prop.x - nearest.x, prop.y - nearest.y) < clearance
        && (prop.x - from.x) * (to.x - from.x) + (prop.y - from.y) * (to.y - from.y) > 0) return false;
    }
    if (this.crossesSolidEdge(from, to)) return false;
    const reached = this.terrainMove(from, to, radius);
    return Math.hypot(reached.x - to.x, reached.y - to.y) < 1;
  }

  private openSpawn(point: Vec2, radius: number): boolean {
    // A horse needs a usable approach at its feet and at least one way out.
    const distance = PROCEDURAL_HORSE.escapeProbeDistance;
    return [[distance, 0], [-distance, 0], [0, distance], [0, -distance]].some(([dx, dy]) => {
      const lane = { x: point.x + dx, y: point.y + dy };
      return this.ropePath(lane, point) && this.escapePathOpen(point, lane, radius)
        && this.escapePathOpen(lane, point, radius);
    });
  }

  returnTripHorses(index: number, horses: readonly { number: number; lookId: number; seed: number }[], views: readonly Viewport[]): void {
    const desired = Math.max(0, this.herdBudget(views[0]) - this.riders.reduce((n, r) => n + r.caughtNumbers.length, 0));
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
      rider.gallopHeld = !!command.gallop;
    });
  }

  townDirection(rider: RanchRider, view: Viewport): Vec2 | null {
    const full = corralFull(rider.equation, this.capacity);
    if (!full && (!this.expansion || !rider.equation.banked.length)) return null;
    const origin = project(view, rider.state);
    const nearest = this.nearestTown(rider.state);
    const stream = this.expansion?.stream;
    const nearTown = Math.hypot(rider.state.x - nearest.x, rider.state.y - nearest.y);
    const trail = stream ? (nearTown < 8000 ? stream.trailTo(nearest) : []) : this.expansion?.terrain.trail ?? [];
    const corral = TOWN_LAYOUT.corral;
    let destination = this.expansion && !full
      ? { x: nearest.x + corral.x, y: nearest.y + corral.y + corral.depth / 2 + RIDE.radius }
      : nearest;
    if (trail.length && ((stream && nearTown >= 1900) || !this.ropePath(rider.state, nearest))) {
      const nearestWaypoint = trail.reduce((best, point, i) =>
        Math.hypot(point.x - rider.state.x, point.y - rider.state.y)
          < Math.hypot(trail[best].x - rider.state.x, trail[best].y - rider.state.y) ? i : best, 0);
      const waypoint = trail[nearestWaypoint];
      const towardTown = nearest.x < waypoint.x ? -1 : 1;
      destination = Math.hypot(waypoint.x - rider.state.x, waypoint.y - rider.state.y) < 375
        ? trail[nearestWaypoint + towardTown] ?? nearest : waypoint;
    }
    const town = project(view, destination);
    return { x: town.x - origin.x, y: town.y - origin.y };
  }

  private applyCommand(rider: RanchRider, index: number, command: RanchCommand, view: Viewport,
      views: readonly Viewport[]): void {
    const toggleGallop = (command.gallop && !rider.gallopHeld) || command.touch?.action === 'gallop';
    rider.gallopHeld = !!command.gallop;
    if (command.inTown || rider.catchStop) {
      rider.targetId = null; rider.destination = null;
      rider.lassoHeld = command.lasso; rider.releaseHeld = command.release;
      return;
    }
    if (toggleGallop && (rider.galloping || rider.stamina > 0)) {
      rider.galloping = !rider.galloping;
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
        rider.destination = destination && (this.world.unbounded || (destination.x >= 0 && destination.x <= this.world.width
          && destination.y >= 0 && destination.y <= this.world.height)) ? destination : null;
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
    if (!this.expansion && corralFull(rider.equation, this.capacity)) { rider.targetId = null; return; }

    const mods = this.modifiers[index];
    const loopRadius = this.rideTweaks.loopRadius * (mods.loop ?? 1);
    if (command.touch) {
      if (command.touch.action === 'lasso' && rider.targetId !== null) {
        const target = this.horses.find((horse) => horse.id === rider.targetId && eligible(horse));
        if (target && this.canLasso(index, target)) {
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

    // Pad and keyboard throws retain their original heading while the loop travels.
    // A fresh press can interrupt a miss animation.
    if (throwPress) {
      const rope = castThrow(rider.state, mods.reach, loopRadius);
      const caught = nearestOnThrow(rope, this.horses, horse => eligible(horse) && this.ropePath(rider.state, horse));
      rider.throwing = { rope, distance: rope.range, progress: 0,
        tipX: rope.originX, tipY: rope.originY, returning: false, targetId: caught?.id ?? null, throwSpeed: mods.throwSpeed };
    }
  }

  private canRope(rider: RanchRider, horse: Horse): boolean {
    if (horse.ropeOwner !== null || !horse.targetable || this.retiredSupply.has(horse.id)) return false;
    if (!this.expansion) return rider.equation.answer !== null || rider.operandNumbers.has(horse.number);
    return (!corralFull(rider.equation, this.capacity) && rider.equation.answer === null) || this.answerRecipient(horse.number) !== undefined;
  }

  private advanceThrow(rider: RanchRider, index: number, dt: number): void {
    const flight = rider.throwing;
    if (!flight) return;
    const duration = this.rideTweaks.throwDurationSec / (flight.throwSpeed ?? 1);
    const segmentDuration = duration * Math.max(0.08, flight.distance / Math.max(1, flight.rope.range));
    const step = dt / segmentDuration;
    if (!flight.returning) {
      const previousTip = { x: flight.tipX, y: flight.tipY };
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
          flight.returning = nextAlong >= flight.distance;
        }
      }
      const inReach = (horse: Horse): boolean => this.canRope(rider, horse) && this.canLasso(index, horse);
      const caught = flight.directTarget
        ? flight.progress >= 1 ? this.horses.find(horse => horse.id === flight.targetId && inReach(horse)) : undefined
        : nearestOnThrow(flight.rope, this.horses, horse => {
          if (previousTip.x === flight.tipX && previousTip.y === flight.tipY) return false;
          const relativeStart = { x: previousTip.x - horse.frameX, y: previousTip.y - horse.frameY };
          const nearest = closestPointOnSegment({ x: 0, y: 0 }, {
            ax: relativeStart.x, ay: relativeStart.y, bx: flight.tipX - horse.x, by: flight.tipY - horse.y,
          });
          return Math.hypot(nearest.x, nearest.y) <= horse.radius + (flight.rope.loopRadius ?? LASSO.loopRadius)
            && inReach(horse);
        });
      if (caught) {
        caught.ropeOwner = index;
        caught.mode = 'roped';
        rider.tug = { horseId: caught.id, progress: LASSO.initialProgress, pullRequested: false, jerkTimeLeft: 0, jerkRemainingPx: 0 };
        rider.throwing = null;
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
    const context: HorseStepContext = { riders: states, horseGrid: this.horseGrid,
      worldWidth: this.world.width, worldHeight: this.world.height, unbounded: this.world.unbounded,
      openEscapePath: this.expansion ? (horse, point) => this.escapePathOpen(horse, point, horse.radius) : undefined };
    const tuning = this.wildHorseTuning();
    const safeStarts = active.map(horse => {
      const from = { x: horse.x, y: horse.y };
      stepHorse(this.rng, horse, dt, context, tuning);
      this.keepOnTerrain(horse, from, horse.radius);
      return { x: horse.x, y: horse.y };
    });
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
      obstacleRadiusMax: this.obstacleRadiusMax, obstaclePadding: COLLISION.obstaclePadding,
      worldWidth: this.world.width, worldHeight: this.world.height, unbounded: this.world.unbounded,
      jumpingProps,
    });
    active.forEach((horse, index) => this.keepOnTerrain(horse, safeStarts[index], horse.radius));
  }

  private advanceTug(rider: RanchRider, index: number, dt: number): void {
    if (!rider.tug) return;
    const horse = this.horses.find(({ id }) => id === rider.tug?.horseId);
    if (!horse) { rider.tug = null; return; }
    const tug = rider.tug;
    const distanceBeforePull = Math.hypot(rider.state.x - horse.x, rider.state.y - horse.y);
    if (!this.ropePath(rider.state, horse)
      || (this.expansion && distanceBeforePull > LASSO.rangePx * this.modifiers[index].reach * LASSO.breakRangeMult)) {
      rider.tug = null;
      horse.ropeOwner = null;
      horse.jerking = false;
      this.escapeHorse(horse, rider.state);
      return;
    }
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
      const from = { x: horse.x, y: horse.y };
      pullHorse(rider.state, horse, step);
      this.keepOnTerrain(horse, from, horse.radius);
      tug.jerkRemainingPx -= step;
      tug.jerkTimeLeft = Math.max(0, tug.jerkTimeLeft - dt);
    }
    // Read by next frame's stepHorse (advanceHerd runs before this): held true for as long as the
    // drag is still running, so the horse stays slack instead of fleeing mid-jerk.
    horse.jerking = tug.jerkTimeLeft > 0;
    const distance = Math.hypot(rider.state.x - horse.x, rider.state.y - horse.y);
    const grip = this.modifiers[index].grip / (this.expansion ? LASSO.tensionDrainMult : 1);
    const progress = tug.progress = tug.progress <= 0 ? 0
      : stepTugBar(distance, horse.number, tug.progress, dt, grip);
    if (progress > 0 && progress < 1) return;

    rider.tug = null;
    horse.ropeOwner = null;
    horse.jerking = false;
    const recipientIndex = this.expansion ? this.answerRecipient(horse.number) ?? index : index;
    const recipient = this.riders[recipientIndex];
    const full = corralFull(recipient.equation, this.capacity);
    if (progress === 0 || full || this.retiredSupply.has(horse.id)) {
      this.escapeHorse(horse, rider.state);
      return;
    }
    const slot = this.slotFor.get(horse);
    const mount = { number: horse.number, lookId: horse.appearanceId ?? horse.id,
      seed: horse.potentialSeed ?? (this.worldSeed ^ Math.imul(horse.id, 0x9e3779b1)) >>> 0 };
    const outcome = catchHorse(recipient.equation, horse.number, MATH.scoreBand);
    if (outcome.kind === 'bounced') {
      this.escapeHorse(horse, rider.state);
      return;
    }
    this.supplyRetryAt[recipientIndex] = 0;
    recipient.equation = outcome.state;
    if (this.expansion) this.heldSlots[recipientIndex].push(slot);
    this.removeHorse(horse);
    this.trips[recipientIndex].push(mount);
    if (this.expansion) this.beginCatchStop(index, recipientIndex, horse, outcome.kind === 'completed' ? outcome.banked.points : 0, outcome.kind === 'completed');
    if (outcome.kind === 'completed') {
      if (this.expansion) this.consumeHeldSlots(recipientIndex);
      this.answerOrder[recipientIndex] = 0;
      recipient.caughtNumbers.length = 0;
      recipient.award = { id: ++this.nextAwardId, points: outcome.banked.points, seconds: TOWN.awardSec };
      this.clearSupply(recipientIndex);
    } else {
      if (outcome.kind === 'locked') this.answerOrder[recipientIndex] = ++this.nextAnswerOrder;
      recipient.caughtNumbers.push(horse.number);
    }
  }

  private consumeHeldSlots(index: number): void {
    const { progress } = this.expansion!;
    for (const held of this.heldSlots[index]) {
      if (held) progress.herd = consumeHabitatSlot(progress.herd, held.id, RESPAWN_BASE_SEC, this.expansion!.stream ? WORLD_STREAM.maxSavedVacancies : undefined);
    }
    this.heldSlots[index].length = 0;
  }

  private beginCatchStop(index: number, recipient: number, horse: Horse, points: number, completed: boolean): void {
    const rider = this.riders[index];
    const state = rider.state;
    const start = { x: horse.x, y: horse.y };
    const occupied = this.occupied();
    const gap = RIDE.radius + horse.radius + LASSO.catchSideClearance;
    const dx = -Math.sin(state.angle) * gap;
    const dy = Math.cos(state.angle) * gap;
    const sides = [{ x: state.x + dx, y: state.y + dy }, { x: state.x - dx, y: state.y - dy }];
    sides.sort((a, b) => Math.hypot(a.x - start.x, a.y - start.y) - Math.hypot(b.x - start.x, b.y - start.y));
    const beside = sides.find(point => validPosition(this.world, point, horse.radius, occupied)
      && this.ropePath(state, point) && this.ropePath(start, point)) ?? start;
    const firstCatch = this.expansion?.onCatch?.(index, horse.number) === true;
    if (recipient !== index) this.expansion?.onCatch?.(recipient, horse.number);
    rider.catchStop = { horse, start, beside, elapsed: 0, points, firstCatch, partner: recipient !== index, completed };
    rider.targetId = null;
    rider.destination = null;
    rider.jumpTime = 0;
    rider.jumpTarget = null;
    Object.assign(state, { speed: 0, vx: 0, vy: 0 });
    Object.assign(horse, { speed: 0, vx: 0, vy: 0 });
  }

  private advanceCatchStop(rider: RanchRider, dt: number): void {
    const stop = rider.catchStop;
    if (!stop) return;
    stop.elapsed += dt;
    if (stop.elapsed >= LASSO.catchStopSec) {
      rider.catchStop = null;
      return;
    }
    const { horse, start, beside } = stop;
    const t = Math.min(1, stop.elapsed / LASSO.catchPullUpSec);
    const blend = t * t * (3 - 2 * t);
    const x = start.x + (beside.x - start.x) * blend;
    const y = start.y + (beside.y - start.y) * blend;
    horse.vx = (x - horse.x) / Math.max(dt, 1e-6);
    horse.vy = (y - horse.y) / Math.max(dt, 1e-6);
    horse.x = x;
    horse.y = y;
    const targetAngle = t === 1 || Math.hypot(horse.vx, horse.vy) < 1
      ? rider.state.angle : Math.atan2(horse.vy, horse.vx);
    const turn = Math.atan2(Math.sin(targetAngle - horse.angle), Math.cos(targetAngle - horse.angle));
    horse.angle += Math.max(-RIDE.turnRateRad * dt, Math.min(RIDE.turnRateRad * dt, turn));
  }

  private answerRecipient(number: number): number | undefined {
    let recipient: number | undefined;
    for (const [index, rider] of this.riders.entries()) {
      if (rider.equation.answer !== number || corralFull(rider.equation, this.capacity)) continue;
      if (recipient === undefined || this.answerOrder[index] < this.answerOrder[recipient]) recipient = index;
    }
    return recipient;
  }

  private releaseHorse(rider: RanchRider, index: number, views: readonly Viewport[]): void {
    const number = rider.caughtNumbers.pop();
    if (number === undefined) return;
    this.trips[index].pop();
    // The displayed subtraction slots are ordered by value. The remaining horse is the first catch.
    const released = releaseLast(rider.equation);
    rider.equation = { ...released, a: rider.caughtNumbers[0] ?? null };
    this.answerOrder[index] = 0;
    this.clearSupply(index);
    if (this.expansion) {
      this.supplyRetryAt[index] = 0;
      this.heldSlots[index].pop();
      this.nextRefresh = 0;
      return;
    }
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
    if (this.expansion) {
      const elapsed = this.expansion.progress.herd.elapsed;
      if (elapsed < this.supplyRetryAt[owner]) return;
      this.supplyRetryAt[owner] = elapsed + HERD_REFRESH_SEC;
      if (answer === null) {
        this.ensureOperands(rider, owner, view);
        return;
      }
      for (const horse of this.operandSupply) {
        if (horse.supplyFor === owner && horse.ropeOwner === null) this.releaseSupply(horse);
      }
      for (const horse of [...this.horses]) {
        if (horse.supplyFor === owner && horse.ropeOwner === null && !inView(view, horse, 140)
          && !this.reachableSupply(rider.state, horse)) this.releaseSupply(horse);
      }
      if (this.horses.some(horse => horse.number === answer && horse.targetable
        && this.reachableSupply(rider.state, horse))) return;
      const accept = (point: Vec2) => this.reachableSupply(rider.state, point) && this.openSpawn(point, radiusForHorse(answer, HORSE));
      const occupied = this.occupied();
      const position = supplyPosition(this.rng, this.world, answer, occupied, view, undefined, accept)
        ?? ambientPosition(this.rng, this.world, answer, occupied, rider.state, [300, 920], accept);
      if (position) this.addHorse(answer, position, owner);
      return;
    }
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
      const requester = this.expansion && !this.operandSupply.has(horse) ? this.answerRecipient(horse.number) : undefined;
      if (requester !== undefined && requester !== owner) {
        horse.supplyFor = requester;
        continue;
      }
      if (this.expansion) this.releaseSupply(horse);
      else if (horse.ropeOwner !== null) this.retiredSupply.add(horse.id);
      else this.removeHorse(horse);
    }
  }

  private releaseSupply(horse: Horse): void {
    if (catalogHorse(horse.number)) {
      horse.supplyFor = null;
      this.operandSupply.delete(horse);
    } else if (horse.ropeOwner !== null) this.retiredSupply.add(horse.id);
    else this.removeHorse(horse);
  }

  private escapeHorse(horse: Horse, threat: Vec2): void {
    if (this.retiredSupply.has(horse.id)) this.removeHorse(horse);
    else startEscape(horse, threat, this.rng, this.wildHorseTuning());
  }

  private wildHorseTuning(): HorseTuning {
    if (!this.expansion) return HORSE;
    const escapeScale = this.rideTweaks.wildGallopPercent / 100;
    const catalogCruiseScale = Math.min(PROCEDURAL_HORSE.catalogCruiseScale, escapeScale);
    return { ...PROCEDURAL_HORSE, catalogReferenceSpeed: this.rideTweaks.riderMaxSpeed,
      catalogCruiseScale, fleeSpeedMult: escapeScale / catalogCruiseScale,
      accel: this.rideTweaks.riderAccel, stopDecel: this.rideTweaks.riderBrake,
      turnRateRad: this.rideTweaks.turnRateRad, cornerSpeedFloorPercent: this.rideTweaks.cornerSpeedFloorPercent,
      normalSpeedPercent: this.rideTweaks.normalSpeedPercent, endurance: this.rideTweaks,
      resumeGallopStamina: this.rideTweaks.wildGallopResumePercent / 100 };
  }

  private reachableSupply(from: Vec2, to: Vec2): boolean {
    return Math.hypot(to.x - from.x, to.y - from.y) <= OPERAND_FALLBACK_RANGE && this.ropePath(from, to);
  }

  private ensureOperands(rider: RanchRider, owner: number, view: Viewport): void {
    if (corralFull(rider.equation, this.capacity)) return;
    const nearby = (horse: Horse) => horse.ropeOwner === null && horse.targetable && rider.operandNumbers.has(horse.number)
      && Math.hypot(horse.x - rider.state.x, horse.y - rider.state.y) < OPERAND_SUPPLY_RANGE
      && this.ropePath(rider.state, horse);
    const numbers = [...rider.operandNumbers];
    const upper = numbers[numbers.length - 1];
    const matching = rider.equation.a === upper ? upper : undefined;
    for (const horse of this.operandSupply) {
      if (horse.supplyFor !== owner || horse.ropeOwner !== null) continue;
      if ((matching !== undefined && horse.number !== matching)
        || (!nearby(horse) && !this.reachableSupply(rider.state, horse))) this.releaseSupply(horse);
    }
    if (this.horses.some(horse => nearby(horse) && (matching === undefined || horse.number === matching))
      || [...this.operandSupply].some(horse => horse.supplyFor === owner)) return;
    const mount = this.mountNumbers[owner];
    const nearbyNumbers = numbers.filter(number => number >= mount && number <= mount + HORSE.nearbyMountLevels);
    const number = matching ?? this.rng.pick(nearbyNumbers.length ? nearbyNumbers : numbers);
    const occupied = this.occupied();
    const accept = (point: Vec2) => this.reachableSupply(rider.state, point) && this.openSpawn(point, radiusForHorse(number, HORSE));
    const position = supplyPosition(this.rng, this.world, number, occupied, view, undefined, accept)
      ?? ambientPosition(this.rng, this.world, number, occupied, rider.state, [410, 920], accept);
    if (position) this.operandSupply.add(this.addHorse(number, position, owner));
  }

  private refreshPhysics(): void {
    const terrain = this.expansion!.stream!;
    const size = WORLD_STREAM.chunkSize;
    const cells = this.riders.map(({ state }) => ({ x: Math.floor(state.x / size), y: Math.floor(state.y / size) }));
    const key = cells.map(({ x, y }) => `${x}:${y}`).join('|');
    if (key === this.physicsWindow) return;
    this.physicsWindow = key;
    const towns = new Map(this.riders.map(({ state }) => {
      const town = terrain.townAt(state.x, state.y);
      return [town.id, town] as const;
    }));
    this.solidEdges = [...towns.values()].flatMap(townBarriers);
    const visited = new Set<string>();
    const rocks: Circle[] = [], cacti: Circle[] = [];
    for (const cell of cells) {
      for (let dy = -WORLD_STREAM.physicsRadius; dy <= WORLD_STREAM.physicsRadius; dy++) {
        for (let dx = -WORLD_STREAM.physicsRadius; dx <= WORLD_STREAM.physicsRadius; dx++) {
          const x = cell.x + dx, y = cell.y + dy, id = `${x}:${y}`;
          if (visited.has(id)) continue;
          visited.add(id);
          const chunk = terrain.chunkAt(x, y);
          rocks.push(...chunk.rocks);
          cacti.push(...chunk.cacti);
          for (const prop of chunk.scenery) rocks.push(...landmarkFootprints(prop));
        }
      }
    }
    this.physicsChunks = visited.size;
    this.world.rocks = rocks;
    this.world.cacti = cacti;
    const obstacles = [...rocks, ...cacti];
    this.obstacleRadiusMax = obstacles.reduce((largest, obstacle) => Math.max(largest, obstacle.radius), 0);
    this.obstacleGrid.build(obstacles);
  }

  private nearbyHabitats(terrain: ExpandedTerrain, range: number): HabitatSlot[] {
    const visited = new Set<string>();
    const slots: HabitatSlot[] = [];
    for (const { state } of this.riders) {
      for (let y = Math.floor((state.y - range) / HABITAT_SPACING); y <= Math.floor((state.y + range) / HABITAT_SPACING); y++) {
        for (let x = Math.floor((state.x - range) / HABITAT_SPACING); x <= Math.floor((state.x + range) / HABITAT_SPACING); x++) {
          const id = `h:${x}:${y}`;
          if (visited.has(id)) continue;
          visited.add(id);
          const rng = new Rng(this.worldSeed ^ Math.imul(x, 0x53ac2b) ^ Math.imul(y, 0x1f123bb5));
          const px = x * HABITAT_SPACING + rng.range(70, HABITAT_SPACING - 70);
          const py = y * HABITAT_SPACING + rng.range(70, HABITAT_SPACING - 70);
          slots.push({ x: px, y: py, id, region: terrain.regionAt(px, py) });
        }
      }
    }
    return slots;
  }

  private createHabitats(terrain: ProceduralTerrain, seed: number): void {
    const rng = new Rng(seed).fork(14);
    const clearFromTown = (point: Vec2) => terrain.towns.every(town => Math.hypot(town.x - point.x, town.y - point.y) > 825);
    for (let y = 0; y < terrain.height - HABITAT_SPACING; y += HABITAT_SPACING) {
      for (let x = 0; x < terrain.width - HABITAT_SPACING; x += HABITAT_SPACING) {
        const point = { x: x + rng.range(70, HABITAT_SPACING - 70), y: y + rng.range(70, HABITAT_SPACING - 70) };
        if (!clearFromTown(point) || !terrain.habitatAt(point.x, point.y)
          || !validPosition(this.world, point, HORSE.maxRadius, [])) continue;
        if (!this.openSpawn(point, HORSE.maxRadius)) continue;
        this.habitat.push({ ...point, id: `${x}:${y}`, region: terrain.regionAt(point.x, point.y) });
      }
    }
  }

  private herdBudget(view?: Viewport): number {
    const preferred = this.expansion?.herdTarget?.() ?? this.ambientCount;
    if (!view || !view.width || preferred === 0) return preferred;
    const gallopSpan = this.rideTweaks.zoomAtSpeed * PASTURE_VIEW.units;
    const spanRatio = Math.min(1, view.height / (view.zoom * gallopSpan));
    return Math.min(preferred, Math.max(this.riders.length + 1, Math.round(preferred * spanRatio * spanRatio)));
  }

  private refreshHabitats(views: readonly Viewport[]): void {
    const expansion = this.expansion!;
    if (expansion.stream) expansion.progress.herd = settleHabitatSlots(expansion.progress.herd, 0);
    const ledger = expansion.progress.herd;
    const range = expansion.stream ? this.rideTweaks.horseRange : HABITAT_RANGE;
    this.nextRefresh = ledger.elapsed + (expansion.stream ? WORLD_STREAM.horseRefreshSeconds : HERD_REFRESH_SEC);
    const distance = (point: Vec2) => Math.min(...this.riders.map(({ state }) => Math.hypot(point.x - state.x, point.y - state.y)));
    const pinned = (horse: Horse): boolean => horse.ropeOwner !== null
      || ((horse.mode === 'flee' || horse.mode === 'escape') && distance(horse) <= range)
      || this.riders.some(rider => rider.targetId === horse.id || rider.throwing?.targetId === horse.id);
    for (const horse of this.resident.values()) {
      const slot = this.slotFor.get(horse)!;
      if (!pinned(horse) && !views.some(view => inView(view, horse, 140))
        && (distance(slot) > range + 300 || distance(horse) > range + 600)) this.removeHorse(horse);
    }
    const budget = this.herdBudget(views[0]);
    const replaceable = this.horses
      .filter(horse => horse.supplyFor === null && !pinned(horse) && !views.some(view => inView(view, horse, 140)))
      .map(horse => ({ horse, distance: distance(this.slotFor.get(horse) ?? horse) }))
      .sort((a, b) => a.distance - b.distance);
    // Keep active pursuits and anything onscreen. Offscreen horses release slots as
    // the view closes in or the setting decreases, so no horse pops out of view.
    if (expansion.herdTarget) {
      while (this.horses.length > budget && replaceable.length) this.removeHorse(replaceable.pop()!.horse);
    }
    const supplyCount = this.horses.filter(horse => horse.supplyFor !== null).length;
    const available = budget - Math.max(this.riders.length, supplyCount);
    const held = new Set(this.heldSlots.flat().map(slot => slot?.id));
    const habitat = expansion.stream ? this.nearbyHabitats(expansion.stream, range) : this.habitat;
    const candidates = habitat.filter(slot => !held.has(slot.id) && !this.resident.has(slot.id))
      .map(slot => ({ slot, distance: distance(slot) }))
      .filter(candidate => candidate.distance <= range)
      .sort((a, b) => a.distance - b.distance);
    const occupied = this.occupied();
    let slots = ledger.slots;
    for (const candidate of candidates) {
      const { slot } = candidate;
      const ambient = this.horses.length - supplyCount;
      const replacement = ambient >= available ? replaceable.at(-1) : undefined;
      if (available <= 0 || (ambient >= available
        && (!replacement || replacement.distance < candidate.distance + HABITAT_SPACING))) break;
      const entry = ledger.slots[slot.id];
      if (entry && entry.readyAt > ledger.elapsed) continue;
      if (views.some(view => inView(view, { ...slot, radius: HORSE.maxRadius }, 95))) continue;
      const number = entry?.number ?? habitatHorse(this.worldSeed, slot, entry?.generation ?? 0, this.mountNumbers);
      const radius = radiusForHorse(number, HORSE);
      if (!validPosition(this.world, slot, radius, occupied)
        || (expansion.stream && (!expansion.stream.habitatAt(slot.x, slot.y) || !this.openSpawn(slot, radius)))) continue;
      if (replacement) {
        replaceable.pop();
        this.removeHorse(replacement.horse);
        occupied.splice(occupied.indexOf(replacement.horse), 1);
      }
      const horse = this.addHorse(number, slot, null);
      this.resident.set(slot.id, horse);
      this.slotFor.set(horse, slot);
      if (!expansion.stream && entry?.number === undefined) {
        if (slots === ledger.slots) slots = { ...slots };
        slots[slot.id] = { generation: entry?.generation ?? 0, readyAt: 0, number };
      }
      occupied.push(horse);
    }
    ledger.slots = slots;
  }

  private refillAmbient(initial: boolean, views: readonly Viewport[] = []): void {
    if (this.expansion) {
      this.refreshHabitats(views);
      return;
    }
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
    this.operandSupply.delete(horse);
    const slot = this.slotFor.get(horse);
    if (slot) {
      this.slotFor.delete(horse);
      this.resident.delete(slot.id);
    }
    const index = this.horses.indexOf(horse);
    if (index >= 0) this.horses.splice(index, 1);
  }
}
