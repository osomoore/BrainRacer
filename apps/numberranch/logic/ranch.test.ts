import { describe, expect, it } from 'vitest';
import { Rng } from '../../../src/core/rng';
import { HORSE, LASSO, MATH, RIDE } from '../config';
import { decoysFor } from './arithmetic';
import { createHorse, speedForHorse, type Horse } from './horse';
import { inThrowRange } from './lasso';
import { Ranch, type RanchCommand } from './ranch';
import { inView, type Viewport } from './view';
import type { WorldLayout } from './worldGen';

const WORLD: WorldLayout = {
  width: 6000, height: 6000, rocks: [], cacti: [], cliffs: [],
  spawns: [{ x: 2400, y: 3000 }, { x: 4600, y: 3000 }],
};
const IDLE: RanchCommand = {
  move: { turn: 0, throttle: 0 }, lasso: false, release: false,
};
const ADD = { op: 'add', difficulty: 'easy', score: 0 } as const;
const SUBTRACT = { ...ADD, op: 'subtract' } as const;
const DT = 1 / 30;

function views(ranch: Ranch): Viewport[] {
  return ranch.riders.map(({ state }) => ({
    center: { x: state.x + 290, y: state.y }, rotation: -Math.PI / 2, zoom: 1.15, width: 960, height: 1080,
  }));
}

function step(ranch: Ranch, index = 0, command: RanchCommand = IDLE, dt = DT) {
  return ranch.step(ranch.riders.map((_, i) => i === index ? command : IDLE), views(ranch), dt);
}

function approach(ranch: Ranch, horse: Horse, index: number): void {
  const { state } = ranch.riders[index];
  horse.x = state.x + 151;
  horse.y = state.y;
  horse.mode = 'graze';
  horse.angle = 0;
  horse.timer = 60;
  horse.targetable = true;
}

function catchInRange(ranch: Ranch, horse: Horse, index = 0): void {
  approach(ranch, horse, index);
  step(ranch);
  const throttle = Math.min(1, speedForHorse(horse.number, HORSE) * HORSE.fleeSpeedMult / RIDE.maxSpeed + 0.06);
  const chase = { ...IDLE, move: { turn: 0, throttle } };
  step(ranch, index, { ...chase, lasso: true });
  expect(ranch.riders[index].tug?.horseId).toBe(horse.id);
  for (let i = 0; i < 100 && ranch.riders[index].tug; i++) step(ranch, index, chase);
  expect(ranch.riders[index].tug).toBeNull();
}

function ambient(ranch: Ranch, number: number): Horse {
  const existing = ranch.horses.find((horse) => horse.supplyFor === null && horse.number === number);
  if (existing) return existing;
  const horse = createHorse(new Rng(number), -number, number, WORLD.spawns[0], HORSE);
  ranch.horses.push(horse);
  return horse;
}

describe('Number Ranch gameplay', () => {
  it('creates a seeded global herd from the union of both operand pools', () => {
    const setups = [ADD, { ...ADD, op: 'multiply', difficulty: 'hard' }] as const;
    const a = new Ranch(WORLD, 52, setups, 5);
    const b = new Ranch(WORLD, 52, setups, 5);
    expect(a.horses).toHaveLength(HORSE.ambientCount);
    expect(a.horses).toEqual(b.horses);
    expect(a.horses.every((h) => h.number >= 1 && h.number <= 12)).toBe(true);
    expect(a.horses.some((h) => h.number > 10)).toBe(true);
    step(a);
    step(b);
    expect(a.horses).toEqual(b.horses);
  });

  it('uses the optional ambient horse count for initial fill and replenishment', () => {
    const ranch = new Ranch(WORLD, 521, [ADD], 5, 4);
    expect(ranch.horses.filter((horse) => horse.supplyFor === null)).toHaveLength(4);
    ranch.horses.splice(0, 1);
    step(ranch);
    expect(ranch.horses.filter((horse) => horse.supplyFor === null)).toHaveLength(4);
  });

  it('keeps a visible phone horse selection and auto-steers toward lasso range', () => {
    const ranch = new Ranch(WORLD, 39, [ADD], 5);
    const horse = ambient(ranch, 4);
    horse.x = ranch.riders[0].state.x + 700;
    horse.y = ranch.riders[0].state.y;
    const touch: RanchCommand = { ...IDLE, touch: { targetId: horse.id } };
    step(ranch, 0, touch);
    expect(ranch.riders[0].targetId).toBe(horse.id);
    expect(ranch.riders[0].state.speed).toBeGreaterThan(0);
    for (let i = 0; i < 100 && !inThrowRange(ranch.riders[0].state, horse); i++) step(ranch, 0, { ...IDLE, touch: {} });
    expect(inThrowRange(ranch.riders[0].state, horse)).toBe(true);
    step(ranch, 0, { ...IDLE, touch: { action: 'lasso' } });
    expect(ranch.riders[0].tug?.horseId).toBe(horse.id);
  });

  it('rejects an initially selected horse that is outside the current viewport', () => {
    const ranch = new Ranch(WORLD, 40, [ADD], 5);
    const horse = ambient(ranch, 4);
    horse.x = ranch.riders[0].state.x + 1100;
    horse.y = ranch.riders[0].state.y;
    step(ranch, 0, { ...IDLE, touch: { targetId: horse.id } });
    expect(ranch.riders[0].targetId).toBeNull();
    expect(ranch.riders[0].state.speed).toBe(0);
  });

  it('allows a visible touch selection beyond the desktop auto-target radius', () => {
    const ranch = new Ranch(WORLD, 401, [ADD], 5);
    const horse = ambient(ranch, 4);
    horse.x = ranch.riders[0].state.x + 1000;
    horse.y = ranch.riders[0].state.y;
    const view: Viewport = { center: { ...ranch.riders[0].state }, rotation: 0, zoom: 0.5, width: 3000, height: 3000 };
    expect(Math.hypot(horse.x - ranch.riders[0].state.x, horse.y - ranch.riders[0].state.y)).toBeGreaterThan(850);
    ranch.step([ { ...IDLE, touch: { targetId: horse.id } } ], [view], DT);
    expect(ranch.riders[0].targetId).toBe(horse.id);
  });

  it('accepts world-coordinate ground destinations while the corral is full', () => {
    const ranch = new Ranch(WORLD, 41, [ADD], 1);
    const rider = ranch.riders[0];
    rider.equation = { ...rider.equation, banked: [{ a: 1, b: 2, answer: 3, points: 1 }] };
    const destination = { x: rider.state.x + 700, y: rider.state.y };
    step(ranch, 0, { ...IDLE, touch: { destination } });
    expect(rider.destination).toEqual(destination);
    expect(rider.state.speed).toBeGreaterThan(0);
    step(ranch, 0, { ...IDLE, touch: { destination: null } });
    expect(rider.destination).toBeNull();
  });

  it('ignores phone horse selection with a full corral and releases a tug without undoing a catch', () => {
    const ranch = new Ranch(WORLD, 42, [ADD], 1);
    const rider = ranch.riders[0];
    const horse = ambient(ranch, 4);
    horse.x = rider.state.x + 150;
    horse.y = rider.state.y;
    rider.equation = { ...rider.equation, banked: [{ a: 1, b: 2, answer: 3, points: 1 }] };
    step(ranch, 0, { ...IDLE, touch: { targetId: horse.id } });
    expect(rider.targetId).toBeNull();
    rider.equation = { ...rider.equation, banked: [], a: 4 };
    horse.ropeOwner = 0;
    horse.mode = 'roped';
    rider.tug = { horseId: horse.id, progress: 0.5, pullRequested: false, jerkTimeLeft: 0, jerkRemainingPx: 0 };
    rider.caughtNumbers.push(4);
    step(ranch, 0, { ...IDLE, touch: { action: 'release' } });
    expect(rider.tug).toBeNull();
    expect(rider.caughtNumbers).toEqual([4]);
    expect(rider.equation.a).toBe(4);
    expect(horse).toMatchObject({ ropeOwner: null, mode: 'escape' });
  });

  it('locks subtraction, spawns the answer and decoys offscreen, bounces a wrong catch and unloads only in town', () => {
    const ranch = new Ranch(WORLD, 8, [SUBTRACT, ADD], 1);
    catchInRange(ranch, ambient(ranch, 3));
    catchInRange(ranch, ambient(ranch, 8));
    const rider = ranch.riders[0];
    expect(rider.equation).toMatchObject({ a: 8, b: 3, answer: 5, banked: [] });
    expect(ranch.riders[1].equation.a).toBeNull();
    const supply = ranch.horses.filter((horse) => horse.supplyFor === 0);
    expect(supply.map((h) => h.number)).toEqual([5, ...decoysFor(5, MATH.decoyOffsets, MATH.maxHorseNumber)]);
    expect(supply.every((horse) => !inView(views(ranch)[0], horse))).toBe(true);
    const decoy = supply[1];
    catchInRange(ranch, decoy);
    expect(decoy.mode).toBe('escape');
    expect(rider.equation.answer).toBe(5);
    expect(rider.award).toBeNull();

    catchInRange(ranch, supply[0]);
    expect(rider.award?.points).toBe(1);
    expect(rider.score).toBe(0);
    expect(rider.equation.banked).toHaveLength(1);
    expect(ranch.townDirection(rider, views(ranch)[0])).not.toBeNull();
    expect(ranch.horses.some((horse) => horse.supplyFor === 0)).toBe(false);
    Object.assign(rider.state, ranch.town, { speed: 0 });
    const deposit = step(ranch)[0];
    expect(deposit).toMatchObject({ rider: 0, points: 1, horses: [{ number: 3 }, { number: 8 }, { number: 5 }] });
    expect(deposit.horses.every((horse) => horse.lookId > 0 && horse.seed >= 0)).toBe(true);
    expect(rider.equation.banked).toHaveLength(0);
    expect(rider.score).toBe(1);
    expect(ranch.townDirection(rider, views(ranch)[0])).toBeNull();
    expect(step(ranch)).toEqual([]);
  });

  it('releases the most recent subtraction catch and preserves the first pick', () => {
    const ranch = new Ranch(WORLD, 21, [SUBTRACT], 5);
    catchInRange(ranch, ambient(ranch, 3));
    catchInRange(ranch, ambient(ranch, 8));
    const ids = new Set(ranch.horses.map(({ id }) => id));
    step(ranch, 0, { ...IDLE, release: true });
    expect(ranch.riders[0].equation).toMatchObject({ a: 3, b: null, answer: null });
    expect(ranch.horses.find(({ id }) => !ids.has(id))).toMatchObject({ number: 8, mode: 'escape' });
    expect(ranch.horses.every((horse) => horse.supplyFor === null)).toBe(true);
    step(ranch, 0, { ...IDLE, release: true });
    expect(ranch.riders[0].equation.a).toBe(3);
  });

  it('spawns a zero answer and makes high partner numbers unavailable as operands', () => {
    // ambientCount 0: an empty herd so the only horse in the rider's throw cone is `high`.
    const ranch = new Ranch(WORLD, 4, [SUBTRACT, { ...ADD, difficulty: 'hard' }], 5, 0);
    const high = ambient(ranch, 45);
    approach(ranch, high, 0);
    step(ranch);
    step(ranch, 0, { ...IDLE, lasso: true });
    expect(ranch.riders[0].tug).toBeNull();
    // No cooldown after a miss (decision 21) — release and the next throw works immediately.
    step(ranch, 0, { ...IDLE, lasso: false });
    catchInRange(ranch, ambient(ranch, 4));
    catchInRange(ranch, ambient(ranch, 4));
    expect(ranch.riders[0].equation.answer).toBe(0);
    expect(ranch.horses.some((horse) => horse.supplyFor === 0 && horse.number === 0)).toBe(true);
    expect(ranch.horses.length).toBeLessThanOrEqual(HORSE.ambientCount + 5);
  });

  it('replenishes an answer the other rider catches in the shared world', () => {
    const ranch = new Ranch(WORLD, 15, [ADD, ADD], 5);
    catchInRange(ranch, ambient(ranch, 1));
    catchInRange(ranch, ambient(ranch, 2));
    const answer = ranch.horses.find((horse) => horse.supplyFor === 0 && horse.number === 3)!;
    catchInRange(ranch, answer, 1);
    step(ranch);
    expect(ranch.riders[1].equation.a).toBe(3);
    expect(ranch.riders[0].equation.answer).toBe(3);
    const replacement = ranch.horses.find((horse) => horse.supplyFor === 0 && horse.number === 3);
    expect(replacement?.id).toBeDefined();
    expect(replacement?.id).not.toBe(answer.id);
    expect(inView(views(ranch)[0], replacement!)).toBe(false);
  });

  it('snaps the rope when the rider stays back and temporarily prevents recapture', () => {
    const ranch = new Ranch(WORLD, 27, [ADD], 5);
    const horse = ambient(ranch, 6);
    approach(ranch, horse, 0);
    const rider = ranch.riders[0];
    step(ranch);
    step(ranch, 0, { ...IDLE, lasso: true });
    expect(rider.tug).not.toBeNull();
    for (let i = 0; i < 150 && rider.tug; i++) step(ranch);
    expect(rider.tug).toBeNull();
    expect(horse).toMatchObject({ ropeOwner: null, mode: 'escape', targetable: false });
    expect(rider.equation.a).toBeNull();
  });

  it('freezes only the rider shopping in town and clears touch destinations', () => {
    const ranch = new Ranch(WORLD, 991, [ADD, ADD], 5);
    const destination = { x: ranch.riders[0].state.x + 800, y: ranch.riders[0].state.y };
    step(ranch, 0, { ...IDLE, touch: { destination }, inTown: true });
    expect(ranch.riders[0].destination).toBeNull();
    expect(ranch.riders[0].state.speed).toBe(0);
    step(ranch, 1, { ...IDLE, move: { turn: 0, throttle: 1 } });
    expect(ranch.riders[1].state.speed).toBeGreaterThan(0);
  });

  it('applies mount speed and reach modifiers and restores baseline when unset', () => {
    const ranch = new Ranch(WORLD, 992, [ADD], 5);
    const horse = ambient(ranch, 4);
    horse.x = ranch.riders[0].state.x + RIDE.radius + horse.radius + 400;
    horse.y = ranch.riders[0].state.y;
    expect(ranch.canLasso(0, horse)).toBe(false);
    ranch.setMountModifiers(0, { speed: 1.5, acceleration: 1, turning: 1, stamina: 1, braking: 1, reach: 1.5, grip: 1 });
    expect(ranch.canLasso(0, horse)).toBe(true);
    step(ranch, 0, { ...IDLE, move: { turn: 0, throttle: 1 } });
    expect(ranch.riders[0].state.speed).toBeGreaterThan(0);
    ranch.setMountModifiers(0, undefined);
    expect(ranch.canLasso(0, horse)).toBe(false);
  });

  it('throws straight ahead on A with no cooldown, so a press after a miss re-throws immediately', () => {
    const ranch = new Ranch(WORLD, 77, [ADD], 5, 0);
    const rider = ranch.riders[0];
    step(ranch); // arm the button (it starts "held" so the next press edge-triggers)
    step(ranch, 0, { ...IDLE, lasso: true }); // nothing ahead: a miss
    expect(rider.tug).toBeNull();
    const missId = rider.missId;
    expect(missId).toBeGreaterThan(0);
    expect(rider.missThrow).not.toBeNull(); // the view's hook to animate the miss along this ray

    const horse = ambient(ranch, 4);
    approach(ranch, horse, 0); // dead ahead, in range, eligible
    step(ranch, 0, { ...IDLE, lasso: false }); // release the button
    step(ranch, 0, { ...IDLE, lasso: true }); // press again right away: no cooldown, re-throws at once
    expect(rider.tug?.horseId).toBe(horse.id);
    expect(rider.tug?.progress).toBeGreaterThanOrEqual(LASSO.initialProgress);
    expect(rider.missId).toBe(missId); // this press caught, so it never counted as another miss
  });

  it('a press that interrupts a miss re-throws immediately with no cooldown, even on a second miss', () => {
    const ranch = new Ranch(WORLD, 78, [ADD], 5, 0);
    const rider = ranch.riders[0];
    step(ranch);
    step(ranch, 0, { ...IDLE, lasso: true }); // nothing ahead: a miss
    const firstMissId = rider.missId;
    expect(firstMissId).toBeGreaterThan(0);
    step(ranch, 0, { ...IDLE, lasso: false }); // release
    step(ranch, 0, { ...IDLE, lasso: true }); // press again immediately: still nothing ahead
    expect(rider.missId).toBe(firstMissId + 1); // a brand new throw, not a blocked repeat
    expect(rider.tug).toBeNull();
  });

  it('a jerk hauls the horse toward the rider over several frames, never in one step', () => {
    const ranch = new Ranch(WORLD, 79, [ADD], 5, 0);
    const rider = ranch.riders[0];
    const horse = ambient(ranch, 1);
    horse.x = rider.state.x + (LASSO.fillRangePx + LASSO.holdRangePx) / 2; // hold band: no passive fill/drain
    horse.y = rider.state.y;
    horse.mode = 'graze'; horse.angle = 0; horse.timer = 60; horse.targetable = true;
    step(ranch); // arm the button (it starts "held" so the next press edge-triggers)
    step(ranch, 0, { ...IDLE, lasso: true });
    expect(rider.tug?.horseId).toBe(horse.id);
    step(ranch, 0, { ...IDLE, lasso: false });

    const startDistance = Math.hypot(horse.x - rider.state.x, horse.y - rider.state.y);
    step(ranch, 0, { ...IDLE, lasso: true }); // a jerk: tug.pullRequested consumed this frame
    const afterOneFrame = Math.hypot(horse.x - rider.state.x, horse.y - rider.state.y);
    expect(afterOneFrame).toBeLessThan(startDistance); // it moved...
    expect(afterOneFrame).toBeGreaterThan(startDistance - LASSO.jerkDistancePx); // ...but not all at once
    let frames = 1;
    while (rider.tug && rider.tug.jerkTimeLeft > 0 && frames < 60) { step(ranch, 0, { ...IDLE, lasso: false }); frames++; }
    expect(frames).toBeGreaterThan(1); // the drag spans multiple frames
    const finalDistance = Math.hypot(horse.x - rider.state.x, horse.y - rider.state.y);
    expect(startDistance - finalDistance).toBeCloseTo(LASSO.jerkDistancePx, 0);
  });

  it('each jerk subtracts jerkCost from the bar, and five from full empty it and snap the rope', () => {
    const ranch = new Ranch(WORLD, 80, [ADD], 5, 0);
    const rider = ranch.riders[0];
    // Comfortably inside the hold band even after a full 96px pull, so passive fill/drain never
    // kicks in and only the jerk's own cost is under test.
    const holdDistance = LASSO.holdRangePx - LASSO.jerkDistancePx / 2;
    const horse = ambient(ranch, 1);
    horse.x = rider.state.x + holdDistance;
    horse.y = rider.state.y;
    horse.mode = 'graze'; horse.angle = 0; horse.timer = 60; horse.targetable = true;
    step(ranch); // arm the button (it starts "held" so the next press edge-triggers)
    step(ranch, 0, { ...IDLE, lasso: true });
    expect(rider.tug?.horseId).toBe(horse.id);
    // Just under full: progress === 1 exactly is a won catch, not a "full bar" to spend down.
    const full = 1 - 1e-6;
    rider.tug!.progress = full;
    step(ranch, 0, { ...IDLE, lasso: false });

    for (let jerk = 1; jerk <= 5; jerk++) {
      step(ranch, 0, { ...IDLE, lasso: true }); // starts the jerk: cost is paid this frame
      if (jerk < 5) {
        // The bar still has some left: the jerk just costs progress, the rope holds.
        expect(rider.tug?.progress).toBeCloseTo(full - jerk * LASSO.jerkCost, 5);
        step(ranch, 0, { ...IDLE, lasso: false });
        // Let the drag finish, then put the horse back in the hold band so only the cost (not
        // the distance-driven fill/drain) is what's under test for the next jerk.
        for (let i = 0; i < 60 && rider.tug?.jerkTimeLeft; i++) step(ranch, 0, { ...IDLE, lasso: false });
        const activeHorse = ranch.horses.find((h) => h.id === rider.tug?.horseId);
        if (activeHorse) { activeHorse.x = rider.state.x + holdDistance; activeHorse.y = rider.state.y; }
      } else {
        // The fifth jerk empties the bar in the same frame it starts: the rope snaps at once.
        expect(rider.tug).toBeNull();
      }
    }
    expect(rider.tug).toBeNull(); // the bar hit 0: the rope snapped
    expect(horse).toMatchObject({ ropeOwner: null, mode: 'escape' });
  });

  it('returns unchosen trip horses to the ambient herd with stable appearance and potential', () => {
    const ranch = new Ranch(WORLD, 993, [ADD], 5);
    const tripHorse = { number: 7, lookId: 777, seed: 123456 };
    const before = ranch.horses.filter((horse) => horse.supplyFor === null).length;
    ranch.returnTripHorses(0, [tripHorse], views(ranch));
    const returned = ranch.horses.find((horse) => horse.appearanceId === tripHorse.lookId);
    expect(returned).toMatchObject({ number: 7, supplyFor: null, appearanceId: 777, potentialSeed: 123456 });
    expect(returned?.id).not.toBe(tripHorse.lookId);
    expect(new Set(ranch.horses.map(horse => horse.id)).size).toBe(ranch.horses.length);
    expect(ranch.horses.filter((horse) => horse.supplyFor === null)).toHaveLength(before);
  });
});
